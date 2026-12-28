import type { ReactNode } from 'react'
import { categories, drills, trainLevelChallenge, type TrainDifficulty } from './catalog'
import { Icon } from './layout'

type Drill = (typeof drills)[number]
const benchmark = drills.find(item => item.id === 'benchmark-speaking')!
const practiceDrills = drills.filter(item => item.id !== benchmark.id)
export const defaultTrainDrill = practiceDrills[0]

export function TrainLibrary({ drill, level, unlockedLevel, repeat, onChoose, onChooseLevel, startAction }: {
  drill: Drill
  level: TrainDifficulty
  unlockedLevel: TrainDifficulty
  repeat: boolean
  onChoose: (id: string) => void
  onChooseLevel: (level: TrainDifficulty) => void
  startAction: ReactNode
}) {
  const isBenchmark = drill.id === benchmark.id
  const difficulty = ['beginner', 'intermediate', 'advanced'] as const
  const challenge = trainLevelChallenge(drill.id, level)
  const skill = categories.find(item => item.id === drill.category)!
  const available = isBenchmark ? [benchmark] : practiceDrills.filter(item => item.category === skill.id)
  const selectSkill = (id: string) => {
    if (id === 'benchmark') { onChoose(benchmark.id); return }
    const first = practiceDrills.find(item => item.category === id)
    if (first && (isBenchmark || skill.id !== id)) onChoose(first.id)
  }

  return <div className="min-w-0 space-y-4">
    <div className="hidden grid-cols-4 gap-2 md:grid lg:grid-cols-7" role="group" aria-label="Choose a skill">
      {categories.map(category => {
        const selected = !isBenchmark && skill.id === category.id
        return <button key={category.id} type="button" aria-pressed={selected} onClick={() => selectSkill(category.id)}
          className={`min-w-0 rounded-xl border px-3 py-3 text-left transition-colors ${selected ? 'border-primary/40 bg-accent text-primary' : 'border-border bg-card hover:border-input hover:bg-secondary/40'}`}>
          <span className="block text-sm font-semibold leading-snug">{category.name}</span>
          <span className="mt-1 block text-xs text-muted">{practiceDrills.filter(item => item.category === category.id).length} exercises</span>
        </button>
      })}
    </div>

    <div className="grid min-w-0 items-start gap-4 md:grid-cols-[minmax(210px,0.75fr)_minmax(0,1.6fr)]">
      <aside className="min-w-0 md:rounded-xl md:border md:border-border md:bg-card">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:hidden">
          <label className="min-w-0 text-sm font-medium" htmlFor="train-skill">Skill
            <select id="train-skill" value={isBenchmark ? 'benchmark' : skill.id} onChange={event => selectSkill(event.target.value)} className="mt-1.5 block min-h-12 w-full min-w-0 rounded-xl border border-input bg-card px-3 text-base">
              {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
              <option value="benchmark">Speaking benchmark</option>
            </select>
          </label>
          <label className="min-w-0 text-sm font-medium" htmlFor="train-exercise">Exercise
            <select id="train-exercise" value={drill.id} onChange={event => onChoose(event.target.value)} className="mt-1.5 block min-h-12 w-full min-w-0 rounded-xl border border-input bg-card px-3 text-base">
              {available.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
        </div>
        <div className="hidden md:block">
          <div className="border-b border-border px-4 py-3">
            <h2 className="text-sm font-semibold">{isBenchmark ? 'Benchmark' : skill.name}</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">{isBenchmark ? 'Repeat a fixed speaking task.' : skill.blurb}</p>
          </div>
          <div className="space-y-1 p-2" role="group" aria-label="Choose an exercise">
            {available.map(item => <button type="button" key={item.id} aria-pressed={item.id === drill.id} onClick={() => onChoose(item.id)}
              className={`flex min-h-12 w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${item.id === drill.id ? 'bg-accent font-semibold text-primary' : 'hover:bg-secondary/60'}`}>
              <span className="min-w-0 flex-1 leading-snug">{item.name}</span>{item.id === drill.id && <Icon name="arrow" size={15} />}
            </button>)}
          </div>
        </div>
      </aside>

      <section aria-label="Selected exercise" className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
        <div className="px-5 pb-5 pt-5 sm:px-7 sm:pt-7">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex min-w-0 items-center gap-2 text-sm font-medium text-muted"><Icon name="mic" />{isBenchmark ? 'Speaking benchmark' : skill.name}</span>
          </div>
          <h2 className="mt-4 font-display text-2xl font-semibold leading-tight tracking-tight sm:text-3xl">{drill.name}</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">{drill.tagline}</p>
          {!isBenchmark && <div className="mt-5">
            <div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold">Level</p>{repeat && <span className="text-xs text-muted">Fixed difficulty practice</span>}</div>
            <div role="group" aria-label="Exercise difficulty" className="mt-2 grid grid-cols-3 gap-1.5 rounded-xl bg-background p-1.5">
              {difficulty.map((item,index) => {
                const locked = index > difficulty.indexOf(unlockedLevel) && item !== level
                return <button key={item} type="button" disabled={locked} aria-pressed={item===level} onClick={()=>onChooseLevel(item)} className={`min-h-12 min-w-0 rounded-lg px-1 py-2 text-center text-xs font-medium capitalize transition-colors sm:px-2 sm:text-sm ${item===level?'bg-white text-primary shadow-xs':locked?'text-muted/75':'text-foreground hover:bg-card'}`}>
                  <span className="block">{item}</span><span className="mt-0.5 block text-[10px] font-normal normal-case text-muted">{item===level?'Current':locked?'Locked':'Available'}</span>
                </button>
              })}
            </div>
            <details className="mt-2 text-xs text-muted"><summary className="cursor-pointer">How levels unlock</summary><p className="mt-1 leading-relaxed">Two comparable Beginner attempts scoring at least 5/10 unlock Intermediate. Two comparable Intermediate attempts scoring at least 7/10 unlock Advanced. Earlier levels remain available.</p></details>
          </div>}
        </div>
        <div className="mx-4 rounded-xl bg-accent px-4 py-4 sm:mx-7 sm:p-5">
          <h3 className="text-xs font-semibold text-primary">Your prompt</h3>
          <p className="mt-2 break-words text-base font-medium leading-relaxed text-foreground sm:text-lg">{drill.prompt}</p>
          {challenge && !isBenchmark && <p className="mt-3 border-t border-primary/15 pt-3 text-sm leading-relaxed"><strong className="text-primary">Level challenge:</strong> {challenge}</p>}
        </div>
        <div className="flex flex-col gap-3 p-5 sm:px-7 sm:py-6">
          {isBenchmark ? <p className="text-sm text-muted">Up to 2 minutes · Fixed task for weekly or monthly comparison</p>
            : <p className="flex items-start gap-2 text-sm leading-relaxed text-muted"><Icon name="audio" /> <span>{skill.id === 'negotiation' && drill.id !== 'negotiation-preparation' ? 'Practise with a negotiating counterpart, then get spoken feedback before a retry.' : 'Your coach gives spoken feedback between attempts.'}</span></p>}
          <div className="w-full sm:max-w-xs">{startAction}</div>
        </div>
      </section>
    </div>
  </div>
}
