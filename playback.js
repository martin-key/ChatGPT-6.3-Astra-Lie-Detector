import {t as tr} from './i18n.js'
const $=s=>document.querySelector(s)
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const ease=x=>1-(1-Math.max(0,Math.min(1,x)))**3

export function playback(events,metrics,duration,observe){
 const scope=$('#scope'), pen=scope.getContext('2d')
 const panel=$('#readout'),status=$('#status'),digit=$('#digit'),detail=$('#detail')
 let peaks=[]
 const levelMax=Math.max(.01,...(metrics?.level??[]))
 // Всеки сегмент взима своя цвят от общия градиент: от спокойно към тревожно.
 const segments=Array.from({length:36},(_,i)=>{const s=document.createElement('i');s.style.setProperty('--i',i);return s})
 $('#segments').replaceChildren(...segments)
 const microphone=metrics?.hz.some(Boolean)
 let lastMoment,previous=-1
 const same=(a,b)=>a&&b&&a.start===b.start&&a.text===b.text
 function trace(t){
   pen.clearRect(0,0,800,180)
   if(!metrics)return
   for(const [row,color] of ['#44e8c1','#4dafff','#ffbd67'].entries()){
     pen.strokeStyle=color
     pen.lineWidth=2.3
     pen.beginPath()
     let connected=false
     for(let x=0;x<=776;x+=2){
       const time=t-(776-x)/125
       const i=Math.floor(time/metrics.interval)
       const hz=metrics.hz[i],level=metrics.level[i]
       if(level==null||(row===1&&!hz)){connected=false;continue}
       const value=row===0?level/levelMax:row===1?hz/420:(level < metrics.gate ? .85 : .1)
       const y=row*60+52-44*value
       if(connected)pen.lineTo(x,y)
       else pen.moveTo(x,y)
       connected=true
     }
     pen.stroke()
   }
 }
 function update(t,paused,locked,live){
   const end=t>=duration-.04
   const summary=end&&!live
   const hit=peaks.findLast(e=>e.start<=t&&t<e.end)
   const cue=hit??events.findLast(e=>e.ai&&t>=e.start&&t<e.end)
   const local=events.findLast(e=>!e.ai&&!e.eye&&t>=e.start&&t<e.end)
   const moment=cue??local
   if(moment!==lastMoment){
     if(!locked&&!same(moment,lastMoment))observe(moment)
     lastMoment=moment
   }
   const alert=hit?.score>75
   const color=hit?'hsl('+Math.max(0,120-hit.score*1.6)+' 100% 58%)':'#43e6b0'
   panel.style.setProperty('--signal',color)
   panel.style.setProperty('--wash',hit||summary?'color-mix(in srgb,'+color+' 32%, transparent)':'transparent')
   panel.classList.toggle('idle',!hit&&!summary)
   panel.classList.toggle('critical',alert)
   document.body.classList.toggle('alert',alert)
   $('#banner').hidden=!alert
   $('#modeLabel').textContent=end?tr('КРАЙ НА ЗАПИСА','END OF RECORDING'):paused?tr('ПАУЗА','PAUSED'):tr('ВЪЗПРОИЗВЕЖДАНЕ','PLAYING')
   if(previous!==Math.floor(t*24)){
     trace(t)
     previous=Math.floor(t*24)
   }
   // Без оценка за момента полето остава празно.
   const amount=hit?hit.score:0
   const progress=alert&&!reduced.matches&&!paused?ease((t-hit.start)/Math.min(.42,(hit.end-hit.start)*.45)):1
   const display=Math.round(amount*progress)
   status.textContent=hit?tr('ПОДОЗРЕНИЕ','SUSPICION'):summary?tr('ПРЕГЛЕДЪТ ЗАВЪРШИ','REVIEW COMPLETE'):''
   digit.textContent=hit?hit.score+'%':summary?String(peaks.length).padStart(2,'0'):''
   detail.textContent=hit?tr('Оценка на Astra · не е вероятност','Astra rating · not a probability'):summary?tr('Оценени реплики','Rated lines'):''
   segments.forEach((s,i)=>s.classList.toggle('lit',!summary&&i<display*.36))
   $('#scope').hidden=!metrics
   $('#channelPitch').textContent=microphone?tr('ТОН','PITCH'):tr('ТОН —','PITCH —')
   panel.classList.toggle('complete',summary)
 }
 update.refresh=()=>{peaks=events.filter(e=>e.score!=null).sort((a,b)=>a.start-b.start)}
 update.refresh()
 return update
}
