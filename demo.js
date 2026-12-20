import {lang,t as tr} from './i18n.js'
import {BufferTarget,CanvasSource,Mp4OutputFormat,Output} from 'mediabunny'

const en=lang==='en'
export const example={simulation:true,
 behavior:[{start:0,end:12,change:null,note:tr('Няма видим говорител или звук за сравнение.','No visible speaker or sound to compare.')}],
 visual:tr('Демонстрационен запис с предварително зададени реплики и оценка. Броячът се променя от 03 на 04.','Demo recording with preset lines and ratings. The counter changes from 03 to 04.'),
 evidence:[
  {start:0,end:3.1,kind:'speech',text:tr('Когато влязох, имаше три каси.','When I came in, there were three crates.')},
  {start:3.2,end:6.4,kind:'speech',text:tr('През цялото време бях на поста си.','I was at my post the whole time.')},
  {start:6.6,end:10.4,kind:'speech',text:tr('До края на смяната си останаха само три.','There were still only three at the end of the shift.')},
  {start:7.6,end:11.4,kind:'visual',text:tr('Преди края на смяната в склада има четири каси.','Before the end of the shift there are four crates in the warehouse.')}
 ],
 findings:[{first:2,second:3,confidence:94,reason:tr('В кадъра са четири каси, а според репликата са останали три.','The frame shows four crates, but the line says three were left.'),question:tr('Кога е пристигнала четвъртата каса?','When did the fourth crate arrive?')}]
}

// Synthetic illustration only. This module is never passed to the video API.
const demoScores=[7,18,94]
const reasons=en?['Three crates are visible at the start.','The speaker\'s post is not visible in the frame.','The fourth crate enters the frame during the line.']:
 ['В началото се виждат три каси.','От кадъра не се вижда постът на говорителя.','Четвъртата каса влиза в кадър по време на репликата.']
example.evidence.forEach((cue,i)=>{
 cue.assessment=cue.kind==='speech'?{score:demoScores[i],challenge:tr('Какво показва записът в този момент?','What does the recording show at this moment?'),reason:reasons[i],language:reasons[i],
    face:tr('Лицето не е в кадър.','The face is not in frame.'),voice:tr('Демото е без звук.','The demo has no sound.'),movement:tr('Говорителят не се вижда.','The speaker is not visible.'),
    alternative:tr('Камерата и говорителят може да имат различен зрителен ъгъл.','The camera and the speaker may have a different view.')}:null
})

export async function makeDemo(){
 const canvas=document.createElement('canvas')
 canvas.width=960;canvas.height=540
 const g=canvas.getContext('2d')
 const target=new BufferTarget()
 const out=new Output({format:new Mp4OutputFormat(),target})
 const video=new CanvasSource(canvas,{codec:'avc',bitrate:1200000})
 out.addVideoTrack(video)
 await out.start()
 for(let n=0;n<180;n++){
   const t=n/15
   g.fillStyle='#061322';g.fillRect(0,0,960,540)
   g.save()
   g.translate(480,275);g.scale(1+t*.005,1+t*.005);g.translate(-480,-275)
   g.strokeStyle='#17334b'
   for(let i=0;i<960;i+=40){g.beginPath();g.moveTo(i,0);g.lineTo(i,540);g.stroke()}
   for(let i=0;i<540;i+=40){g.beginPath();g.moveTo(0,i);g.lineTo(960,i);g.stroke()}
   g.font='20px monospace';g.fillStyle='#8db4d4'
   g.fillText('CAM 04    /    '+tr('СКЛАД','WAREHOUSE')+'    /    18:59:'+String(48+Math.floor(t)),110,155)
   for(let i=0;i<4;i++){
     g.save()
     const x=110+i*190+(i===3?Math.max(0,7.3-t)*160:0)
     g.translate(x,204)
     const color=i===3?'#ffc365':'#64c8fe'
     g.fillStyle=color+'26';g.strokeStyle=color;g.lineWidth=2
     g.fillRect(0,0,158,142);g.strokeRect(0,0,158,142)
     g.fillStyle=color
     g.fillRect(65,0,28,30)
     g.font='bold 54px monospace';g.fillText('0'+(i+1),47,96)
     for(let j=0;j<20;j++)g.fillRect(94+j*3,116,1+j%2,16)
     g.restore()
   }
   g.fillStyle='#85ddfb';g.fillRect(0,370,960,3)
   g.fillRect((t*160)%960,0,1,540)
   g.restore()
   await video.add(t,1/15)
 }
 await out.finalize()
 return new File([target.buffer],tr('ДЕМО · Склад 04.mp4','DEMO · Warehouse 04.mp4'),{type:'video/mp4'})
}
