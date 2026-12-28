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
