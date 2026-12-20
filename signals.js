import FFT from 'fft.js'

// Browser adaptation of astra-lie-detector's YIN estimator. See THIRD_PARTY_NOTICES.txt.
const rate=16000, size=1024, fft=new FFT(size)
const windowWeights=Float32Array.from({length:size},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(size-1)))
function yin(frame) {
  const values=new Float64Array(230)
  let sum=0
  for(let offset=1;offset<values.length;offset++){
    let diff=0
    for(let i=0;i<512;i++)diff+=(frame[i]-frame[i+offset])**2
    sum+=diff
    values[offset]=diff*offset/Math.max(sum,1e-9)
  }
  for(let i=40;i<229;i++){
    if(values[i]>=.2)continue
    while(i<228&&values[i+1]<values[i])i++
    return Math.round(rate/i)
  }
  return 0
}

export function measure(pcm,canvas){
  const count=Math.min(15000,Math.ceil(pcm.length/320))
  const stride=pcm.length/count
  const level=[],hz=[],energy=new Float32Array(size),spectrum=fft.createComplexArray()
  const ctx=canvas.getContext('2d')
  canvas.width=count
  canvas.height=128
  const image=ctx.createImageData(count,128)
  const frame=new Float32Array(size)
  function read(i){
    const from=Math.floor(i*stride)
    frame.fill(0)
    frame.set(pcm.subarray(from,from+size))
  }
  for(let i=0;i<count;i++){
    read(i)
    let sum=0
    for(const x of frame)sum+=x*x
    level.push(Math.sqrt(sum/size))
  }
  const sorted=[...level].sort((a,b)=>a-b)
  const gate=Math.max(.001,sorted[Math.floor(count*.9)]*.25)
  for(let i=0;i<count;i++){
    read(i)
    hz.push(level[i]>gate?yin(frame):0)
    for(let j=0;j<size;j++)energy[j]=frame[j]*windowWeights[j]
    fft.realTransform(spectrum,energy)
    for(let k=0;k<128;k++){
      const db=20*Math.log10(Math.hypot(spectrum[2*k],spectrum[2*k+1])/256+1e-8)
      const v=Math.max(0,Math.min(1,(db+80)/72))
      const idx=((127-k)*count+i)*4
      image.data.set([9+42*v,20+135*v,36+213*v,255],idx)
    }
  }
  ctx.putImageData(image,0,0)
  ctx.fillStyle='#ffcb74'
  for(let i=0;i<count;i++)if(hz[i])ctx.fillRect(i,127-hz[i]*128/2000,1.5,4)
  const voiced=hz.filter(Boolean).sort((a,b)=>a-b)
  const median=voiced.length>=8?voiced[Math.floor(voiced.length/2)]:0
  return {median,hz,level,interval:stride/rate,gate}
}

export async function inspectAudio(buffer,canvas){
  const ctx=new OfflineAudioContext(1,Math.ceil(buffer.duration*rate),rate)
  const src=ctx.createBufferSource()
  src.buffer=buffer
  src.connect(ctx.destination)
  src.start()
  return measure((await ctx.startRendering()).getChannelData(0),canvas)
}

export function repetitions(cues){
  const entries=new Map()
  for(const cue of cues){
    const words=cue.text.toLowerCase().match(/[\p{L}\p{N}]+/gu)??[]
    for(let i=0;i+1<words.length;i++){
      const phrase=words.slice(i,i+2).join(' ')
      if(!entries.has(phrase))entries.set(phrase,[])
      entries.get(phrase).push(cue)
    }
  }
  return [...entries].filter(([,items])=>items.length>1)
    .sort((a,b)=>b[1].length-a[1].length).slice(0,3)
}

// Отвореност на очите спрямо обичайната за същия човек. По-дългите спускания са поглед надолу, не мигане.
export function blinkDetector(onBlink){
  let recent=[],open=false,from=null
  return (time,ratio)=>{
    if(ratio==null){open=false;from=null;return}
    recent.push(ratio)
    if(recent.length>250)recent.shift()
    if(recent.length<15)return
    const usual=[...recent].sort((a,b)=>a-b)[Math.floor(recent.length*.75)]
    if(ratio>usual*.68){
      if(from!==null&&time-from<=.5)onBlink(from,time)
      open=true;from=null
    }else if(open&&ratio<usual*.55){from=time;open=false}
  }
}
