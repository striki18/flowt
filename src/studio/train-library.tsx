import {Goals} from './learning'
import { useState, useRef, useLayoutEffect, type ReactNode } from 'react'
import { categories, categoryIcons, drills, practiceSectionId, practiceSections, trainLevelChallenge, type TrainDifficulty } from './catalog'
import {onPhone} from './phone-reminders'
import { Icon } from './layout'

const hints: Record<(typeof categories)[number]['id'],string> = {
  vocality:'Voice and rhythm', articulation: 'Clear sounds', flow: 'Steady rhythm', vocabulary: 'Word choice',
  publicspeaking: 'Engage listeners', control: 'Organise ideas',
  expression: 'Explain ideas', workwords: 'Professional wording', negotiation: 'Reach agreement', business: 'Workplace talk',
}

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
  const [expandedSkills,expandSkills]=useState(false)
  const list=useRef<HTMLDivElement>(null)
  const isBenchmark = drill.id === benchmark.id
  const difficulty = ['beginner', 'intermediate', 'advanced'] as const
  const challenge = trainLevelChallenge(drill.id, level)
  const sections=practiceSections(onPhone)
  const skillId=practiceSectionId(drill.category,onPhone)
  const skill=sections.find(item=>item.id===skillId)??categories.find(item=>item.id===skillId)!
  useLayoutEffect(()=>{
    const el=list.current
    const selected=el?.querySelector<HTMLButtonElement>('[aria-pressed=true]')
    if(!el||!selected||expandedSkills)return
    const y=selected.getBoundingClientRect().top-el.getBoundingClientRect().top
    if(y<0||y+selected.offsetHeight>el.clientHeight+1)el.scrollTop+=y-1
  },[skill.id,expandedSkills,isBenchmark])
  const available = isBenchmark ? [benchmark] : practiceDrills.filter(item => practiceSectionId(item.category,onPhone)===skill.id)
  const selectSkill = (id: string) => {
    if (id === 'benchmark') { onChoose(benchmark.id); return }
    const first = practiceDrills.find(item => practiceSectionId(item.category,onPhone)===id)
    if (first) onChoose(!isBenchmark && skill.id===id?drill.id:first.id)
  }

  const negotiating=skill.id==="negotiation"
  return <div className="min-w-0 space-y-4">
    {!negotiating&&<>
    <div className="mb-1 flex items-center justify-between"><p className="kicker">Select skill</p><button className="min-h-11 px-2 text-sm font-medium text-primary lg:hidden" aria-controls="flow-skills" aria-expanded={expandedSkills} onClick={()=>expandSkills(v=>!v)}>{expandedSkills?"Show less":"Show all"}</button></div>
    <div id="flow-skills" ref={list} style={expandedSkills?{maxHeight:"none"}:undefined} className={`skill-strip flex min-w-0 gap-1 overflow-x-auto snap-x lg:grid ${onPhone?'lg:grid-cols-7':'lg:grid-cols-8'}`} role="group" aria-label="Choose a skill">
      {sections.filter(c=>c.id!=="negotiation").map(category => {
        const selected = !isBenchmark && skill.id === category.id
        return <button key={category.id} type="button" aria-pressed={selected} onClick={() => {selectSkill(category.id);expandSkills(false)}}
          className={`flex w-32 shrink-0 snap-start flex-col justify-between rounded-xl px-1.5 py-2.5 text-left lg:w-auto lg:min-w-0 transition-colors ${selected ? 'border-primary/40 bg-accent text-primary' : 'border-border bg-card hover:border-input hover:bg-secondary/40'}`}>
          <Icon name={categoryIcons[category.id]}/>
          <span className="block text-[13px] lg:text-xs font-semibold leading-tight">{category.name}</span>
          <span className="mt-1 block text-[11px] leading-tight text-muted">{onPhone&&category.id==='control'?'Ideas, stories, speeches':hints[category.id]}</span>
        </button>
      })}
    </div>

    </>}
    {negotiating&&<select className="w-full rounded-xl border border-border bg-card p-3 md:hidden" aria-label={skill.name+" exercise"} value={drill.id} onChange={e=>onChoose(e.target.value)}>{available.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select>}
    <div className="grid min-w-0 items-start gap-4 md:grid-cols-[minmax(210px,0.75fr)_minmax(0,1.6fr)]">
      <aside className="hidden md:block min-w-0 md:rounded-xl md:border md:border-border md:bg-card">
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

      <section tabIndex={-1} aria-label="Selected exercise" className="drill-sheet">
        {isBenchmark ? <p className="drill-label">Benchmark · Up to 2 minutes</p> :
          <details key={drill.id}>
            <summary className="drill-label">{skill.name} · {level}</summary>
            <div className="level-panel">
            <p className="mb-3 text-sm text-muted">{skill.id==="workwords"?"Respond to a colleague or client, then try again in a new situation.":skill.id === "negotiation" && drill.id !== "negotiation-preparation" ? "Practise with a negotiating counterpart, then get spoken feedback before a retry." : "Your coach gives spoken feedback between attempts."}</p>
          {!isBenchmark && <div className="mt-1">
            <div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold">Level</p>{repeat && <span className="text-xs text-muted">Fixed difficulty practice</span>}</div>
            <div role="group" aria-label="Exercise difficulty" className="mt-2 grid grid-cols-3 gap-1.5 rounded-xl bg-background p-1.5">
              {difficulty.map((item,index) => {
                const locked = index > difficulty.indexOf(unlockedLevel) && item !== level
                return <button key={item} type="button" disabled={locked} aria-pressed={item===level} onClick={()=>onChooseLevel(item)} className={`min-h-12 min-w-0 rounded-lg px-1 py-2 text-center text-xs font-medium capitalize transition-colors sm:px-2 sm:text-sm ${item===level?'bg-card text-primary shadow-xs':locked?'text-muted/75':'text-foreground hover:bg-card'}`}>
                  <span className="block">{item}</span><span className="mt-0.5 block text-[10px] font-normal normal-case text-muted">{item===level?'Current':locked?'Locked':'Available'}</span>
                </button>
              })}
            </div>
            <details className="mt-2 text-xs text-muted"><summary className="cursor-pointer">How levels unlock</summary><p className="mt-1 leading-relaxed">Meet all three goals twice at the same level. Both attempts must meet the level’s assessment requirements. Earlier levels remain available.</p></details>
          </div>}

            </div>
          </details>}
        <h2 className="font-display">{drill.name}</h2>

        <blockquote aria-label="Your prompt">{drill.prompt}</blockquote>
        <Goals id={drill.id} level={level}/>
        {challenge&&skill.id!=="workwords"&&!isBenchmark&&<details className="mb-3 text-sm"><summary className="cursor-pointer py-1">Level challenge</summary>{challenge}</details>}
        <div className="practice-start-dock">{startAction}</div>
      </section>
    </div>
    {!negotiating&&<details className="exercise-picker md:hidden">
      <summary><Icon name="grid"/>All exercises</summary>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:hidden">
          <label className="min-w-0 text-sm font-medium" htmlFor="train-skill">Skill
            <select id="train-skill" value={isBenchmark ? 'benchmark' : skill.id} onChange={event => selectSkill(event.target.value)} className="mt-1.5 block min-h-12 w-full min-w-0 rounded-xl border border-input bg-card px-3 text-base">
              {sections.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
              <option value="benchmark">Speaking benchmark</option>
            </select>
          </label>
          <label className="min-w-0 text-sm font-medium" htmlFor="train-exercise">Exercise
            <select id="train-exercise" value={drill.id} onChange={event => onChoose(event.target.value)} className="mt-1.5 block min-h-12 w-full min-w-0 rounded-xl border border-input bg-card px-3 text-base">
              {available.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
        </div>

    </details>}
  </div>
}
