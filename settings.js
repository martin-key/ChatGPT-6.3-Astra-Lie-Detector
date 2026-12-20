import {t} from './i18n.js'
const dialog=document.querySelector('#settings')
const field=dialog.querySelector('input')
const forget=dialog.querySelector('#forget')
const storageKey='replay.openai.apiKey'
const warning=dialog.querySelector('#storageWarning')
let secret=''
function restore(){
  try{update(localStorage.getItem(storageKey)||'')}
  catch{warning.hidden=false}
}
function save(value){
  try{
    if(value)localStorage.setItem(storageKey,value)
    else localStorage.removeItem(storageKey)
    warning.hidden=true
  }catch{
    warning.hidden=false
    warning.textContent=value?t('Съхранението е блокирано. Ключът е зареден само за този раздел.','Storage is blocked. The key is loaded for this tab only.'):t('Изтриването не е потвърдено. Изчисти данните за сайта от настройките на браузъра.','Deletion was not confirmed. Clear the site data in the browser settings.')
  }
  update(value)
  if(warning.hidden)dialog.close()
  else forget.hidden=!value
}

export const currentKey=()=>secret
export function configureKey(){
  field.value=''
  field.placeholder=secret?t('Въведи нов ключ','Enter a new key'):'sk-…'
  forget.hidden=!secret
  dialog.showModal()
  field.focus()
}

function update(value){
  secret=value
  document.querySelector('#keyState').textContent=value?t('Ключът е зареден','Key loaded'):t('API ключ','API key')
  document.querySelector('#openSettings').classList.toggle('ready',Boolean(value))
  field.value=''
}
dialog.querySelector('form').onsubmit=e=>{
  e.preventDefault()
  const value=field.value.trim()
  if(!/^sk-[A-Za-z0-9_-]{12,}$/.test(value)){
    field.setCustomValidity(t('Провери формата на ключа.','Check the key format.'))
    field.reportValidity()
    return
  }
  save(value)
}
field.oninput=()=>field.setCustomValidity('')
dialog.onclose=()=>{field.value='';field.setCustomValidity('')}
forget.onclick=()=>save('')
dialog.querySelector('#dismiss').onclick=()=>dialog.close()
document.querySelector('#openSettings').onclick=configureKey
restore()
window.addEventListener('pageshow',e=>{if(e.persisted)restore()})
window.addEventListener('storage',e=>{
  if(e.key===storageKey||e.key===null)restore()
})
