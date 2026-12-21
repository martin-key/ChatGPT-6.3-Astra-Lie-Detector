import {lang,locale,t as tr,fail,setLang,localize} from './i18n.js'
import './hero.js'
import {fingerprint,lookup,once} from './cache.js'
import {playback} from './playback.js'
import {currentKey,configureKey} from './settings.js'
import {inspectAudio,blinkDetector} from './signals.js'
import {showReport,toMoments,toChanges} from './report.js'
import {chart} from './evidence.js'
import {analyzeVideo} from './video-api.mjs'
import '@fontsource-variable/inter'
import '@fontsource/ibm-plex-mono/latin-400.css'
// Кирилицата в моноширокия шрифт, иначе етикетите падат към сериф.
import '@fontsource/ibm-plex-mono/cyrillic-400.css'
import {createIcons,Info,Database,KeyRound,Upload,ShieldCheck,Plus,Maximize,RotateCcw,SkipBack,Play,Pause,Volume2,VolumeX} from 'lucide'
localize()
createIcons({icons:{Info,Database,KeyRound,Upload,ShieldCheck,Plus,Maximize,RotateCcw,SkipBack,Play,Pause,Volume2,VolumeX}})
const langButton=document.querySelector('#lang')
langButton.textContent=lang==='en'?'БГ':'EN'
langButton.lang=lang==='en'?'bg':'en'
langButton.setAttribute('aria-label',lang==='en'?'Български':'English')
langButton.onclick=()=>{
 if(!document.querySelector('#desk').hidden&&!confirm(tr('Смяната на езика презарежда страницата и затваря видеото. Запазените анализи остават.','Switching the language reloads the page and closes the video. Saved analyses are kept.')))return
 setLang(lang==='en'?'bg':'en')
}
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
 }catch{message(tr('За демото използвай Chrome с H.264.','Use Chrome with H.264 for the demo.'))}
 finally{$('#demo').disabled=false}
}
function load(f){
 if(!f)return
 if(f.size>5e9||!/\.(webm|mov|mp4)$/i.test(f.name))return message(tr('Провери формата и размера на файла.','Check the file format and size.'))
 source=f
 v.onerror=()=>message(tr('Браузърът не поддържа този видео кодек.','The browser does not support this video codec.'))
 v.onloadeddata=async()=>{
 d=v.duration
 // Записи от браузър (WebM) често нямат продължителност в метаданните.
 if(!Number.isFinite(d))d=await import('./clip.js').then(m=>m.clipDuration(f)).catch(()=>NaN)
 if(!Number.isFinite(d)||!d)return message(tr('Не е открита продължителност.','Could not read the duration.'))
 $('#upload').hidden=true;desk.hidden=false
 if(demo){
   document.body.classList.add('simulation')
   $('#options').hidden=true
   $('#consent').hidden=true
   $('#videoTitle').textContent=tr('Подготовка на демонстрацията…','Preparing the demo…')
   start.hidden=true
   start.click()
   return
 }
 $('#options').hidden=false
 $('#videoTitle').textContent=f.name
 $('#preview p').textContent=fmt(d)+' · '+tr('Видео API','Video API')
 start.disabled=true
 try{
   cacheId=await fingerprint(f,step)
   // По-старите отчети покриват само първите 30 секунди.
   if(d>30)cacheId+=':full'
   // Отчетите на английски се пазят отделно.
   if(lang==='en')cacheId+=':en'
   cached=await lookup(cacheId)
   if(cached){
     $('#options').hidden=true
     start.textContent=tr('Отвори запазения анализ','Open the saved analysis')
     step.textContent=tr('От кеша · Без нова заявка и разход','From the cache · No new request or cost')
   }else{
     start.textContent=tr('Анализирай през платения API','Analyze with the paid API')
     step.textContent=tr('Отчетът с репликите ще се запази в този браузър.','The report will be saved in this browser.')
   }
   start.disabled=false
 }catch{step.textContent=tr('Кешът е недостъпен. Разреши съхранение на данни за сайта.','The cache is unavailable. Allow this site to store data.')}
 }
 v.src=URL.createObjectURL(f)
}
$('#reset').onclick=$('#back').onclick=()=>location.reload()
async function audio(buffer){
 const samples=buffer.getChannelData(0),rate=buffer.sampleRate
 metrics=await inspectAudio(buffer,$('#plot canvas'))
 $('#baseline').textContent=metrics.median?tr('Медиана ','Median ')+metrics.median+' Hz':tr('Без ясен тон','No clear pitch')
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
 if(quiet>.05&&t-quiet>=.35)events.push({start:quiet,end:t,text:lang==='en'?'Audio pause of '+(t-quiet).toFixed(2)+' s.':'Пауза в звука от '+(t-quiet).toFixed(2)+' сек.',pause:true})
 quiet=null
 }
 }
}
// Медиана на гласа за последните 1,5 секунди, закръглена, за да не трепти показанието.
// Кратките паузи между думите не го нулират.
function pitch(t){
 if(!metrics)return '—'
 const at=Math.floor(t/metrics.interval),span=Math.round(1.5/metrics.interval)
 let voiced=metrics.hz.slice(Math.max(0,at-span+1),at+1).filter(Boolean)
 if(voiced.length<3)voiced=metrics.hz.slice(Math.max(0,at-span*2+1),at+1).filter(Boolean)
 if(voiced.length<3)return '—'
 voiced.sort((a,b)=>a-b)
 const hz=Math.round(voiced[voiced.length>>1]/10)*10
 const delta=metrics.median?Math.round((hz/metrics.median-1)*10)*10:0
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
   track.onerror=()=>{cleanup();reject(fail('Провери файла със субтитри.','Check the subtitle file.'))}
   track.src=url
   v.append(track)
   track.track.mode='hidden'
 })
}

let FACEMESH_CONTOURS,FACEMESH_TESSELATION,FACEMESH_LEFT_EYE,FACEMESH_RIGHT_EYE
let updatePlayback,measured=false,faceInput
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
const watch=e=>{observe(e);replay();v.scrollIntoView({block:'center'})}
const progress=$('#progress'),bar=$('#bar')
let began,clock
function working(phase,detail='',value=null){
 if(!clock){
   began=Date.now()
   clock=setInterval(()=>$('#elapsed').textContent=fmt((Date.now()-began)/1000),1000)
   $('#elapsed').textContent=fmt(0)
 }
 progress.hidden=false
 progress.classList.remove('failed')
 $('#retry').hidden=true
 $('#phase').textContent=phase
 $('#phaseDetail').textContent=detail
 bar.classList.toggle('indeterminate',value==null)
 bar.firstElementChild.style.width=value==null?'':Math.round(value*100)+'%'
 if(value==null)bar.removeAttribute('aria-valuenow')
 else bar.setAttribute('aria-valuenow',Math.round(value*100))
}
function stopWorking(){clearInterval(clock);clock=null;progress.hidden=true}
$('#retry').onclick=()=>start.onclick()

let graphs,studio,opened=false,analyzing=false,clipBytes,moments=[],changes=[]
function clearSegments(){
 for(const e of events)if(e.ai)e.node?.remove()
 events.splice(0,events.length,...events.filter(e=>!e.ai))
 moments=[];changes=[]
 processing()
}
// Докато не пристигне първият сегмент, видеото показва „Обработка“.
function processing(){$('#processing').hidden=!(analyzing&&!moments.length)}
function addSegments(nextMoments,nextChanges){
 graphs??=chart(d,watch,fmt)
 moments.push(...nextMoments);changes.push(...nextChanges)
 events.push(...nextMoments)
 if(opened)nextMoments.forEach(marker)
 cues=moments.filter(e=>e.kind==='speech').map(({start,end,quote})=>({start,end,text:quote}))
 graphs.set(moments,changes)
 updatePlayback?.refresh()
 last=-1
 processing()
}
function onProgress(p){
 if(p.phase==='upload')return working(tr('Изпращане към OpenAI','Sending to OpenAI'),(p.bytes/1e6).toFixed(1)+' MB')
 if(p.phase==='watch'){
   working(tr('Astra гледа видеото','Astra is watching the video'),tr('Сегментите ще се появят тук, щом започнат да пристигат. Не затваряй страницата.','Segments will appear here as they arrive. Keep this page open.'))
   $('label[for=sub]').hidden=true
   addSegments([],[])
   studio??=openStudio()
   return
 }
 if(p.evidence.length<moments.length||p.behavior.length<changes.length)clearSegments()
 addSegments(toMoments(p.evidence.slice(moments.length)),toChanges(p.behavior.slice(changes.length)))
 const reached=list=>Math.min(1,(list.at(-1)?.end??0)/d)
 if(changes.length)working(tr('Astra описва поведението','Astra is describing behaviour'),tr('до ','up to ')+fmt(reached(changes)*d)+tr(' от ',' of ')+fmt(d),.75+.2*reached(changes))
 else working(tr('Astra оценява репликите','Astra is rating the lines'),moments.length?moments.length+tr(' сегмента · до ',' segments · up to ')+fmt(reached(moments)*d)+tr(' от ',' of ')+fmt(d):tr('Първият сегмент пристига…','The first segment is on its way…'),.75*reached(moments))
}
start.onclick=async()=>{
 if(!demo&&!agree.checked){
   step.textContent=tr('Приеми условията за ползване, за да продължиш.','Accept the terms of use to continue.')
   return agree.focus()
 }
 if(!demo&&!cached&&!currentKey())return configureKey()
 start.disabled=true
 if(!demo){
   clearSegments()
   step.textContent=''
   working(tr('Измерване на звука','Measuring the audio'))
 }
 if(!measured&&!demo){
   try{
     const {clipAudio}=await import('./clip.js')
     const decoded=await clipAudio(source,d)
     if(decoded)await audio(decoded)
   }catch{}
   measured=true
 }
   try{
     let data=demo
     if(!demo){
     $('#clearCache').disabled=true
     data=await once(cacheId,async()=>{
     if(cached)throw fail('Кешът е изчистен. Зареди видеото отново.','The cache was cleared. Load the video again.')
     analyzing=true
     if(!clipBytes){
       working(tr('Подготовка на видеото','Preparing the video'),'',0)
       const {makeClip}=await import('./clip.js')
       const body=await makeClip(source,v,d,p=>working(tr('Подготовка на видеото','Preparing the video'),Math.round(p*100)+'%',p))
       clipBytes=await body.arrayBuffer()
     }
     if(!currentKey())throw fail('Добави API ключ в настройките.','Add an API key in the settings.')
     return analyzeVideo(clipBytes,currentKey(),new AbortController().signal,onProgress,lang)
     })
     clipBytes=null
     if(data.cached){
       $('#cost').hidden=false
       $('#cost summary').textContent=tr('Кеш · $0','Cache · $0')
       $('#cost section').textContent=tr('Запазен на ','Saved on ')+new Date(data.savedAt).toLocaleString(locale)
     }
     }
     const final=showReport(data,events,metrics,fmt,d,watch)
     clearSegments()
     addSegments(final.moments,final.changes)
   }catch(error){
     const text=error.shown?error.message:tr('Неуспешен анализ. Провери връзката, формата и достъпа до Video API.','Analysis failed. Check the connection, the format and access to the Video API.')
     start.disabled=false
     stopWorking()
     if(studio){
       working(text,moments.length?tr('Показаните сегменти са от непълен анализ. Новият опит се таксува отделно.','The segments shown are from an incomplete analysis. A new attempt is billed separately.'):tr('Новият опит се таксува отделно.','A new attempt is billed separately.'),0)
       clearInterval(clock);clock=null
       progress.classList.add('failed')
       $('#retry').hidden=false
     }else step.textContent=text
     return
   }finally{$('#clearCache').disabled=false;analyzing=false;last=-1;processing()}
 if(!studio)step.textContent=tr('Зареждане на лицевата мрежа…','Loading the face mesh…')
 stopWorking()
 await (studio??=openStudio())
}
// refineLandmarks е нужно за клепачите. Без него затворените очи изглеждат отворени.
async function faceMesh(engine){
 const mesh=new engine.FaceMesh({locateFile:f=>'/mp/'+f})
 mesh.setOptions({maxNumFaces:1,staticImageMode:true,refineLandmarks:true})
 await mesh.initialize()
 return mesh
}
async function openStudio(){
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
 model=await faceMesh(engine)
 if(!demo)countBlinks(engine)
 }catch(error){console.warn(error.message);model=null}
 overlay.width=960
 overlay.height=Math.round(960*v.videoHeight/v.videoWidth)
 $('#points').hidden=!model
 preview.hidden=true
 for(let el of [face,stats,card,timeline,$('.tools')])el.hidden=false
 $('#filename').textContent=demo?tr('ДЕМО · Склад 04 · Симулация','DEMO · Warehouse 04 · Simulation'):source.name+' · '+tr('Видео API · ','Video API · ')+fmt(d)
 document.body.classList.add('studio');desk.classList.add('enter')
 opened=true
 for(let e of events)marker(e)
 updatePlayback=playback(events,metrics,d,observe)
 if(model)$('#points').click()
 observe(null)
 tick()
 if(demo)v.muted=true
 v.play().catch(()=>{})
}
function marker(e){
 let m=document.createElement('button');m.className='marker'+(e.ai?' ai':e.eye?' eye':'')
 if(e.score>75)m.classList.add('flag')
 m.style.left=e.start/d*100+'%';m.title=fmt(e.start)+' '+e.text
 m.onclick=ev=>{ev.stopPropagation();observe(e);replay()}
 rail.append(m);e.node=m
}
function observe(e){
 active=e;repeat.disabled=!e;selection.hidden=!e
 $('#label').textContent=(e?.behavior?tr('Промяна в поведението · ','Behaviour change · ')+(e.change==null?tr('Без база','No baseline'):e.change+'/100'):e?.ai?(demo?tr('Демо • симулация','Demo • simulation'):e.score==null?tr('Astra • момент','Astra • moment'):'Astra • '+e.score+tr('% индекс на подозрение','% suspicion index')):tr('Локално измерване','Local measurement'))+(e?'   '+fmt(e.start):'')
 $('#label').style.color=e?.score>75?'#ff7180':e?.ai?'#1d9cff':''
 $('article p').textContent=e?.text||tr('Пусни записа, за да проследиш репликите и сигналите.','Play the recording to follow the lines and signals.')
 const movement=e?.assessment?.movement
 $('#movement').hidden=!movement
 $('#movement span').textContent=movement??''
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
document.onkeydown=e=>{
 if(e.key==='Escape')document.body.classList.remove('show')
 // Интервал спира и пуска, M изключва звука, когато фокусът не е в поле или бутон.
 if(desk.hidden||e.target.closest('input,textarea,button,select,dialog,a')||e.ctrlKey||e.metaKey||e.altKey)return
 if(e.key===' '||e.key==='k'){e.preventDefault();play.onclick()}
 if(e.key==='m')$('#mute').click()
}
$('#sub').onchange=async e=>{
 if(!e.target.files.length)return
 try{cues=await readSubtitles(e.target.files[0]);last=-1}catch(error){alert(error.message)}
}
const numbers=document.querySelectorAll('#stats strong')
// До коя секунда са преброени миганията. null означава, че броенето е невъзможно.
let scanned=null
async function countBlinks(engine){
 let reader
 try{
   const {frames}=await import('./clip.js')
   const input=engine.document.createElement('canvas')
   input.width=faceInput.width;input.height=faceInput.height
   const g=input.getContext('2d',{willReadFrequently:true})
   reader=await faceMesh(engine)
   let p,seen=false
   reader.onResults(r=>p=r.multiFaceLandmarks?.[0])
   const next=blinkDetector((start,end)=>{
     const e={start,end,eye:true,text:tr('Мигане.','Blink.')}
     events.push(e);marker(e);last=-1
   })
   scanned=0
   for await(const {time,canvas} of frames(source,d,.04,input.width,input.height)){
     p=null
     if(canvas){g.drawImage(canvas,0,0);await reader.send({image:input})}
     const distance=(i,j)=>Math.hypot((p[i].x-p[j].x)*input.width,(p[i].y-p[j].y)*input.height)
     next(time,p?(distance(159,145)/distance(33,133)+distance(386,374)/distance(362,263))/2:null)
     seen||=Boolean(p)
     scanned=time
     await new Promise(resolve=>setTimeout(resolve))
   }
   scanned=seen?Infinity:null
 }catch(error){console.warn(error.message);scanned=null}
 finally{reader?.close();last=-1}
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
 $('#missing').textContent=p?'':model?tr('Лице извън кадър','Face out of frame'):tr('Мрежата е недостъпна','Mesh unavailable')
 numbers[2].textContent=scanned===null?'—':events.filter(e=>e.eye&&e.end<=v.currentTime).length+(scanned<v.currentTime?'…':'')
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
 poses.set(key,p);mesh(p)
 })
 try{
   faceInput.getContext('2d').drawImage(v,0,0,faceInput.width,faceInput.height)
   await model.send({image:faceInput})
 }catch(error){console.warn(error.message);model=null;mesh()}finally{busy=false;if(id!==epoch)track()}
}
v.onseeking=()=>{drawContour();epoch++;ctx.clearRect(0,0,800,620)}
v.onseeked=()=>{last=-1}
function tick(){
 requestAnimationFrame(tick)
 let t=v.currentTime
 if(t>=d && !v.paused){v.pause();v.currentTime=d;stopAt=null;t=d}
 if(t===last)return
 if(stopAt&&t>=stopAt){v.pause();v.currentTime=Math.min(d,stopAt);stopAt=null;return}
 if(active&&last>=0&&last<active.start&&t>=active.start&&!v.seeking&&!matchMedia('(prefers-reduced-motion: reduce)').matches)active.node?.animate([{boxShadow:'0 0 0 7px #43e6b066'},{boxShadow:'none'}],300)
 if(Math.floor(t)!==Math.floor(last))numbers[0].textContent=pitch(t)
 graphs?.update(t)
 updatePlayback(t,v.paused,stopAt!=null,analyzing)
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
// Бутоните върху видеото.
const screen=$('#screen'),volume=$('#volume'),mute=$('#mute')
function videoState(){
 screen.classList.toggle('paused',v.paused)
 const quiet=v.muted||v.volume===0
 screen.classList.toggle('muted',quiet)
 mute.setAttribute('aria-pressed',String(quiet))
 volume.value=quiet?0:v.volume
 volume.style.setProperty('--level',volume.value*100+'%')
}
v.onpause=v.onplay=()=>{last=-1;videoState()}
v.onvolumechange=videoState
$('#bigPlay').onclick=$('#videoPlay').onclick=()=>play.onclick()
v.onclick=()=>play.onclick()
mute.onclick=()=>{
 if(v.muted||v.volume===0){v.muted=false;if(v.volume===0)v.volume=.6}
 else v.muted=true
}
volume.oninput=()=>{v.volume=Number(volume.value);v.muted=v.volume===0}
videoState()
let toggle=document.createElement('button')
toggle.textContent=tr('Лицева мрежа и сигнали','Face mesh and signals');toggle.className='toggle';desk.append(toggle)
toggle.onclick=()=>desk.classList.toggle('expanded')
