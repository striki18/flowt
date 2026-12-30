const weekdays = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday']
const numbers = ['zero','one','two','three','four','five','six','seven','eight','nine','ten']
export function reminderTime(input:string, now=new Date()):number|undefined {
  const text=input.toLowerCase()
  const relative=text.match(/\bin (\d+|one|two|three|four|five|six|seven|eight|nine|ten) (minute|hour|day|week)s?\b/)
  const date=new Date(now)
  if(relative){
    const n=Number(relative[1])||numbers.indexOf(relative[1])
    if(n<=0||n>3650)return
    if(relative[2]==='minute'||relative[2]==='hour')return now.getTime()+n*(relative[2]==='hour'?3600000:60000)
    date.setDate(date.getDate()+n*(relative[2]==='week'?7:1))
  }else if(/\btomorrow\b/.test(text))date.setDate(date.getDate()+1)
  else {
    const day=weekdays.findIndex(name=>new RegExp('\\b'+name+'\\b').test(text))
    if(day>=0)date.setDate(date.getDate()+((day-date.getDay()+7)%7||7))
    else if(!/\btoday\b/.test(text))return
  }
  const time=text.match(/\bat (\d{1,2})(?::(\d\d))?\s*(am|pm)?\b/)
  let hour=text.includes('evening')?18:text.includes('afternoon')?14:9
  const minute=Number(time?.[2]||0)
  if(time){
    hour=Number(time[1])
    if(hour>23||minute>59||(time[3]&&(hour<1||hour>12)))return
    if(time[3])hour=hour%12+(time[3]==='pm'?12:0)
  }
  date.setHours(hour,minute,0,0)
  if(date>now)return date.getTime()
}

export function calendarFile(title:string, due:number){
  const stamp=(t:number)=>new Date(t).toISOString().replace(/[-:]/g,'').replace(/\.\d+Z/,'Z')
  const summary=title.replace(/\\/g,'\\\\').replace(/\r\n?|\n/g,'\\n').replace(/[,;]/g,'\\$&')
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Flowt//Notes//EN','BEGIN:VEVENT',
    'UID:'+crypto.randomUUID()+'@flowt','DTSTAMP:'+stamp(Date.now()),'DTSTART:'+stamp(due),
    'DTEND:'+stamp(due+900000),'SUMMARY:'+summary,'BEGIN:VALARM','TRIGGER:PT0S',
    'ACTION:DISPLAY','DESCRIPTION:Notes reminder','END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n')
}

// undefined = ordinary message, empty string = ask for a date and time.
export function reminderSuggestion(input:string, now=new Date()):string|undefined {
  const text=input.trim().toLowerCase().replace(/https?:\/\/\S+/g,'').trim()
  const explicit=/^(?:please |can you |could you )?(?:remind me|set (?:a )?reminder|reminder(?=:|\s+to\b)|don['’]t let me forget)\b/.test(text)
  const task=/^(?:(?:i need to|i have to|remember to|don't forget to|please) )?(?:pay|call|email|text|send|renew|submit|review|book|buy|meet|pick up|collect|finish|check|follow up|visit|attend|take|bring|return|cancel|schedule|order|water|deliver|prepare|update|contact)\b/.test(text)
  const dated=/\b(today|tomorrow|tonight|monday|tuesday|wednesday|thursday|friday|saturday|sunday|at \d{1,2}|in (?:\d+|one|two|three|four|five|six|seven|eight|nine|ten) (?:minute|hour|day|week)s?)\b/.test(text)
  if(!explicit&&!(task&&dated&&!/[?\n]|\byesterday\b/.test(text)))return
  if(!dated||/\bat (?:noon|midnight)\b/.test(text))return ''
  const t=text.replace(/\btonight\b/,'today evening').replace(/\b(today|tomorrow|day|sunday|monday|tuesday|wednesday|thursday|friday|saturday) (\d{1,2}(?::\d\d(?:\s*[ap]m)?|\s*[ap]m))\b/,'$1 at $2')
  const withDay=/\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|in \w+ (?:minute|hour|day|week)s?)\b/.test(t)
  const time=reminderTime(withDay?t:'today '+t,now)
  if(!time)return ''
  const date=new Date(Math.ceil(time/60000)*60000)
  return new Date(+date-date.getTimezoneOffset()*60000).toISOString().slice(0,16)
}
