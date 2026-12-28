export function communication(audio:boolean, words:number) {
  if(words<12)return []
  return ['Clarity','Vocabulary',...(words>=20?['Control']:[]),
    ...(audio?['Articulation','Fluency','Pace','Pauses','Vocal variety']:[])]
}

// Each observation contributes once. A missing secondary score carries no penalty.
export function combineScores(skills:{name:string,value:number}[],task:string[],weight:number){
  const mean=(group:boolean)=>{
    const items=skills.filter(x=>task.includes(x.name)===group)
    return items.length?items.reduce((total,x)=>total+x.value,0)/items.length:null
  }
  const round=(v:number)=>Math.round(v*10)/10
  const exercise=mean(true),delivery=mean(false)
  if(exercise===null)throw Error('Missing exercise evidence')
  return {overall:round(delivery===null?exercise:exercise*weight+delivery*(1-weight)),
    breakdown:{task,exercise:round(exercise),communication:delivery===null?null:round(delivery),weight:delivery===null?1:weight}}
}
