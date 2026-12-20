import {t as tr} from './i18n.js'
function series(id,field,duration,watch,fmt){
 const graph=document.querySelector('#'+id+'Graph')
 const readout=document.querySelector('#'+id+'Now')
 const label=value=>value==null?'?':value+(field==='change'?'/100':'%')
 if(field==='score'){
   const ticks=Math.min(6,Math.max(1,Math.floor(duration)))
   for(let j=0;j<=ticks;j++){
     const tick=document.createElement('span')
     tick.style.left=j/ticks*100+'%'
     tick.textContent=fmt(duration*j/ticks)
     graph.append(tick)
   }
 }
 const cursor=document.createElement('i')
 graph.append(cursor)
 let items=[],bars=[],last=null
 function add(e,i){
   const bar=document.createElement('button')
   const value=e[field]
   bar.className=value==null?'unknown':'rated '+(value>=70?'high':value>=35?'mid':'low')
   bar.style.left=e.start/duration*100+'%'
   bar.style.width=(Math.min(duration,e.end)-e.start)/duration*100+'%'
   bar.style.setProperty('--value',Math.max(5,value)+'%')
   bar.textContent=value==null?'?':field==='change'?String(value):label(value)
   bar.title=fmt(e.start)+' · '+label(value)+' · '+(e.quote?e.quote+' — ':'')+e.text
   bar.setAttribute('aria-label',bar.title)
   bar.onclick=()=>watch(items[i])
   graph.insertBefore(bar,cursor)
   bars.push(bar)
 }
 return {
   // Новите сегменти се добавят към вече показаните.
   set(next){
     if(next.length<bars.length||items.some((e,i)=>e.start!==next[i].start||e[field]!==next[i][field])){
       for(const bar of bars)bar.remove()
       bars=[]
     }
     bars[last]?.classList.remove('now')
     last=null
     items=[...next]
     items.slice(bars.length).forEach((e,i,fresh)=>add(e,items.length-fresh.length+i))
   },
   update(t){
     cursor.style.left=Math.min(100,t/duration*100)+'%'
     const active=items.findIndex(e=>e.start<=t&&t<e.end)
     if(active===last)return
     bars[last]?.classList.remove('now')
     bars[active]?.classList.add('now')
     last=active
     readout.textContent=active<0?'—':items[active][field]==null?tr('Без оценка','Not rated'):label(items[active][field])
     readout.title=items[active]?.text??''
   }
 }
}

export function chart(duration,watch,fmt){
 document.querySelector('#claims').hidden=false
 const behavior=series('behavior','change',duration,watch,fmt)
 const claims=series('claim','score',duration,watch,fmt)
 return {
   set(moments,changes){behavior.set(changes);claims.set(moments.filter(e=>e.kind==='speech'))},
   update(t){behavior.update(t);claims.update(t)}
 }
}
