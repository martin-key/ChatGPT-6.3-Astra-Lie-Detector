import {t,locale} from './i18n.js'
// Standard service tier, 30 min cache, USD per million tokens.
export function price(response){
 const u=response.usage
 if(!u||!Number.isFinite(u.input_tokens)||!Number.isFinite(u.output_tokens))return null
 const input=u.input_tokens,output=u.output_tokens
 const cached=u.input_tokens_details?.cached_tokens??0
 const writes=u.input_tokens_details?.cache_write_tokens??0
 const reasoning=u.output_tokens_details?.reasoning_tokens??0
 const searches=response.output.filter(o=>o.type==='web_search_call').length
 const [normal,read,write,out]=input>272000?[16,.8,20,60]:[8,.4,10,40]
 const usd=((input-cached-writes)*normal+cached*read+writes*write+output*out)/1e6+searches*.01
 return {input,output,cached,writes,reasoning,searches,total:u.total_tokens??input+output,usd}
}
export const ledger=[]
export function record(response,action){
 const usage=price(response)
 ledger.push({action,usage})
 if(typeof document==='undefined')return
 const panel=document.querySelector('#cost')
 panel.hidden=false
 const rows=ledger.filter(r=>r.usage)
 const total=rows.reduce((s,r)=>s+r.usage.total,0)
 const usd=rows.reduce((s,r)=>s+r.usage.usd,0)
 panel.querySelector('summary').textContent=(rows.length?total.toLocaleString(locale)+t(' токена · ≈ $',' tokens · ≈ $')+usd.toFixed(4):t('Няма данни','No data'))+(rows.length<ledger.length?t(' · частично',' · partial'):'')
 const list=panel.querySelector('section')
 list.replaceChildren()
 for(const {action,usage:u} of ledger){
   const item=document.createElement('p')
   item.textContent=action+' · '+(u?'≈ $'+u.usd.toFixed(5)+t('\nВход ','\nInput ')+u.input+t(' · кеш прочит ',' · cache read ')+u.cached+t(' · запис ',' · write ')+u.writes+t('\nИзход ','\nOutput ')+u.output+t(' · от тях за разсъждение ',' · reasoning ')+u.reasoning+t(' · търсения ',' · searches ')+u.searches:t('Липсва разбивка от API','No breakdown from the API'))
   list.append(item)
 }
 const note=document.createElement('small')
 note.textContent=t('USD · Standard · кеш 30 мин. Оценка по получените отговори за тази страница. Фактурата може да се различава.','USD · Standard · 30 min cache. Estimated from the responses received on this page. Your invoice may differ.')
 list.append(note)
}
