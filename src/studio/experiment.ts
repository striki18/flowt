export const rounds=[
 ['Make the case','Persuasive','Give one benefit that matters to your listener and support it with a concrete example.',60],
 ['Compress it','Confident','Lead with your point without hedging. Pause before the one fact that matters.',15],
 ['Drop the jargon','Conversational','Speak naturally to a newcomer. Use a familiar analogy instead of jargon.',30],
 ['Win trust','Diplomatic','Acknowledge a concern, disclose a trade-off and leave room to decline.',45],
 ['Recover','Assertive','“Why should I care?” Pause, acknowledge the challenge and restate your request or boundary respectfully.',20],
 ['Tell a story','Enthusiastic','Show who was affected and what changed. Vary pitch and tempo at the turning point.',60],
] as const
export const variations=[
 ['Random topic','State one main point, pause, then give a reason and a specific example.'],
 ['Explain something','Explain something you know to a beginner. Use an analogy and check the takeaway.'],
 ['Personal story','Tell a true story about a choice. Describe the turning point and what you learnt.'],
 ['Describe an experience','Bring an experience to life with two sensory details and explain how it affected you.'],
 ['Defend an opinion','State a position, support it with evidence and address a reasonable objection.'],
 ['No preparation','Start immediately. If you stumble, pause, simplify and finish the thought.']
] as const
const topics=['A habit worth keeping','An everyday problem you would solve','A skill everyone should learn','A risk worth taking','What makes a good teammate?','A rule you would change','A lesson from a mistake','What makes a place feel like home?','Is convenience worth the cost?','One thing you would teach your younger self']
export function topic(except=''){
 const choices=topics.filter(t=>!except.startsWith(t))
 return choices[Math.floor(Math.random()*choices.length)]
}
export function remixPrompt(message:string,audience:string,i:number){
 const [,style,task,time]=rounds[i]
 return 'Message: '+message.trim()+'\nAudience: '+audience+'\nDelivery: '+style+' · '+time+'s. '+task
}
export function restoreRound(title:string,context:string){
 const index=rounds.findIndex(r=>title==='Remix · '+r[0])
 if(index<0)return
 const fields=/^Message: ([\s\S]+)\nAudience: ([^\n]+)\nDelivery: /.exec(context)
 const legacy=/^([\s\S]+) Speak to ([^\n.]+)\. /.exec(context)
 const parts=fields||legacy
 if(parts)return {index,message:parts[1],audience:parts[2]}
}
