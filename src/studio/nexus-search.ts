import type { MemoryItem } from './nexus-store'

function words(text: string) {
  return text.normalize('NFD').toLowerCase()
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .normalize('NFC').match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
}

function decode(text: string) {
  try { return decodeURIComponent(text) } catch { return text }
}

export function indexMemories(items: MemoryItem[]) {
  const index = new Map<string, Map<MemoryItem, number>>()
  for (const item of items) {
    const fields: [string, number][] = [
      [item.title, 12],
      [decode(item.url ?? ''), 8],
      [item.body, 5],
      [[item.legacyCategory, ...item.topics].join(' '), 3],
      [item.pageSnapshot?.title ?? '', 9],
      [item.pageSnapshot?.description ?? '', 4],
      [item.pageSnapshot?.articleText ?? '', 2],
    ]
    for (const [value, weight] of fields) {
      for (const word of new Set(words(value))) {
        let matches = index.get(word)
        if (!matches) index.set(word, matches = new Map())
        matches.set(item, Math.max(weight, matches.get(item) ?? 0))
      }
    }
  }

  return (query: string): MemoryItem[] => {
    const queryWords = new Set(words(decode(query)))
    let scores: Map<MemoryItem, number> | undefined
    for (const word of queryWords) {
      const matches = new Map<MemoryItem, number>()
      for (const [term, postings] of index) {
        const synonym = term !== word && concepts.get(word)?.has(term)
        const position = synonym ? 0 : term.indexOf(word)
        if (position < 0 || (position > 0 && word.length < 3)) continue
        const quality = synonym ? 0.18 : term === word ? 1 : position === 0 ? 0.5 : 0.25
        for (const [item, weight] of postings) {
          if (scores && !scores.has(item)) continue
          matches.set(item, Math.max(weight * quality, matches.get(item) ?? 0))
        }
      }
      for (const [item, score] of matches) matches.set(item, score + (scores?.get(item) ?? 0))
      if (!matches.size) return []
      scores = matches
    }
    return [...(scores ?? [])]
      .sort(([a, aScore], [b, bScore]) => bScore - aScore || b.updatedAt - a.updatedAt || a.id.localeCompare(b.id))
      .map(([item]) => item)
  }
}

// Deliberately small local concept groups. Direct matches keep priority.
const concepts = new Map<string,Set<string>>()
for (const group of [
  'negotiate negotiating negotiation bargaining haggle',
  'salary compensation wages pay paycheck',
  'cost price pricing expense expenses',
  'customer client buyer prospect',
  'presentation speech speaking talk',
  'practice practise rehearsal rehearse training',
  'memory recall retention remember memorization',
  'objection objections pushback resistance',
  'meeting appointment meetup',
  'job employment work career',
  'travel vacation trip holiday',
  'exercise workout fitness gym',
  'doctor physician medical clinic',
  'recipe cooking ingredients',
  'budget finance financial money savings',
  'books reading book literature',
  'anxiety nervous stress worry',
  'idea ideas brainstorm brainstorming',
  'car vehicle automobile',
  'home house housing',
]) {
  const terms = new Set(group.split(' '))
  for (const term of terms) concepts.set(term,terms)
}

export function duplicateOf(input:string, url:string|null, items:MemoryItem[]) {
  const clean = input.trim()
  if (!clean) return
  const exact = items.find(i=>url ? i.url===url : i.kind==='note' && i.body.trim()===clean)
  if (exact) return {item:exact, exact:true}
  if (url) return
  const tokens = new Set(words(clean))
  if (tokens.size < 5) return
  let best = 0.79
  let match:MemoryItem|undefined
  for (const item of items) {
    if (item.kind!=='note') continue
    const other = new Set(words(item.body))
    let count=0
    for(const token of tokens) if(other.has(token)) count++
    const similarity = count / (tokens.size + other.size - count)
    if(similarity>best){ best=similarity; match=item }
  }
  if(match) return {item:match,exact:false}
}
