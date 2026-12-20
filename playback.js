const $=s=>document.querySelector(s)
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const ease=x=>1-(1-Math.max(0,Math.min(1,x)))**3

export function playback(events,metrics,cloud,duration,observe,fmt){
 const scope=$('#scope'), pen=scope.getContext('2d')
 const panel=$('#readout'),status=$('#status'),digit=$('#digit'),detail=$('#detail')
 const peaks=events.filter(e=>e.score!=null).sort((a,b)=>a.start-b.start)
 const levelMax=Math.max(.01,...(metrics?.level??[]))
 const segments=Array.from({length:36},()=>document.createElement('i'))
 $('#segments').replaceChildren(...segments)
 const microphone=metrics?.hz.some(Boolean)
 let lastMoment,previous=-1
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
 return function update(t,paused,locked){
   const end=t>=duration-.04
   const hit=peaks.findLast(e=>e.start<=t&&t<e.end)
   const cue=hit??events.findLast(e=>e.ai&&t>=e.start&&t<e.end)
   const local=events.findLast(e=>!e.ai&&t>=e.start&&t<e.end)
   const moment=cue??local
   if(moment!==lastMoment){
     if(!locked)observe(moment)
     lastMoment=moment
   }
   const alert=hit?.score>75
   const color=hit?'hsl('+Math.max(0,120-hit.score*1.6)+' 100% 58%)':'#43e6b0'
   panel.style.setProperty('--signal',color)
   panel.style.setProperty('--wash','color-mix(in srgb,'+color+' 32%, transparent)')
   panel.classList.toggle('critical',alert)
   document.body.classList.toggle('alert',alert)
   $('#banner').hidden=!alert
   $('#modeLabel').textContent=end?'КРАЙ НА ЗАПИСА':paused?'ПАУЗА':'ВЪЗПРОИЗВЕЖДАНЕ'
   if(previous!==Math.floor(t*24)){
     trace(t)
     previous=Math.floor(t*24)
   }
   const m=metrics?.level[Math.floor(t/metrics.interval)]
   const amount=hit?hit.score:m==null?0:Math.round(m/levelMax*100)
   const progress=alert&&!reduced.matches&&!paused?ease((t-hit.start)/Math.min(.42,(hit.end-hit.start)*.45)):1
   const display=Math.round(amount*progress)
   status.textContent=hit?'ПОДОЗРЕНИЕ':end?'ПРЕГЛЕДЪТ ЗАВЪРШИ':local?.pause?'ПАУЗА В ЗВУКА':cue?.kind==='speech'?'РЕПЛИКА':'АУДИО СИГНАЛ'
   digit.textContent=hit?hit.score+'%':end?String(peaks.length).padStart(2,'0'):m==null||m===0?'—':Math.round(20*Math.log10(m))+' dB'
   detail.textContent=hit?'Оценка на Astra · не е вероятност':end?(cloud?'Оценени реплики':'Локален преглед'):metrics?'Ниво на звука · RMS / dBFS':'Няма достъпен звук'
   if(end&&!cloud)digit.textContent=fmt(duration)
   segments.forEach((s,i)=>s.classList.toggle('lit',!end&&i<display*.36))
   $('#scope').hidden=!metrics
   $('#channelPitch').textContent=microphone?'ТОН':'ТОН —'
   panel.classList.toggle('complete',end)
 }
}
