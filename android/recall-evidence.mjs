export function sourceFor(config){
  if(config.itemId==='presentation'){
    try{
      const plan=JSON.parse(config.context)
      if(plan.material&&Array.isArray(plan.sections))return plan.sections.join('\n\n')
    }catch{}
  }
  const takeaway=config.context.match(/Book takeaway[^“]*“([^”]+)”/u)
  if(takeaway)return takeaway[1]
  const imported=config.context.split('\nPractice source (reference only):\n')[1]
  return imported?.trim()||undefined
}
const normalized=text=>text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const contains=(text,quote)=>(' '+normalized(text)+' ').includes(' '+normalized(quote)+' ')

export function validateRecall(rows,source,transcript){
  if(!Array.isArray(rows)||rows.length<1||rows.length>3)return
  const checked=[]
  for(const row of rows){
    if(typeof row?.sourceQuote!=='string'||typeof row?.point!=='string'||row.point.length>160||
      row.sourceQuote.length>270||normalized(row.sourceQuote).split(' ').length<4||
      !contains(source,row.sourceQuote)||checked.some(x=>contains(x.sourceQuote,row.sourceQuote)||contains(row.sourceQuote,x.sourceQuote)))return
    const quote=row.responseQuote
    if(quote!==null&&(typeof quote!=='string'||quote.length>270||normalized(quote).split(' ').length<4||
      !transcript.some(turn=>turn.speaker==='user'&&contains(turn.text,quote))))return
    checked.push({sourceQuote:row.sourceQuote,covered:quote!==null})
  }
  return {covered:checked.filter(p=>p.covered).length,total:checked.length}
}
