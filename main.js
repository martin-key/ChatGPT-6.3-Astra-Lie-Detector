import '@fontsource-variable/inter'
import '@fontsource/ibm-plex-mono/latin-400.css'
import {createIcons,Monitor,Sparkles,Upload,ShieldCheck,Plus,Maximize,RotateCcw,SkipBack} from 'lucide'
createIcons({icons:{Monitor,Sparkles,Upload,ShieldCheck,Plus,Maximize,RotateCcw,SkipBack}})
const $=s=>document.querySelector(s),v=$('video'),card=$('article'),ctx=$('#face canvas').getContext('2d'),wave=$('#rail canvas').getContext('2d'),tip=$('output')
const {file,local,astra,drop,limit,desk,preview,step,start,face,stats,timeline,rail,play,selection,head,caption,repeat}=Object.fromEntries([...document.querySelectorAll('[id]')].map(e=>[e.id,e]))
let cloud=false,source,d,events=[],active,stopAt,model,busy=false,cues=[],samples,rate,last=-1,epoch=0,poses=new Map()
const fmt=t=>[Math.floor(t/60),Math.floor(t%60)].map(n=>String(n).padStart(2,'0')).join(':')
const message=t=>$('#privacy span').textContent=t
local.onclick=()=>{
 cloud=false;local.classList.add('on');astra.classList.remove('on');limit.textContent=500
 message('Файлът се обработва локално на това устройство.')
}
astra.onclick=async()=>{
 if(!await fetch('/api/astra').then(r=>r.json()).catch(()=>false))return message('Липсва Astra ключ. Активен е локалният режим.')
 cloud=true;astra.classList.add('on');local.classList.remove('on');limit.textContent=14
 message('При анализ видеото се изпраща към Google Gemini за Astra.')
}
$('#pick').onclick=()=>file.click()
file.onchange=()=>load(file.files[0])
function drag(on){drop.classList.toggle('drag',on);$('h1').textContent=on?'Пусни файла за преглед':'Качи видео'}
drop.ondragover=e=>{e.preventDefault();drag(true)}
drop.ondragleave=e=>{if(!drop.contains(e.relatedTarget))drag(false)}
drop.ondrop=e=>{e.preventDefault();drag(false);load(e.dataTransfer.files[0])}
function load(f){
 if(!f)return
 if(f.size>+limit.textContent*1e6||!/\.(webm|mov|mp4)$/i.test(f.name))return message('Провери формата и размера на файла.')
 source=f
 v.onerror=()=>message('Браузърът не поддържа този видео кодек.')
 v.onloadeddata=()=>{
 d=v.duration
 if(!Number.isFinite(d)||!d)return message('Не е открита продължителност.')
 $('#upload').hidden=$('#modes').hidden=true;desk.hidden=false
 $('h2').textContent=f.name;$('#preview p').textContent=fmt(d)+' · '+(cloud?'Astra':'Локално')
 }
 v.src=URL.createObjectURL(f)
}
$('#reset').onclick=$('#back').onclick=()=>location.reload()
function audio(buffer){
 samples=buffer.getChannelData(0);rate=buffer.sampleRate
 let quiet=null
 wave.fillStyle='#459d89'
 for(let i=0;i<1800;i++){
 let peak=0
 for(let j=Math.floor(i*samples.length/1800);j<(i+1)*samples.length/1800;j++)peak=Math.max(peak,Math.abs(samples[j]))
 let h=Math.min(15,peak*42)
 wave.fillRect(i,17-h,1,2*h)
 }
 for(let t=0;t<buffer.duration;t+=.025){
 let sum=0,n=Math.floor(rate*.025)
 for(let j=0;j<n;j++)sum+=(samples[Math.floor(t*rate)+j]||0)**2
 if(sum/n<.00005)quiet??=t
 else{
 if(quiet>.05&&t-quiet>=.35)events.push({start:quiet,end:t,text:'Пауза в звука от '+(t-quiet).toFixed(2)+' сек.',pause:true})
 quiet=null
 }
 }
}
function pitch(t){
 if(!samples)return
 let stride=Math.round(rate/8000),hz=rate/stride,i=Math.floor(t*rate),best=.76,lag
 for(let l=Math.floor(hz/420);l<hz/70;l++){
 let a=0,b=0,c=0
 for(let k=0;k<240;k++){
 let x=samples[i+k*stride],y=samples[i+(k+l)*stride]
 a+=x*x;b+=y*y;c+=x*y
 }
 let score=c/Math.sqrt(a*b)
 if(a>.012&&score>best+.003){best=score;lag=l}
 }
 return lag?Math.round(hz/lag)+' Hz':'—'
}
start.onclick=async()=>{
 start.disabled=true
 step.textContent='Измерване на звука…'
 let ac=new AudioContext()
 try{audio(await ac.decodeAudioData(await source.arrayBuffer()))}catch{step.textContent='Няма достъпен звук'}
 ac.close()
 if(cloud){
 step.textContent='Astra анализира видеото…'
 try{
 let data=await fetch('/api/astra',{method:'POST',headers:{'X-Replay':'1'},body:source}).then(r=>r.json())
 for(let e of data.events)if(e.start>=0&&e.end>e.start&&e.end<=d)events.push({...e,ai:true})
 cues=data.subtitles||[]
 }catch{cloud=false;alert('Astra е недостъпна. Продължаваме локално.')}
 }
 step.textContent='Зареждане на лицевата мрежа…'
 try{
 model=new FaceMesh({locateFile:f=>'/mp/'+f})
 model.setOptions({maxNumFaces:1,staticImageMode:true})
 await model.initialize()
 }catch{model=null}
 preview.hidden=$('#modes').hidden=true
 for(let el of [face,stats,card,timeline,$('.tools')])el.hidden=false
 $('#filename').textContent=source.name+' · '+(cloud?'Astra':'Локално')
 document.body.className='studio';desk.classList.add('enter')
 for(let e of events)marker(e)
 observe(events[0]);tick()
}
function marker(e){
 let m=document.createElement('button');m.className='marker'+(e.ai?' ai':'')
 m.style.left=e.start/d*100+'%';m.title=fmt(e.start)+' '+e.text
 m.onclick=ev=>{ev.stopPropagation();observe(e);replay()}
 rail.append(m);e.node=m
}
function observe(e){
 active=e;repeat.disabled=!e;selection.hidden=!e
 $('#label').textContent=(e?.ai?'Astra • наблюдение':'Локално измерване')+(e?'   '+fmt(e.start):'')
 $('#label').style.color=e?.ai?'#1d9cff':''
 $('article p').textContent=e?.text||'Няма открити събития.'
 if(e){selection.style.left=e.start/d*100+'%';selection.style.width=(e.end-e.start)/d*100+'%'}
 card.classList.remove('enter');void card.offsetWidth;card.classList.add('enter')
}
function replay(){stopAt=active.end+.45;v.currentTime=Math.max(0,active.start-.7);v.play()}
repeat.onclick=replay
play.onclick=()=>v.paused?v.play():v.pause()
$('#restart').onclick=()=>{stopAt=null;v.currentTime=0;v.play()}
const fraction=e=>Math.max(0,Math.min(1,(e.clientX-rail.getBoundingClientRect().left)/rail.clientWidth))
function scrub(e){stopAt=null;v.currentTime=fraction(e)*d}
rail.onpointerdown=e=>{if(!e.target.closest('button')){rail.setPointerCapture(e.pointerId);scrub(e)}}
rail.onpointermove=e=>{
 if(rail.hasPointerCapture(e.pointerId))scrub(e)
 tip.hidden=false;tip.style.left=Math.min(75,fraction(e)*100)+'%'
 tip.textContent=e.target.title||fmt(fraction(e)*d)
}
rail.onpointerleave=()=>tip.hidden=true
$('#full').onclick=()=>{document.body.classList.add('show');document.documentElement.requestFullscreen?.().catch(()=>{})}
document.onfullscreenchange=()=>{if(!document.fullscreenElement)document.body.classList.remove('show')}
document.onkeydown=e=>{if(e.key==='Escape')document.body.classList.remove('show')}
$('#sub').onchange=e=>{
 let tr=document.createElement('track');tr.src=URL.createObjectURL(e.target.files[0]);v.append(tr);tr.track.mode='hidden'
 tr.onload=()=>{cues=Array.from(tr.track.cues,c=>({start:c.startTime,end:c.endTime,text:c.text}));last=-1}
}
const numbers=document.querySelectorAll('strong')
let eyeOpen=false,blinkTime=null
function blink(p,t){
 if(!p||v.paused){eyeOpen=false;blinkTime=null;return}
 const distance=(i,j)=>Math.hypot((p[i].x-p[j].x)*v.videoWidth,(p[i].y-p[j].y)*v.videoHeight)
 let ratio=(distance(159,145)/distance(33,133)+distance(386,374)/distance(362,263))/2
 if(ratio>.22){
 if(blinkTime!==null&&t-blinkTime<.55&&!events.some(e=>e.eye&&Math.abs(e.start-blinkTime)<.3)){
 const e={start:blinkTime,end:t,eye:true,text:'Кратко затваряне на очите.'}
 events.push(e);marker(e);if(!active)observe(e)
 }
 eyeOpen=true;blinkTime=null
 }else if(eyeOpen&&ratio<.13){blinkTime=t;eyeOpen=false}
}
function mesh(p){
 ctx.clearRect(0,0,800,620)
 $('#missing').textContent=p?'':model?'Лице извън кадър':'Мрежата е недостъпна'
 numbers[2].textContent=p?'Активно':'—'
 if(!p)return
 let w=v.videoWidth,h=v.videoHeight,xs=p.map(a=>a.x*w),ys=p.map(a=>a.y*h)
 let scale=Math.min(660/(Math.max(...xs)-Math.min(...xs)),550/(Math.max(...ys)-Math.min(...ys)))
 let cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2
 let point=i=>[400+scale*(xs[i]-cx),310+scale*(ys[i]-cy)]
 let highlight=events.some(e=>e.eye&&v.currentTime>=e.start&&v.currentTime<e.end)
 for(let lines of [FACEMESH_TESSELATION,FACEMESH_CONTOURS,...(highlight?[FACEMESH_LEFT_EYE,FACEMESH_RIGHT_EYE]:[])]){
 ctx.beginPath();ctx.lineWidth=lines===FACEMESH_TESSELATION?1:2;ctx.strokeStyle=lines===FACEMESH_CONTOURS?'#64cbff':lines===FACEMESH_TESSELATION?'#1979c288':'#43e6b0'
 for(let [i,j] of lines){let [x,y]=point(i);ctx.moveTo(x,y);ctx.lineTo(...point(j));if(lines===FACEMESH_CONTOURS){ctx.fillStyle='#8cdcff';ctx.fillRect(x-2,y-2,4,4)}}
 ctx.stroke()
 }
}
async function track(){
 if(busy||!model||v.seeking)return
 let key=Math.round(v.currentTime*60),id=epoch
 if(poses.has(key)){mesh(poses.get(key));return}
 busy=true
 model.onResults(r=>{
 if(id!==epoch)return
 let p=r.multiFaceLandmarks?.[0]
 if(poses.size>450)poses.delete(poses.keys().next().value)
 poses.set(key,p);blink(p,key/60);mesh(p)
 })
 try{await model.send({image:v})}catch{model=null;mesh()}finally{busy=false;if(id!==epoch)track()}
}
v.onseeking=()=>{epoch++;blinkTime=null;eyeOpen=false;ctx.clearRect(0,0,800,620)}
v.onseeked=()=>{last=-1}
function tick(){
 requestAnimationFrame(tick)
 let t=v.currentTime
 if(t===last)return
 if(stopAt&&t>=stopAt){v.pause();v.currentTime=Math.min(d,stopAt);stopAt=null;return}
 if(active&&last>=0&&last<active.start&&t>=active.start&&!v.seeking&&!matchMedia('(prefers-reduced-motion: reduce)').matches)active.node.animate([{boxShadow:'0 0 0 7px #43e6b066'},{boxShadow:'none'}],300)
 if(Math.floor(t*10)!==Math.floor(last*10))numbers[0].textContent=pitch(t)||'—'
 last=t
 head.style.left=t/d*100+'%'
 $('time').textContent=fmt(t)+'.'+String(Math.floor(t*100)%100).padStart(2,'0')
 $('#clock').textContent=fmt(t)+' / '+fmt(d)
 play.textContent=v.paused?'▶':'Ⅱ'
 let pause=events.findLast(e=>e.pause&&e.end<=t)
 numbers[1].textContent=pause?(pause.end-pause.start).toFixed(2)+' s':'—'
 let c=cues.find(c=>t>=c.start&&t<c.end)
 let chunks=c?.text.match(/.{1,54}(?:\s|$)|\S{1,54}/g)
 caption.textContent=chunks?.[Math.floor((t-c.start)/(c.end-c.start)*chunks.length)]||''
 if(model)track();else mesh()
}
v.onpause=v.onplay=()=>last=-1
let toggle=document.createElement('button')
toggle.textContent='Лицева мрежа';toggle.className='toggle';desk.append(toggle)
toggle.onclick=()=>desk.classList.toggle('expanded')
