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
 const title='Оценени реплики · '+count+'   /   Противоречия · '+findings.length
 const exportReport=button('Изтегли JSON',()=>{
   const measurements=events.filter(e=>!e.ai).map(({start,end,text})=>({start,end,text}))
   const output={...data,usage:ledger,checks,measurements,medianHz:metrics?.median,
     interpretation:'Субективен индекс на подозрение, без статистическа калибрация.'}
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob([JSON.stringify(output,null,2)],{type:'application/json'}))
   a.download='replay.json'
   a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 })
 exportReport.id='export'
 report.replaceChildren(exportReport,el('span',data.simulation?'ДЕМО · СИМУЛАЦИЯ':'GPT-6.3 ASTRA'+(tokens?'   /   '+tokens+' токена':''),'eyebrow'),
   el('h3',title),el('p',visual),el('small','Индексът показва колко основания за подозрение вижда Astra. Не е измерена вероятност за лъжа. Нисък индекс не доказва истинност.'))
 if(data.unsaved)report.prepend(el('p','Записът в кеша е неуспешен. Изтегли JSON преди да затвориш.'))
 if(data.cleanupPending)report.append(el('p','Изтриването не е потвърдено. Файлът изтича след час.'))
 if(data.diagnostics){
   const details=el('details','')
   details.append(el('summary','Промпт и оригинален текстов отговор на Astra'),el('pre',data.diagnostics.prompt),el('pre',data.diagnostics.answer))
   report.append(details)
 }
 const changes=toChanges(data.behavior)
 const summary=el('details','')
 summary.append(el('summary','Промени в поведението · '+changes.length+' интервала'))
 for(const e of changes){
   summary.append(button('▶  '+fmt(e.start)+'   '+(e.change==null?'Без база':e.change+'/100')+' · '+e.note,()=>watch(e)))
 }
 report.append(summary)
 const moments=toMoments(evidence)
 const jump=i=>button('▶  '+fmt(evidence[i].start)+'   '+evidence[i].text,()=>watch(moments[i]))
 for(const {first,second,confidence,reason,question} of findings){
   const row=el('div','')
   row.append(el('b',confidence+'% увереност в противоречието'),el('p',reason),el('p',question))
   for(const i of new Set([first,second])){
     if(moments[i].kind==='speech')moments[i].conflict=true
     row.append(jump(i))
   }
   report.append(row)
 }
 const speech=evidence.filter(e=>e.kind==='speech')
 for(const [phrase,items] of repetitions(speech)){
   const row=el('div','')
   row.append(el('b','„'+phrase+'“ × '+items.length))
   for(const item of new Set(items))row.append(jump(evidence.indexOf(item)))
   report.append(row)
 }
 if(evidence.length&&!data.simulation)report.append(el('h3','Реплики и кадри'),el('small','Публичната проверка изпраща избраната реплика за уеб търсене и се таксува допълнително.'))
 evidence.forEach((cue,i)=>{
   const row=el('div','','cue')
   row.append(el('span',cue.kind==='speech'?'РЕЧ':'КАДЪР','eyebrow'),jump(i))
   if(!data.simulation&&cue.kind==='speech'){
     const search=button('Провери онлайн ↗',async()=>{
       if(!currentKey())return configureKey()
       if(!confirm('Платена заявка за търсене в интернет чрез OpenAI. Изпрати само публична информация.\n\n'+cue.text))return
       search.disabled=true
       search.textContent='Търсене…'
       try{
         checks[i]=await checkClaim(cue.text,currentKey(),new AbortController().signal)
         row.append(citationText(checks[i]))
         search.textContent='Източници ↓'
       }catch(error){
         search.textContent=/[а-я]/.test(error.message)?error.message:'Неуспешна проверка'
         search.disabled=false
       }
     })
     row.append(search)
   }
   if(cue.assessment){
     const a=cue.assessment
     const details=el('section','','breakdown')
     details.append(el('b',a.score==null?'Без твърдение':a.score+'% · индекс на подозрение'),el('p',a.reason))
     for(const [key,label] of Object.entries(channels)){
       const line=el('p','')
       line.append(el('em',label+'  '),a[key]||'Няма наблюдение')
       details.append(line)
     }
     details.append(el('p','Друго обяснение — '+a.alternative),el('p','За проверка — '+a.challenge))
     row.append(details)
   }
   report.append(row)
 })
 document.querySelector('.controls').append(button('Анализ · '+count+' ↓',()=>report.scrollIntoView()))
 document.querySelector('label[for=sub]').hidden=true
 report.hidden=false
 return {moments,changes}
}
