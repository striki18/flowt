const weekdays = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday']
const numbers = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen','twenty','thirty','forty','fifty']
const values = [...Array.from({length:21},(_,i)=>i),30,40,50]
function normalize(input:string){
  return input.toLowerCase().replace(/https?:\/\/\S+/g,'').replace(/[’]/g,"'")
    .replace(/\b([ap])\s*\.?\s*m\b\.?/g,'$1m')
    .replace(/\bhalf an hour\b/g,'30 minutes').replace(/\b(?:an?|one) (hour|minute|day|week)\b/g,'1 $1')
    .replace(new RegExp('\\b('+numbers.join('|')+')\\b','g'),word=>String(values[numbers.indexOf(word)]))
    .replace(/\b(20|30|40|50)[ -]([1-9])\b/g,(_,a,b)=>String(+a + +b))
    .replace(/\b(\d{1,2}) (\d{2})\s*([ap]m)\b/g,'$1:$2 $3')
    .replace(/\b(\d{1,2})(?::(\d\d))? in the (morning|afternoon|evening)\b/g,(_,h,m,part)=>h+(m?':'+m:'')+(part==='morning'?'am':'pm'))
    .replace(/\bat (\d{1,2}) ([0-5]\d)\b/g,'at $1:$2')
    .replace(/\bnoon\b/g,'12pm').replace(/\bmidnight\b/g,'12am')
    .replace(/\s+/g,' ').trim()
}

export function reminderTime(input:string, now=new Date()):number|undefined {
  const text=normalize(input)
  const relative=text.match(/\bin (\d+) (minute|min|hour|hr|day|week)s?\b/)
  const date=new Date(now)
  const day=weekdays.findIndex(name=>new RegExp('\\b'+name+'\\b').test(text))
  const iso=text.match(/\b(\d{4})-(\d\d)-(\d\d)\b/)
  const named=text.match(/\b(?:(\d{1,2})(?:st|nd|rd|th)? (?:of )?)?(january|february|march|april|may|june|july|august|september|october|november|december)(?: (\d{1,2})(?:st|nd|rd|th)?)?(?:,? (\d{4}))?\b/)
  const today=/\b(today|tonight)\b/.test(text)
  const tomorrow=/\btomorrow\b/.test(text)
  if(relative){
    const n=Number(relative[1])
    if(n<=0||n>3650)return
    if(/^(min|h)/.test(relative[2]))return now.getTime()+n*(relative[2].startsWith('h')?3600000:60000)
    date.setDate(date.getDate()+n*(relative[2]==='week'?7:1))
  }else if(tomorrow)date.setDate(date.getDate()+(/\bday after tomorrow\b/.test(text)?2:1))
  else if(iso || (named && (named[1]||named[3]))){
    const month=iso?+iso[2]-1:'january february march april may june july august september october november december'.split(' ').indexOf(named![2])
    const d=iso?+iso[3]:Number(named![1]||named![3])
    date.setFullYear(Number(iso?.[1]||named?.[4]||now.getFullYear()),month,d)
    if(date.getMonth()!==month||date.getDate()!==d)return
    if(!iso&&!named?.[4]&&date<now)date.setFullYear(date.getFullYear()+1)
  }else if(day>=0)date.setDate(date.getDate()+((day-date.getDay()+7)%7||7))
  const time=text.match(/\b(?:at |by |for )?(\d{1,2})(?::(\d\d))?\s*([ap]m)\b|\b(?:at |by )(\d{1,2})(?::(\d\d))?\b|\b(\d{1,2}):(\d\d)\b/)
  const period=/\b(morning|afternoon|evening|tonight)\b/.test(text)
  if(!time&&!period&&!relative&&!tomorrow&&!today&&day<0&&!iso&&!named)return
  let hour=/\btonight\b/.test(text)?20:/\bevening\b/.test(text)?18:/\bafternoon\b/.test(text)?14:9
  const minute=Number(time?.[2]||time?.[5]||time?.[7]||0)
  if(time){
    hour=Number(time[1]||time[4]||time[6])
    if(hour>23||minute>59||(time[3]&&(hour<1||hour>12)))return
    if(time[3])hour=hour%12+(time[3]==='pm'?12:0)
    else if(hour<12&&/\b(afternoon|evening|tonight)\b/.test(text))hour+=12
  }
  date.setHours(hour,minute,0,0)
  if(date.getHours()!==hour)return
  if(date<=now && !today&&!tomorrow&&!relative&&day<0&&!iso&&!named)date.setDate(date.getDate()+1)
  if(date>now)return date.getTime()
}

export function suggestedTime(input:string,now=new Date()){
  const time=reminderTime(input,now)??(+now+3600000)
  const date=new Date(Math.ceil(time/60000)*60000)
  return new Date(+date-date.getTimezoneOffset()*60000).toISOString().slice(0,16)
}


export function calendarFile(title:string, due:number){
  const stamp=(t:number)=>new Date(t).toISOString().replace(/[-:]/g,'').replace(/\.\d+Z/,'Z')
  const summary=title.replace(/\\/g,'\\\\').replace(/\r\n?|\n/g,'\\n').replace(/[,;]/g,'\\$&')
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Flowt//Notes//EN','BEGIN:VEVENT',
    'UID:'+crypto.randomUUID()+'@flowt','DTSTAMP:'+stamp(Date.now()),'DTSTART:'+stamp(due),
    'DTEND:'+stamp(due+900000),'SUMMARY:'+summary,'BEGIN:VALARM','TRIGGER:PT0S',
    'ACTION:DISPLAY','DESCRIPTION:Notes reminder','END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n')
}

// Ordinary messages never get a confirmation prompt.
export function reminderSuggestion(input:string, now=new Date()):string|undefined {
  const text=normalize(input)
  const explicit=/^(?:(?:hey flowt|please|can you|could you|would you)[, ]+)*(?:remind me|set (?:a )?reminder|reminder(?=:|\s+to\b)|don['’]t let me forget)\b/.test(text)
  const task=/^(?:(?:i need to|i have to|remember to|don't forget to|please) )?(?:pay|call|email|text|send|renew|submit|review|book|buy|meet|pick up|collect|finish|check|follow up|visit|attend|take|bring|return|cancel|schedule|order|water|deliver|prepare|update|contact)\b/.test(text)
  const dated=/\b(today|tomorrow|tonight|monday|tuesday|wednesday|thursday|friday|saturday|sunday|at \d{1,2}|in \d+ (?:minute|min|hour|hr|day|week)s?|\d{1,2}(?::\d\d)?\s*[ap]m|\d{1,2}:\d\d|\d{4}-\d\d-\d\d)\b/.test(text)
  if(!explicit&&!(task&&dated&&!/[?\n]/.test(input)&&!/\byesterday\b/.test(text)))return
  return suggestedTime(input,now)
}
