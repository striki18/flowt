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
        const position = term.indexOf(word)
        if (position < 0 || (position > 0 && word.length < 3)) continue
        const quality = term === word ? 1 : position === 0 ? 0.5 : 0.25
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
