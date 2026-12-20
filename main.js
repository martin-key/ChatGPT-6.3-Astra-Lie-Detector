import './hero.js'
import {fingerprint,lookup,once} from './cache.js'
import {playback} from './playback.js'
import {currentKey,configureKey} from './settings.js'
import {inspectAudio} from './signals.js'
import {showReport} from './report.js'
import {analyzeVideo} from './video-api.mjs'
import '@fontsource-variable/inter'
import '@fontsource/ibm-plex-mono/latin-400.css'
import {createIcons,Info,Database,KeyRound,Upload,ShieldCheck,Plus,Maximize,RotateCcw,SkipBack} from 'lucide'
createIcons({icons:{Info,Database,KeyRound,Upload,ShieldCheck,Plus,Maximize,RotateCcw,SkipBack}})
const $=s=>document.querySelector(s),v=$('video'),card=$('article'),ctx=$('#face canvas').getContext('2d'),wave=$('#rail canvas').getContext('2d'),tip=$('output')
const {file,drop,desk,preview,step,start,face,stats,timeline,rail,play,selection,head,caption,repeat}=Object.fromEntries([...document.querySelectorAll('[id]')].map(e=>[e.id,e]))
let cacheId, cached
let metrics,source,d,events=[],active,stopAt,model,busy=false,cues=[],last=-1,epoch=0,poses=new Map()
const fmt=t=>[Math.floor(t/60),Math.floor(t%60)].map(n=>String(n).padStart(2,'0')).join(':')
const message=t=>$('#privacy span').textContent=t
$('#pick').onclick=()=>file.click()
file.onchange=()=>load(file.files[0])
function drag(on){drop.classList.toggle('drag',on)}
drop.ondragover=e=>{e.preventDefault();drag(true)}
drop.ondragleave=e=>{if(!drop.contains(e.relatedTarget))drag(false)}
drop.ondrop=e=>{e.preventDefault();drag(false);load(e.dataTransfer.files[0])}
let demo
$('#demo').onclick=async()=>{
 $('#demo').disabled=true
 try{
   const {makeDemo,example}=await import('./demo.js')
   const clip=await makeDemo()
   if(!desk.hidden||source)return
   demo=example
   load(clip)
 }catch{message('За демото използвай Chrome с H.264.')}
 finally{$('#demo').disabled=false}
}
function load(f){
 if(!f)return
 if(f.size>5e9||!/\.(webm|mov|mp4)$/i.test(f.name))return message('Провери формата и размера на файла.')
 source=f
 v.onerror=()=>message('Браузърът не поддържа този видео кодек.')
 v.onloadeddata=async()=>{
 d=v.duration
 // Записи от браузър (WebM) често нямат продължителност в метаданните.
 if(!Number.isFinite(d))d=await import('./clip.js').then(m=>m.clipDuration(f)).catch(()=>NaN)
 if(!Number.isFinite(d)||!d)return message('Не е открита продължителност.')
 $('#upload').hidden=true;desk.hidden=false
 if(demo){
   document.body.classList.add('simulation')
   $('#options').hidden=true
   $('#consent').hidden=true
   $('#videoTitle').textContent='Подготовка на демонстрацията…'
   start.hidden=true
   start.click()
   return
 }
 $('#options').hidden=false
 $('#videoTitle').textContent=f.name
 $('#preview p').textContent=fmt(d)+' · Видео API'
 start.disabled=true
 try{
   cacheId=await fingerprint(f,step)
   // По-старите отчети покриват само първите 30 секунди.
   if(d>30)cacheId+=':full'
   cached=await lookup(cacheId)
   if(cached){
     $('#options').hidden=true
     start.textContent='Отвори запазения анализ'
     step.textContent='От кеша · Без нова заявка и разход'
   }else{
     start.textContent='Анализирай през платения API'
     step.textContent='Отчетът с репликите ще се запази в този браузър.'
   }
   start.disabled=false
 }catch{step.textContent='Кешът е недостъпен. Разреши съхранение на данни за сайта.'}
 }
 v.src=URL.createObjectURL(f)
}
$('#reset').onclick=$('#back').onclick=()=>location.reload()
async function audio(buffer){
 const samples=buffer.getChannelData(0),rate=buffer.sampleRate
 metrics=await inspectAudio(buffer,$('#plot canvas'))
 $('#baseline').textContent=metrics.median?'Медиана '+metrics.median+' Hz':'Без ясен тон'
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
 const hz=metrics?.hz[Math.floor(t/metrics.interval)]
 if(!hz)return '—'
 const delta=metrics.median?Math.round((hz/metrics.median-1)*100):0
 return hz+' Hz'+(delta?' · '+(delta>0?'+':'')+delta+'%':'')
}
function readSubtitles(file){
 return new Promise((resolve,reject)=>{
   const track=document.createElement('track')
   const url=URL.createObjectURL(file)
   function cleanup(){track.remove();URL.revokeObjectURL(url)}
   track.onload=()=>{
     resolve(Array.from(track.track.cues,c=>({start:c.startTime,end:c.endTime,text:c.text})))
     cleanup()
   }
   track.onerror=()=>{cleanup();reject(Error('Провери файла със субтитри.'))}
   track.src=url
   v.append(track)
   track.track.mode='hidden'
 })
}

let FACEMESH_CONTOURS,FACEMESH_TESSELATION,FACEMESH_LEFT_EYE,FACEMESH_RIGHT_EYE
let updateChart,updatePlayback,measured=false,faceInput
// Смени версията при съществена промяна в terms.html, за да се поиска ново съгласие.
const termsVersion='1.0',termsKey='astra.terms'
const agree=$('#agree')
try{agree.checked=JSON.parse(localStorage.getItem(termsKey))?.version===termsVersion}catch{}
agree.onchange=()=>{
 try{
   if(agree.checked)localStorage.setItem(termsKey,JSON.stringify({version:termsVersion,acceptedAt:new Date().toISOString()}))
   else localStorage.removeItem(termsKey)
 }catch{}
}
start.onclick=async()=>{
 if(!demo&&!agree.checked){
   step.textContent='Приеми условията за ползване, за да продължиш.'
   return agree.focus()
 }
 if(!demo&&!cached&&!currentKey())return configureKey()
 start.disabled=true
 let decoded
 if(!measured&&!demo){
   step.textContent='Измерване на звука…'
   try{
     const {clipAudio}=await import('./clip.js')
     decoded=await clipAudio(source,d)
     if(decoded)await audio(decoded)
   }catch{step.textContent='Няма достъпен звук'}
   measured=true
 }
   try{
     let data=demo
     if(!demo){
     $('#clearCache').disabled=true
     data=await once(cacheId,async()=>{
     if(cached)throw Error('Кешът е изчистен. Зареди видеото отново.')
     step.textContent='Изрязване на клипа…'
     const {makeClip}=await import('./clip.js')
     const body=await makeClip(source,v,d,step)
     if(!currentKey())throw Error('Добави API ключ в настройките.')
     step.textContent='GPT‑6.3 Astra анализира видеото… Не затваряй страницата.'
     return analyzeVideo(await body.arrayBuffer(),currentKey(),new AbortController().signal)
     })
     if(data.cached){
       $('#cost').hidden=false
       $('#cost summary').textContent='Кеш · $0'
       $('#cost section').textContent='Запазен на '+new Date(data.savedAt).toLocaleString('bg-BG')
     }
     }
     cues=data.evidence.filter(e=>e.kind==='speech')
     updateChart=showReport(data,events,metrics,fmt,d,e=>{observe(e);replay();v.scrollIntoView({block:'center'})})
   }catch(error){
     step.textContent=/^[А-Я]/.test(error.message)?error.message:'Неуспешен анализ. Провери връзката, формата и достъпа до Video API.'
     start.disabled=false
     return
   }finally{$('#clearCache').disabled=false}
 step.textContent='Зареждане на лицевата мрежа…'
 try{
 const engine=$('#engine').contentWindow
 if(!engine.FaceMesh)await new Promise((resolve,reject)=>{
   $('#engine').addEventListener('load',resolve,{once:true})
   setTimeout(reject,5000)
 })
 faceInput=engine.document.createElement('canvas')
 const scale=Math.min(1,768/Math.max(v.videoWidth,v.videoHeight))
 faceInput.width=Math.max(1,Math.round(v.videoWidth*scale))
 faceInput.height=Math.max(1,Math.round(v.videoHeight*scale))
 ;({FACEMESH_CONTOURS,FACEMESH_TESSELATION,FACEMESH_LEFT_EYE,FACEMESH_RIGHT_EYE}=engine)
 model=new engine.FaceMesh({locateFile:f=>'/mp/'+f})
 model.setOptions({maxNumFaces:1,staticImageMode:true})
 await model.initialize()
 }catch(error){console.warn(error.message);model=null}
 overlay.width=960
 overlay.height=Math.round(960*v.videoHeight/v.videoWidth)
 $('#points').hidden=!model
 preview.hidden=true
 for(let el of [face,stats,card,timeline,$('.tools')])el.hidden=false
 $('#filename').textContent=demo?'ДЕМО · Склад 04 · Симулация':source.name+' · '+'Видео API · '+fmt(d)
 document.body.classList.add('studio');desk.classList.add('enter')
 for(let e of events)marker(e)
 updatePlayback=playback(events,metrics,true,d,observe,fmt)
 if(model)$('#points').click()
 observe(null)
 tick()
 if(demo)v.muted=true
 v.play().catch(()=>{})
}
function marker(e){
 let m=document.createElement('button');m.className='marker'+(e.ai?' ai':'')
 if(e.score>75)m.classList.add('flag')
 m.style.left=e.start/d*100+'%';m.title=fmt(e.start)+' '+e.text
 m.onclick=ev=>{ev.stopPropagation();observe(e);replay()}
 rail.append(m);e.node=m
}
function observe(e){
 active=e;repeat.disabled=!e;selection.hidden=!e
 $('#label').textContent=(e?.behavior?'Промяна в поведението · '+(e.change==null?'Без база':e.change+'/100'):e?.ai?(demo?'Демо • симулация':e.score==null?'Astra • момент':'Astra • '+e.score+'% индекс на подозрение'):'Локално измерване')+(e?'   '+fmt(e.start):'')
 $('#label').style.color=e?.score>75?'#ff7180':e?.ai?'#1d9cff':''
 $('article p').textContent=e?.text||'Пусни записа, за да проследиш репликите и сигналите.'
 if(e){selection.style.left=e.start/d*100+'%';selection.style.width=(e.end-e.start)/d*100+'%'}
 card.classList.remove('enter');void card.offsetWidth;card.classList.add('enter')
}
function replay(){stopAt=active.end+.45;v.currentTime=Math.max(0,active.start-.7);v.play()}
repeat.onclick=replay
play.onclick=()=>{
 if(!v.paused)return v.pause()
 if(v.currentTime>=d)v.currentTime=0
 v.play()
}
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
$('#sub').onchange=async e=>{
 if(!e.target.files.length)return
 try{cues=await readSubtitles(e.target.files[0]);last=-1}catch(error){alert(error.message)}
}
const numbers=document.querySelectorAll('#stats strong')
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
const overlay=$('#landmarks'), pen=overlay.getContext('2d')
$('#points').onclick=()=>{
 overlay.hidden=!overlay.hidden
 $('#points').setAttribute('aria-pressed',String(!overlay.hidden))
 if(!overlay.hidden)track()
}
function drawContour(p){
 pen.clearRect(0,0,overlay.width,overlay.height)
 if(!p||overlay.hidden)return
 pen.strokeStyle='#43e6b0'
 pen.lineWidth=1.5
 pen.beginPath()
 for(const [a,b] of FACEMESH_CONTOURS){
   pen.moveTo(p[a].x*overlay.width,p[a].y*overlay.height)
   pen.lineTo(p[b].x*overlay.width,p[b].y*overlay.height)
 }
 pen.stroke()
}
function mesh(p){
 drawContour(p)
 ctx.clearRect(0,0,800,620)
 $('#missing').textContent=p?'':model?'Лице извън кадър':'Мрежата е недостъпна'
 numbers[2].textContent=p?events.filter(e=>e.eye&&e.start<=v.currentTime).length:'—'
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
 try{
   faceInput.getContext('2d').drawImage(v,0,0,faceInput.width,faceInput.height)
   await model.send({image:faceInput})
 }catch(error){console.warn(error.message);model=null;mesh()}finally{busy=false;if(id!==epoch)track()}
}
v.onseeking=()=>{drawContour();epoch++;blinkTime=null;eyeOpen=false;ctx.clearRect(0,0,800,620)}
v.onseeked=()=>{last=-1}
function tick(){
 requestAnimationFrame(tick)
 let t=v.currentTime
 if(t>=d && !v.paused){v.pause();v.currentTime=d;stopAt=null;t=d}
 if(t===last)return
 if(stopAt&&t>=stopAt){v.pause();v.currentTime=Math.min(d,stopAt);stopAt=null;return}
 if(active&&last>=0&&last<active.start&&t>=active.start&&!v.seeking&&!matchMedia('(prefers-reduced-motion: reduce)').matches)active.node?.animate([{boxShadow:'0 0 0 7px #43e6b066'},{boxShadow:'none'}],300)
 if(Math.floor(t*10)!==Math.floor(last*10))numbers[0].textContent=pitch(t)||'—'
 updateChart?.(t)
 updatePlayback(t,v.paused,stopAt!=null)
 last=t
 head.style.left=$('#plot i').style.left=t/d*100+'%'
 $('time').textContent=fmt(t)+'.'+String(Math.floor(t*100)%100).padStart(2,'0')
 $('#clock').textContent=fmt(t)+' / '+fmt(d)
 play.textContent=v.paused?'▶':'Ⅱ'
 let pause=events.findLast(e=>e.pause&&e.end<=t)
 numbers[1].textContent=pause?(pause.end-pause.start).toFixed(2)+' s':'—'
 let c=cues.find(c=>t>=c.start&&t<c.end)
 let chunks=c?.text.match(/.{1,54}(?:\s|$)|\S{1,54}/g)
 const cursor=c?(t-c.start)/(c.end-c.start)*chunks.length:0
 const line=chunks?.[Math.floor(cursor)]??''
 const words=line.trim().split(/\s+/)
 const current=Math.floor((cursor%1)*words.length)
 if(caption.dataset.line!==line||caption.dataset.word!==String(current)){
   caption.dataset.line=line
   caption.dataset.word=String(current)
   caption.replaceChildren()
   if(line)words.forEach((word,i)=>{
     const span=document.createElement('span')
     span.textContent=word
     if(i===current)span.className='spoken'
     caption.append(span,' ')
   })
 }
 if(model)track();else mesh()
}
v.onpause=v.onplay=()=>last=-1
let toggle=document.createElement('button')
toggle.textContent='Лицева мрежа и сигнали';toggle.className='toggle';desk.append(toggle)
toggle.onclick=()=>desk.classList.toggle('expanded')
