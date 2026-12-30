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

  let associations:ReturnType<typeof buildAssociations>|undefined
  return (query: string, expand=true): MemoryItem[] => {
    if(expand) associations ??= buildAssociations(items)
    const queryWords = new Set(words(decode(query)))
    let scores: Map<MemoryItem, number> | undefined
    for (const word of queryWords) {
      const learned=expand?associations?.(word):undefined
      const matches = new Map<MemoryItem, number>()
      for (const [term, postings] of index) {
        const synonym = expand && term !== word && concepts.get(word)?.has(term)
        const similarity=learned?.get(term)
        const position = synonym || similarity ? 0 : term.indexOf(word)
        if (position < 0 || (position > 0 && word.length < 3)) continue
        const quality = similarity ? 0.1*similarity : synonym ? 0.18 : term === word ? 1 : position === 0 ? 0.5 : 0.25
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

// Sparse word-context vectors learned from this device only. Short documents
// contribute a bounded vocabulary so large page imports cannot dominate.
export function buildAssociations(items: MemoryItem[]) {
  const contexts = new Map<string,Map<string,number>>()
  const stop = new Set('that this with from your have they their there will when what about into would could some only then also were been which should more than after before these those'.split(' '))
  for(const item of items) {
    const terms = [...new Set(words([item.title,...item.topics,item.body.slice(0,600),item.pageSnapshot?.title,item.pageSnapshot?.description].join(' ')))]
      .filter(t=>t.length>=4&&!stop.has(t)).slice(0,16)
    for(const term of terms){
      let row=contexts.get(term)
      if(!row) contexts.set(term,row=new Map())
      for(const neighbor of terms)if(term!==neighbor)row.set(neighbor,(row.get(neighbor)??0)+1)
    }
  }
  const norms=new Map<string,number>()
  for(const [term,row] of contexts)norms.set(term,Math.sqrt([...row.values()].reduce((sum,n)=>sum+n*n,0)))
  const cache=new Map<string,Map<string,number>>()
  return (term:string)=>{
    const known=cache.get(term)
    if(known)return known
    const row=contexts.get(term)
    const matches=new Map<string,number>()
    if(row&&row.size>=3){
      const candidates=new Map<string,{dot:number;overlap:number}>()
      for(const [neighbor,weight] of row){
        const other=contexts.get(neighbor)!
        if(other.size>120)continue
        for(const [candidate,w] of other){
          if(candidate===term||row.has(candidate))continue
          const value=candidates.get(candidate)??{dot:0,overlap:0}
          value.dot+=weight*w
          value.overlap++
          candidates.set(candidate,value)
        }
      }
      for(const [candidate,{dot,overlap}] of candidates){
        const similarity=dot/(norms.get(term)!*norms.get(candidate)!)
        if(overlap>=3&&similarity>=0.55)matches.set(candidate,similarity)
      }
    }
    cache.set(term,matches)
    return matches
  }
}

// Require two independent signals before suggesting a link between different terms.
export function conceptLinks(active:MemoryItem, others:MemoryItem[]){
  const terms=(item:MemoryItem)=>new Set(words([item.title,...item.topics,item.body.slice(0,700),item.pageSnapshot?.description].join(' ')).filter(t=>concepts.has(t)))
  const source=terms(active)
  const groups=new Map<Set<string>,string>()
  for(const word of source)groups.set(concepts.get(word)!,word)
  if(groups.size<2)return []
  return others.flatMap(item=>{
    if(item.id===active.id)return []
    const matches=new Map<Set<string>,string>()
    for(const word of terms(item)){
      const group=concepts.get(word)!
      const from=groups.get(group)
      if(from)matches.set(group,word===from?from:from+' ↔ '+word)
    }
    return matches.size<2?[]:[{item,links:[...matches.values()]}]
  }).sort((a,b)=>b.links.length-a.links.length||b.item.updatedAt-a.item.updatedAt).slice(0,6)
}

export function graphKeys(item:MemoryItem){
  const tokens=words([item.title,...item.topics,item.body.slice(0,700),item.pageSnapshot?.description].join(' '))
  return [...new Set([...item.topics,...tokens.flatMap(t=>{
    const group=concepts.get(t)
    return group?['concept:'+group.values().next().value]:[]
  })])]
}

export function descriptiveQuery(text:string){
  const trimmed=text.trim()
  if(!/^(?:find|show|search|where|what|the note|my note)\b/i.test(trimmed))return trimmed
  return trimmed.replace(/\b(?:find|show|search|me|my|the|a|an|for|where|what|about|that|on|was|were|is|did|i|wrote|saved|mentioned|notes?|links?|messages?|containing|with)\b/gi,' ').replace(/\s+/g,' ').trim()||trimmed
}
