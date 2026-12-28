import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import ts from 'typescript'

// Compile the browser-independent Nexus domain helpers as a standalone module.
const source = await fs.readFile(new URL('../src/studio/nexus-store.ts', import.meta.url), 'utf8')
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText
const { makeMemory, normalizeUrl, topicsFor, related, reminderFromText, parseImport, exportNexus } =
  await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'))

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

test('detects an offline tomorrow reminder with 12-hour time', () => {
  const reminder = reminderFromText('Remind me to review the pricing article tomorrow at 10 PM')
  assert.ok(reminder)
  assert.equal(reminder.text, 'review the pricing article')
  assert.equal(new Date(reminder.dueAt).getHours(), 22)
  assert.ok(reminder.dueAt > Date.now())
  assert.equal(reminderFromText('Remind me to do something yesterday at 10 PM'), null)
})

test('round trips a Nexus backup and rejects corrupted backups', () => {
  const item = makeMemory('note', 'Keep this safe', 'Remember')
  const source = { items: [item], edges: [], reminders: [] }
  const restored = parseImport(exportNexus(source))
  assert.equal(restored.items[0].id, item.id)
  assert.equal(restored.items[0].body, 'Keep this safe')
  assert.throws(() => parseImport('{"items":[]}'), /not a Nexus backup/)
})
