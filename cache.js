import {sha256} from '@noble/hashes/sha2.js'
import {bytesToHex} from '@noble/hashes/utils.js'

export async function fingerprint(file,status){
 const hash=sha256.create()
 for(let n=0;n<file.size;n+=4194304){
   status.textContent='Проверка на кеша · '+Math.floor(n/file.size*100)+'%'
   hash.update(new Uint8Array(await file.slice(n,n+4194304).arrayBuffer()))
 }
 return bytesToHex(hash.digest())
}

function access(action){
 return new Promise((resolve,reject)=>{
   const open=indexedDB.open('astra-analyses',1)
   open.onupgradeneeded=()=>open.result.createObjectStore('reports')
   open.onerror=()=>reject(open.error)
   open.onsuccess=()=>{
     const db=open.result
     const tx=db.transaction('reports','readwrite')
     const req=action(tx.objectStore('reports'))
     tx.oncomplete=()=>{db.close();resolve(req.result)}
     tx.onabort=()=>{db.close();reject(tx.error)}
   }
 })
}
export const lookup=id=>access(store=>store.get(id))
export async function once(id,run){
 return navigator.locks.request('astra-'+id,async()=>{
   const saved=await lookup(id)
   if(saved)return {...saved,cached:true}
   const data=await run()
   data.savedAt=Date.now()
   try{await access(store=>store.put(data,id))}
   catch{data.unsaved=true}
   return data
 })
}
const clear=document.querySelector('#clearCache')
clear.onclick=async()=>{
 if(!confirm('Да изтрия всички кеширани видео анализи в този браузър? Ключът ще остане запазен.'))return
 try{
   await access(store=>store.clear())
   clear.textContent='Кешът е изчистен'
   if(!document.querySelector('#desk').hidden)location.reload()
 }catch{clear.textContent='Кешът е недостъпен'}
}
