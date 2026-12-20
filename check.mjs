import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const b=await chromium.launch({channel:process.env.CHROME_CHANNEL,args:['--no-sandbox','--enable-unsafe-swiftshader']})
let p=await b.newPage({viewport:{width:1440,height:900}})
p.setDefaultTimeout(7500)
p.on('pageerror',console.log)
p.on('console',m=>{if(m.text().includes('Content Security Policy'))console.log(m.text().slice(0,180))})
const url=process.env.REPLAY_URL||'http://localhost:5183'
await p.goto(url)
assert.equal(await p.locator('#local').count(),0)
await p.waitForTimeout(650)
await p.screenshot({path:'/private/tmp/astra-home.jpg'})
await p.setViewportSize({width:390,height:844})
await p.screenshot({path:'/private/tmp/astra-mobile.jpg'})
await p.route('**/fixture.mjs',route=>route.fulfill({path:'node_modules/mediabunny/dist/bundles/mediabunny.min.mjs',contentType:'text/javascript'}))
await p.setViewportSize({width:1280,height:800})
await p.goto(url)
const synthetic=await p.evaluate(async()=>{
 const {Output,BufferTarget,Mp4OutputFormat,CanvasSource,AudioBufferSource}=await import('/fixture.mjs')
 const canvas=document.createElement('canvas')
 canvas.width=320;canvas.height=180
 const ctx=canvas.getContext('2d')
 const target=new BufferTarget()
 const output=new Output({format:new Mp4OutputFormat(),target})
 const video=new CanvasSource(canvas,{codec:'avc',bitrate:250000})
 const audio=new AudioBufferSource({codec:'aac',bitrate:96000})
 output.addVideoTrack(video)
 output.addAudioTrack(audio)
 await output.start()
 for(let i=0;i<36;i++){
   ctx.fillStyle=i<30?'blue':'red'
   ctx.fillRect(0,0,320,180)
   ctx.fillStyle='white';ctx.font='40px Arial';ctx.fillText(String(i),100,100)
   await Promise.all([video.add(i,1),audio.add(new AudioBuffer({length:48000,sampleRate:48000}))])
 }
 await output.finalize()
 return Array.from(new Uint8Array(target.buffer))
})
const fixture={name:'36s.mp4',mimeType:'video/mp4',buffer:Buffer.from(synthetic)}
const mock={visual:'Син фон.',evidence:[
 {kind:'speech',start:1,end:3,text:'Виждам само зелено.'},
 {kind:'visual',start:2,end:4,text:'Син фон.'}
],findings:[{first:0,second:1,confidence:90,reason:'Различни цветове.',question:'Къде?'}]}
const key='sk-fake-local-only-test'
const calls=[]
let mp4, videoResponse
p.on('request',r=>{
 if(!r.url().startsWith('https://api.openai.com/')){
   assert.ok(!JSON.stringify([r.url(),r.headers(),r.postData()]).includes(key))
 }
})
await p.route('https://api.openai.com/**',async route=>{
 const req=route.request()
 assert.equal(req.headers().authorization,'Bearer '+key)
 calls.push(req.method())
 if(req.method()==='GET')return route.fulfill({json:videoResponse})
 if(req.method()==='DELETE')return route.fulfill({json:{deleted:true}})
 if(req.url().endsWith('/files')){
   const form=await new Response(req.postDataBuffer(),{headers:{'Content-Type':req.headers()['content-type']}}).formData()
   mp4=await form.get('file').arrayBuffer()
   return route.fulfill({json:{id:'file-mock'}})
 }
 const video=req.postDataJSON().tools[0].type==='video_read'
 if(video){
   assert.doesNotMatch(req.postData(),/OneCoin|DOJ|dossier|Игнатова/i)
   assert.deepEqual(req.postDataJSON().tools,[{type:'video_read',execution:'server'}])
   assert.equal(req.postDataJSON().model,'gpt-6.3-astra')
   assert.equal(req.postDataJSON().background,true)
   assert.equal(req.postDataJSON().store,false)
   assert.equal(req.postDataJSON().max_tool_calls,2)
   const details={challenge:'Как се проверява?',reason:'Тестово основание.',alternative:'Възможна грешка.',language:'Тест',face:'Няма лице',movement:'Няма жестове',voice:'Тих говор'}
   mock.behavior=[{start:0,end:6,change:12,note:'Равномерно темпо.'},{start:6,end:33,change:null,note:'Няма база.'},{start:33,end:36,change:88,note:'Дълга пауза.'}]
   mock.findings=[]
   mock.evidence[0].assessment={...details,score:90}
   mock.evidence[1].assessment=null
   mock.evidence.push({start:6,end:9,kind:'speech',text:'Въпрос?',assessment:{...details,score:null}})
   mock.evidence.push({start:33,end:35,kind:'speech',text:'Твърдение',assessment:{...details,score:0}})
 }
 const content=video?{text:JSON.stringify(mock)}:{text:'Резултат',annotations:[{type:'url_citation',url:'https://example.org',title:'Пример',end_index:8}]}
 const json={status:'completed',usage:{input_tokens:10000,output_tokens:500,total_tokens:10500,input_tokens_details:{cached_tokens:1000,cache_write_tokens:1000}},output:[...(video?[]:[{type:'web_search_call'}]),{type:'video_read_call',status:'completed',call_id:'abc'},{type:'video_read_call_output',status:'completed',call_id:'abc'},{type:'message',content:[{type:'output_text',...content}]}]}
 if(!video)return route.fulfill({json})
 videoResponse=json
 await route.fulfill({json:{id:'resp_mock',status:'queued',output:[]}})
})
await p.setInputFiles('#file',fixture)
await p.click('#start')
await p.fill('#secret',key)
await p.click('#settings .primary')
assert.equal(await p.inputValue('#secret'),'')
assert.deepEqual(calls,[])
await p.reload()
assert.equal(await p.innerText('#keyState'),'Ключът е зареден')
await p.setInputFiles('#file',fixture)
assert.equal(await p.isVisible('#priceTip'),false)
await p.hover('.hint button')
assert.match(await p.innerText('#priceTip'),/20 цента/)
await p.waitForTimeout(300)
await p.screenshot({path:'/private/tmp/astra-price.jpg'})
await p.click('#start')
await p.waitForSelector('#report:visible, #start:enabled',{timeout:30000})
if(!mp4)throw Error(await p.innerText('#step'))
const {Input,BufferSource,MP4}=await import('mediabunny')
const input=new Input({source:new BufferSource(mp4),formats:[MP4]})
const duration=await input.computeDuration()
console.log('MP4',duration,mp4.byteLength)
assert.ok(duration>35.5&&duration<36.5&&await input.getPrimaryAudioTrack())
input.dispose()
assert.deepEqual(calls,['POST','POST','GET','DELETE'])
await p.waitForSelector('.marker.ai')
assert.match(await p.innerText('#cost summary'),/0.0944/)
assert.equal(await p.locator('#claimGraph .rated').last().innerText(),'0%')
assert.equal(await p.locator('.breakdown').count(),3)
assert.match(await p.locator('#report pre').last().textContent(),/"findings":\[\]/)
assert.equal(await p.locator('#claimGraph .rated').first().innerText(),'90%')
await p.evaluate(()=>{const video=document.querySelector('video');video.pause();video.currentTime=1.6})
await p.waitForSelector('.alert #banner')
assert.equal(await p.innerText('#digit'),'90%')
assert.equal(await p.innerText('#behaviorNow'),'12/100')
assert.equal(await p.locator('#behaviorGraph button').count(),3)
assert.match(await p.locator('.breakdown').first().innerText(),/Как се проверява/)
await p.waitForTimeout(500)
await p.screenshot({path:'/private/tmp/replay-monitor.jpg'})
await p.locator('#claimGraph .unknown').last().click()
await p.waitForFunction(()=>document.querySelector('video').currentTime>5)
assert.equal(await p.locator('#claimGraph .unknown').last().innerText(),'?')
await p.locator('#behaviorGraph button').last().click()
await p.waitForFunction(()=>document.querySelector('#behaviorNow').textContent==='88/100')
assert.equal(await p.innerText('#claimNow'),'0%')
assert.equal(await p.isVisible('#banner'),false)
p.once('dialog',dialog=>dialog.accept())
await p.getByText('Провери онлайн ↗').first().click()
await p.waitForSelector('#report .cue a')
assert.match(await p.innerText('#cost summary'),/0.1988/)
assert.ok(!await p.evaluate(k=>JSON.stringify([sessionStorage,document.body.innerHTML]).includes(k),key))
await p.click('#openSettings')
await p.click('#forget')
assert.equal(await p.innerText('#keyState'),'API ключ')
console.log('OK',calls)
await p.reload()
assert.equal(await p.innerText('#keyState'),'API ключ')
assert.equal(await p.evaluate(()=>localStorage.getItem('replay.openai.apiKey')),null)
await p.setInputFiles('#file',{...fixture,name:'renamed.mp4'})
await p.waitForFunction(()=>document.querySelector('#start').textContent.includes('запазения'))
await p.click('#start')
await p.waitForSelector('#report:visible')
assert.equal(await p.innerText('#cost summary'),'Кеш · $0')
assert.equal(calls.length,5)
await p.reload()
p.once('dialog',dialog=>dialog.accept())
await p.click('#clearCache')
await p.waitForFunction(()=>document.querySelector('#clearCache').textContent.includes('изчистен'))
await p.setInputFiles('#file',fixture)
await p.waitForFunction(()=>document.querySelector('#start').textContent.includes('платения'))
await p.reload()
await p.click('#demo')
await p.waitForSelector('.simulation.studio',{timeout:20000})
await p.evaluate(()=>{const video=document.querySelector('video');video.pause();video.currentTime=8})
await p.waitForSelector('.alert #banner')
assert.equal(await p.innerText('#digit'),'94%')
assert.equal(calls.length,5)
await p.waitForTimeout(600)
await p.screenshot({path:'/private/tmp/replay-demo.jpg'})
await b.close()
