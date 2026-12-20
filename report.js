import {t} from './i18n.js'
import {channels} from './assessment.js'
import {ledger} from './usage.js'
import {checkClaim} from './video-api.mjs'
import {currentKey,configureKey} from './settings.js'
import {repetitions} from './signals.js'

function el(tag,text,cls){
 const node=document.createElement(tag)
 node.textContent=text
 if(cls)node.className=cls
 return node
}
function button(text,action){
 const node=el('button',text)
 node.onclick=action
 return node
}
function citationText(result){
 const node=el('p','')
 let offset=0
 for(const {url,title,end} of result.sources){
   const next=Math.max(offset,Number.isInteger(end)?end:result.text.length)
   const link=el('a',title||new URL(url).hostname)
   link.href=url
   link.target='_blank'
   link.rel='noopener noreferrer'
   node.append(result.text.slice(offset,next),' ',link,' ')
   offset=next
 }
 node.append(result.text.slice(offset))
 return node
}

export const toMoments=evidence=>evidence.map(c=>({...c,quote:c.text,ai:true,score:c.assessment?.score,
   text:c.assessment?.reason??c.text}))
export const toChanges=behavior=>behavior.map(e=>({...e,text:e.note,ai:true,behavior:true}))

export function showReport(data,events,metrics,fmt,duration,watch){
 const {evidence,findings,tokens,visual}=data
 const report=document.querySelector('#report')
 const checks={}
 const count=evidence.filter(e=>e.assessment?.score!=null).length
 const title=t('Оценени реплики · ','Rated lines · ')+count+t('   /   Противоречия · ','   /   Contradictions · ')+findings.length
 const exportReport=button(t('Изтегли JSON','Download JSON'),()=>{
   const measurements=events.filter(e=>!e.ai).map(({start,end,text})=>({start,end,text}))
   const output={...data,usage:ledger,checks,measurements,medianHz:metrics?.median,
     interpretation:t('Субективен индекс на подозрение, без статистическа калибрация.','Subjective suspicion index without statistical calibration.')}
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob([JSON.stringify(output,null,2)],{type:'application/json'}))
   a.download='replay.json'
   a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 })
 exportReport.id='export'
 report.replaceChildren(exportReport,el('span',data.simulation?t('ДЕМО · СИМУЛАЦИЯ','DEMO · SIMULATION'):'GPT-6.3 ASTRA'+(tokens?'   /   '+tokens+t(' токена',' tokens'):''),'eyebrow'),
   el('h3',title),el('p',visual),el('small',t('Индексът показва колко основания за подозрение вижда Astra. Не е измерена вероятност за лъжа. Нисък индекс не доказва истинност.','The index shows how much ground for suspicion Astra sees. It is not a measured probability of lying. A low index does not prove truthfulness.')))
 if(data.unsaved)report.prepend(el('p',t('Записът в кеша е неуспешен. Изтегли JSON преди да затвориш.','Saving to the cache failed. Download the JSON before closing.')))
 if(data.cleanupPending)report.append(el('p',t('Изтриването не е потвърдено. Файлът изтича след час.','Deletion was not confirmed. The file expires in an hour.')))
 if(data.diagnostics){
   const details=el('details','')
   details.append(el('summary',t('Промпт и оригинален текстов отговор на Astra','Prompt and original text answer from Astra')),el('pre',data.diagnostics.prompt),el('pre',data.diagnostics.answer))
   report.append(details)
 }
 const changes=toChanges(data.behavior)
 const summary=el('details','')
 summary.append(el('summary',t('Промени в поведението · ','Behaviour changes · ')+changes.length+t(' интервала',changes.length===1?' interval':' intervals')))
 for(const e of changes){
   summary.append(button('▶  '+fmt(e.start)+'   '+(e.change==null?t('Без база','No baseline'):e.change+'/100')+' · '+e.note,()=>watch(e)))
 }
 report.append(summary)
 const moments=toMoments(evidence)
 const jump=i=>button('▶  '+fmt(evidence[i].start)+'   '+evidence[i].text,()=>watch(moments[i]))
 for(const {first,second,confidence,reason,question} of findings){
   const row=el('div','')
   row.append(el('b',confidence+t('% увереност в противоречието','% confidence in the contradiction')),el('p',reason),el('p',question))
   for(const i of new Set([first,second])){
     if(moments[i].kind==='speech')moments[i].conflict=true
     row.append(jump(i))
   }
   report.append(row)
 }
 const speech=evidence.filter(e=>e.kind==='speech')
 for(const [phrase,items] of repetitions(speech)){
   const row=el('div','')
   row.append(el('b',t('„','“')+phrase+t('“','”')+' × '+items.length))
   for(const item of new Set(items))row.append(jump(evidence.indexOf(item)))
   report.append(row)
 }
 if(evidence.length&&!data.simulation)report.append(el('h3',t('Реплики и кадри','Lines and frames')),el('small',t('Публичната проверка изпраща избраната реплика за уеб търсене и се таксува допълнително.','The public check sends the chosen line to web search and is billed extra.')))
 evidence.forEach((cue,i)=>{
   const row=el('div','','cue')
   row.append(el('span',cue.kind==='speech'?t('РЕЧ','SPEECH'):t('КАДЪР','FRAME'),'eyebrow'),jump(i))
   if(!data.simulation&&cue.kind==='speech'){
     const search=button(t('Провери онлайн ↗','Check online ↗'),async()=>{
       if(!currentKey())return configureKey()
       if(!confirm(t('Платена заявка за търсене в интернет чрез OpenAI. Изпрати само публична информация.','Paid web search request through OpenAI. Send only public information.')+'\n\n'+cue.text))return
       search.disabled=true
       search.textContent=t('Търсене…','Searching…')
       try{
         checks[i]=await checkClaim(cue.text,currentKey(),new AbortController().signal)
         row.append(citationText(checks[i]))
         search.textContent=t('Източници ↓','Sources ↓')
       }catch(error){
         search.textContent=error.shown?error.message:t('Неуспешна проверка','Check failed')
         search.disabled=false
       }
     })
     row.append(search)
   }
   if(cue.assessment){
     const a=cue.assessment
     const details=el('section','','breakdown')
     details.append(el('b',a.score==null?t('Без твърдение','No claim'):a.score+t('% · индекс на подозрение','% · suspicion index')),el('p',a.reason))
     for(const [key,label] of Object.entries(channels)){
       const line=el('p','')
       line.append(el('em',label+'  '),a[key]||t('Няма наблюдение','No observation'))
       details.append(line)
     }
     details.append(el('p',t('Друго обяснение — ','Other explanation — ')+a.alternative),el('p',t('За проверка — ','To verify — ')+a.challenge))
     row.append(details)
   }
   report.append(row)
 })
 document.querySelector('.controls').append(button(t('Анализ · ','Analysis · ')+count+' ↓',()=>report.scrollIntoView()))
 document.querySelector('label[for=sub]').hidden=true
 report.hidden=false
 return {moments,changes}
}
