// Език на интерфейса и на отговорите на Astra. По подразбиране следва браузъра.
const storageKey='lie.lang'
function saved(){
 try{return globalThis.localStorage?.getItem(storageKey)}catch{return null}
}
export const lang=['bg','en'].includes(saved())?saved():
 (globalThis.navigator?.language??'bg').toLowerCase().startsWith('bg')?'bg':'en'
export const locale=lang==='en'?'en-US':'bg-BG'
export const t=(bg,en)=>lang==='en'?en:bg
export const termsUrl=lang==='en'?'/terms-en.html':'/terms.html'

// Грешка, чийто текст може да се покаже направо на потребителя.
export function fail(bg,en){
 const error=Error(t(bg,en))
 error.shown=true
 return error
}

export function setLang(next){
 try{localStorage.setItem(storageKey,next)}catch{}
 location.reload()
}

// Статичните текстове в HTML имат английски вариант в data-en.
export function localize(root=document){
 document.documentElement.lang=lang
 if(lang!=='en')return
 for(const el of root.querySelectorAll('[data-en]')){
   const text=[...el.childNodes].filter(n=>n.nodeType===3&&n.textContent.trim())
   if(el.children.length&&text.length===1)text[0].textContent=el.dataset.en
   else el.textContent=el.dataset.en
 }
 for(const name of ['title','aria-label'])
   for(const el of root.querySelectorAll('[data-en-'+name+']'))el.setAttribute(name,el.getAttribute('data-en-'+name))
 for(const a of root.querySelectorAll('a[href="/terms.html"]'))a.href=termsUrl
 if(document.body.dataset.enTitle)document.title=document.body.dataset.enTitle
}
