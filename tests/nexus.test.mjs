import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import ts from 'typescript'

// Compile the browser-independent Drop domain helpers as a standalone module.
const source = await fs.readFile(new URL('../src/studio/nexus-store.ts', import.meta.url), 'utf8')
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText
const { makeMemory, normalizeUrl, topicsFor, related, parseImport, parseLegacyNotes, exportNexus } =
  await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'))

const searchSource = await fs.readFile(new URL('../src/studio/nexus-search.ts', import.meta.url), 'utf8')
const searchCompiled = ts.transpileModule(searchSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText
const { conceptLinks, indexMemories, duplicateOf } = await import('data:text/javascript;base64,' + Buffer.from(searchCompiled).toString('base64'))

test('recognizes safe link schemes and rejects executable URLs', () => {
  assert.equal(normalizeUrl('https://example.com/article'), 'https://example.com/article')
  assert.equal(normalizeUrl('javascript:alert(1)'), null)
  assert.equal(normalizeUrl('file:///secret'), null)
})

test('indexes contents and associates related memories without external AI', () => {
  const one = makeMemory('note', 'SaaS pricing models and annual SaaS subscription strategy')
  const two = makeMemory('bookmark', 'Subscription pricing strategy compared with annual plans', 'SaaS subscription', 'https://example.com')
  const three = makeMemory('note', 'A completely unrelated story about cycling and cycling trails')
  assert.ok(topicsFor(one).includes('pricing'))
  assert.deepEqual(related(one, [two, three]).map(r => r.item.id), [two.id])
})

test('round trips a Drop backup and rejects corrupted backups', () => {
  const item = makeMemory('note', 'Keep this safe', 'Remember')
  const source = { items: [item], edges: [] }
  const restored = parseImport(exportNexus(source))
  assert.equal(restored.items[0].id, item.id)
  assert.equal(restored.items[0].body, 'Keep this safe')
  assert.throws(() => parseImport('{"items":[]}'), /not a Drop backup/)
})

test('preserves original note fields and rejects an incomplete legacy migration', () => {
  const original = { id: 'legacy', title: '', body: 'Original text\n', category: 'Ideas', updatedAt: 0 }
  const [migrated] = parseLegacyNotes(JSON.stringify([original]))
  assert.deepEqual(migrated, {
    id: 'legacy', kind: 'note', title: '', body: 'Original text\n',
    legacyCategory: 'Ideas', createdAt: 0, updatedAt: 0, topics: ['original', 'text'],
  })
  assert.throws(() => parseLegacyNotes(JSON.stringify([original, original])), /duplicate/)
  assert.throws(() => parseLegacyNotes('{}'), /invalid/)
})

test('rejects invalid backup entries instead of silently restoring a subset', () => {
  const one = makeMemory('note', 'First note')
  const backup = { items: [one], edges: [{ id: 'dangling', a: one.id, b: 'absent', manual: true }] }
  assert.throws(() => parseImport(exportNexus(backup)), /invalid or duplicate connection/)
  assert.throws(() => parseImport(exportNexus({ ...backup, items: [one, one] })), /duplicate memory/)
})

test('preserves fields and connections in a full backup and restores large exports', () => {
  const items = Array.from({ length: 10_001 }, (_, index) => ({
    ...makeMemory('note', 'Backup content'), id: String(index), legacyCategory: 'Train',
  }))
  const data = { items, edges: [{ id: 'link', a: '0', b: '10000', manual: true }] }
  assert.deepEqual(parseImport(exportNexus(data)), data)
})

test('searches notes, links and bookmarks together across fields and in any word order', () => {
  const note = makeMemory('note', 'Annual plans', 'Pricing research')
  const link = makeMemory('link', '', 'Reference', 'https://example.com/annual-pricing')
  const bookmark = makeMemory('bookmark', '', 'Annual subscription pricing', 'https://example.com/guide')
  const unrelated = makeMemory('note', 'Annual plans for a trip')
  const search = indexMemories([note, link, bookmark, unrelated])
  assert.deepEqual(search('PRIC annu'), [bookmark, note, link])
  assert.deepEqual(search('annu pric'), search('pric annu'))
  assert.deepEqual(search('annual missing'), [])
  assert.deepEqual(search('---'), [])
})

test('ranks exact title terms above title prefixes, body matches and word interiors', () => {
  const body = makeMemory('note', 'Pricing pricing pricing', 'Market research')
  const prefix = makeMemory('note', '', 'Pricings')
  const title = makeMemory('note', '', 'Pricing')
  const interior = makeMemory('note', '', 'Repricing')
  const older = { ...title, id: 'older', updatedAt: title.updatedAt - 1 }
  const search = indexMemories([body, older, prefix, interior, title])
  assert.deepEqual(search('pricing'), [title, older, prefix, body, interior])
  assert.deepEqual(search('pricing pricing'), search('pricing'))
})

test('finds local metadata, accented text, encoded URLs and non-Latin text', () => {
  const note = { ...makeMemory('note', 'मराठी भाषा', 'Café'), legacyCategory: 'Ideas', topics: ['Reference'] }
  const link = makeMemory('link', '', 'Guide', 'https://example.com/caf%C3%A9')
  const search = indexMemories([link, note])
  assert.deepEqual(search('cafe'), [note, link])
  assert.deepEqual(search('caf%C3%A9'), [note, link])
  assert.deepEqual(search('ideas refer'), [note])
  assert.deepEqual(search('मराठी'), [note])
})

test('round trips optional page snapshots and rejects malformed saved page text', () => {
  const link = makeMemory('link', 'My private notes', 'My link', 'https://example.com')
  const snapshot = { title: 'Page title', description: 'Page description', articleText: 'Article text', fetchedAt: 1000 }
  const data = { items: [{ ...link, pageSnapshot: snapshot }], edges: [] }
  assert.deepEqual(parseImport(exportNexus(data)), data)
  assert.deepEqual(parseImport(exportNexus({ items: [link], edges: [] })).items, [link])
  const oversized = { ...snapshot, articleText: 'x'.repeat(30_001) }
  assert.throws(() => parseImport(exportNexus({ items: [{ ...link, pageSnapshot: oversized }], edges: [] })), /invalid saved page text/)
  assert.throws(() => parseImport(exportNexus({ items: [{ ...link, pageSnapshot: null }], edges: [] })), /invalid saved page text/)
})

test('searches stored page titles, descriptions and article text with existing memories', () => {
  const link = {
    ...makeMemory('link', 'My notes', 'Saved website', 'https://example.com'),
    pageSnapshot: { title: 'Glacier Science', description: 'Measuring ice', articleText: 'Retreat affects the valley', fetchedAt: 1000 },
  }
  const note = makeMemory('note', '', 'Glacier retreat')
  const bookmark = makeMemory('bookmark', '', 'Glacier retreat readings', 'https://example.com/reading')
  const search = indexMemories([link, note, bookmark])
  assert.deepEqual(search('measur valley'), [link])
  assert.deepEqual(new Set(search('glaci retreat')), new Set([link, note, bookmark]))
  assert.equal(search('glaci retreat').at(-1), link)
})

test('offline concepts and non-destructive duplicate suggestions',()=>{
  const note=makeMemory('note','Discuss salary negotiation with the recruiter')
  const direct=makeMemory('note','Compensation')
  assert.deepEqual(indexMemories([note,direct])('compensation'),[direct,note])
  assert.equal(duplicateOf(note.body,null,[note]).exact,true)
  assert.equal(duplicateOf(note.body+' tomorrow',null,[note]).exact,false)
  assert.equal(duplicateOf('unrelated',null,[note]),undefined)
})

test('local reminder dates, calendar escaping and backup recovery',async()=>{
 const src=await fs.readFile(new URL('../src/studio/nexus-reminders.ts',import.meta.url),'utf8')
 const {captureKind,reminderTime,reminderSuggestion,calendarFile}=await import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64'))
 const now=new Date(2026,11,28,16)
 for(const text of ['Buy groceries','Call John','Task: brainstorm','I need to renew my licence','Please send the invoice.'])assert.equal(captureKind(text),'task',text)
 for(const text of ['My trip tomorrow','Call with John was helpful','Book review','Water is essential','Buy groceries?','https://example.org','Note: buy groceries'])assert.equal(captureKind(text),'note',text)
 for(const text of ['Buy groceries tomorrow','Call John at 5 pm','Remind me to send the invoice'])assert.equal(captureKind(text),'reminder',text)
 assert.equal(reminderTime('Remind me tomorrow morning',now),+new Date(2026,11,29,9))
 assert.equal(reminderTime('Remind me about this article next Friday at 3 pm',now),+new Date(2027,0,1,15))
 assert.equal(reminderTime('Review this negotiation technique in three days',now),+new Date(2026,11,31,9))
 assert.equal(reminderTime('tomorrow at 27:00',now),undefined)
 const beforeMidnight=new Date(2026,11,28,23,59,30)
 assert.equal(reminderTime('Remind me in a min',beforeMidnight),+beforeMidnight+60_000)
 assert.equal(reminderTime('Remind me in 2 mins',beforeMidnight),+beforeMidnight+120_000)
 assert.equal(reminderTime('Remind me in 2mins',now),+now+120_000)
 assert.equal(reminderTime('Remind me 2 minutes from now',now),+now+120_000)
 for(const text of ['remind me to cancel chatgpt on jan 12','remin me to cancel before...on jan 12']){
   assert.equal(reminderSuggestion(text,now),'2027-01-12T09:00')
 }
 assert.equal(reminderSuggestion('drop book on wednesday 2 pm',now),'2026-12-30T14:00')
 assert.equal(reminderSuggestion('drop book 2 weeks from now',now),'2027-01-11T09:00')
 assert.equal(reminderSuggestion('drop book two weeks from now at 2 pm',now),'2027-01-11T14:00')
 assert.equal(reminderSuggestion('call John 15 minutes from now',now),'2026-12-28T16:15')
 assert.equal(reminderSuggestion('My trip is two weeks from now',now),undefined)
 assert.equal(reminderSuggestion('My book arrived on jan 12',now),undefined)
 assert.equal(reminderSuggestion('Remind me to call John tomorrow at 5 pm',now),'2026-12-29T17:00')
 assert.equal(reminderSuggestion('Call John tomorrow 17:30',now),'2026-12-29T17:30')
 assert.equal(reminderSuggestion('Pay electricity bill on Friday',now),'2027-01-01T09:00')
 assert.equal(reminderSuggestion('Remind me to call',now),'2026-12-28T17:00')
 assert.equal(reminderSuggestion('Please remind me in fifteen minutes.',now),'2026-12-28T16:15')
 assert.equal(reminderSuggestion('Remind me at five thirty p.m. tomorrow.',now),'2026-12-29T17:30')
 assert.equal(reminderSuggestion('Remind me to call at noon',now),'2026-12-29T12:00')
 assert.equal(reminderSuggestion('Call John 6pm',now),'2026-12-28T18:00')
 assert.equal(reminderSuggestion('Remind me to pay on January 3 at nine in the morning.',now),'2027-01-03T09:00')
 for(const text of ['I met John yesterday','I will see John tomorrow','https://example.org/tomorrow','Review of yesterday’s work'])assert.equal(reminderSuggestion(text,now),undefined)
 const item={...makeMemory('note','testing'),remindAt:+now}
 assert.equal(parseImport(exportNexus({items:[item],edges:[]})).items[0].remindAt,+now)
 assert(!calendarFile('Example\\nEND:VEVENT',+now).includes('Example\\nEND:VEVENT'))
})

test('local context retrieval finds substitutes and can be disabled',()=>{
 const one=makeMemory('note','espresso beans roast grinder')
 const two=makeMemory('note','arabica beans roast grinder')
 const unrelated=makeMemory('note','recruiter salary negotiation')
 const find=indexMemories([one,two,unrelated])
 assert.deepEqual(find('espresso'),[one,two])
 assert.deepEqual(find('espresso',false),[one])
})

test('two short titles can connect without tags',()=>{assert.equal(related(makeMemory('note','Negotiation tips'),[makeMemory('note','Negotiation tactics'),makeMemory('note','Sleep tips')]).length,1)})

test('concept links explain two independent matches without linking generic one-word overlap',()=>{
 const a=makeMemory('note','Salary negotiation')
 const b=makeMemory('note','Compensation bargaining')
 assert.deepEqual(conceptLinks(a,[a,b,makeMemory('note','Pay wages paycheck')]).map(x=>x.links),[['salary ↔ compensation','negotiation ↔ bargaining']])
})

test('five-letter project names connect notes in either order, four letters alone do not',()=>{
  const hub=makeMemory('note','Orvio and Lumera are current projects')
  const previous=makeMemory('note','Trill evolved into orvio')
  const aliases=makeMemory('note','Lumera also known as Cedar or Pollen')
  assert.deepEqual(new Set(related(hub,[previous,aliases]).map(r=>r.item.id)),new Set([previous.id,aliases.id]))
  assert.deepEqual(related(previous,[aliases,hub]).map(r=>r.item.id),[hub.id])
  assert.equal(related(makeMemory('note','Luma draft'),[makeMemory('note','Luma launch')]).length,0)
})

test('Drop proposes a date for named months and an earlier date for deadlines',async()=>{
  const src=await fs.readFile(new URL('../src/studio/nexus-reminders.ts',import.meta.url),'utf8')
  const {reminderSuggestion}=await import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText).toString('base64'))
  const now=new Date(2027,0,1,12)
  assert.equal(reminderSuggestion('Remind me to call on Feb 20',now),'2027-02-20T09:00')
  assert.equal(reminderSuggestion('Send the report before Jan 20',now),'2027-01-18T09:00')
  assert.equal(reminderSuggestion('Submit this before Jan 20 at 5 pm',now),'2027-01-19T17:00')
  assert.equal(reminderSuggestion('Submit this before tomorrow',now),'')
  assert.equal(reminderSuggestion('The last report was sent before Jan 20',now),undefined)
})
