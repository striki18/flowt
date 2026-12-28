import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import ts from 'typescript'

// Compile the browser-independent Nexus domain helpers as a standalone module.
const source = await fs.readFile(new URL('../src/studio/nexus-store.ts', import.meta.url), 'utf8')
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText
const { makeMemory, normalizeUrl, topicsFor, related, parseImport, parseLegacyNotes, exportNexus } =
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

test('round trips a Nexus backup and rejects corrupted backups', () => {
  const item = makeMemory('note', 'Keep this safe', 'Remember')
  const source = { items: [item], edges: [] }
  const restored = parseImport(exportNexus(source))
  assert.equal(restored.items[0].id, item.id)
  assert.equal(restored.items[0].body, 'Keep this safe')
  assert.throws(() => parseImport('{"items":[]}'), /not a Nexus backup/)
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
