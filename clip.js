import {fail} from './i18n.js'
import {Conversion,Output,BufferTarget,Mp4OutputFormat,Input, BlobSource, ALL_FORMATS, AudioBufferSink, CanvasSink} from 'mediabunny'

export async function clipDuration(file) {
  const input = new Input({source:new BlobSource(file),formats:ALL_FORMATS})
  try { return await input.computeDuration() } finally { input.dispose() }
}

// Кадри през равни интервали директно от файла, независимо от възпроизвеждането.
export async function* frames(file,duration,step,width,height) {
  const input = new Input({source:new BlobSource(file),formats:ALL_FORMATS})
  try {
    const track = await input.getPrimaryVideoTrack()
    if (!track || !await track.canDecode()) return
    const times = function*() { for(let i=0;i*step<duration;i++) yield i*step }
    let i = 0
    for await (const frame of new CanvasSink(track,{width,height,fit:'fill',poolSize:3}).canvasesAtTimestamps(times())) {
      yield {time:i++*step,canvas:frame?.canvas}
    }
  } finally { input.dispose() }
}

export async function clipAudio(file, duration) {
  const input = new Input({source:new BlobSource(file),formats:ALL_FORMATS})
  try {
    const track = await input.getPrimaryAudioTrack()
    if (!track || !await track.canDecode()) return
    let mono
    for await (const {buffer,timestamp} of new AudioBufferSink(track).buffers(0,duration)) {
      const rate = buffer.sampleRate
      mono ??= new AudioBuffer({numberOfChannels:1,sampleRate:rate,length:Math.floor(duration*rate)})
      const offset = Math.round(timestamp*rate)
      const out = mono.getChannelData(0)
      for (let channel=0;channel<buffer.numberOfChannels;channel++) {
        const data = buffer.getChannelData(channel)
        for(let i=Math.max(0,-offset);i<Math.min(data.length,out.length-offset);i++) {
          out[offset+i] += data[i]/buffer.numberOfChannels
        }
      }
    }
    return mono
  } finally { input.dispose() }
}

// OpenAI Files приема до 512 MB. При зададения битрейт това са около 50 минути.
const maxSeconds=3000

export async function makeClip(file,video,duration,progress) {
  if(duration>maxSeconds)throw fail('Записът е над 50 минути и надхвърля лимита на OpenAI за файл. Раздели го на части.','The recording is over 50 minutes and exceeds the OpenAI file limit. Split it into parts.')
  const input=new Input({source:new BlobSource(file),formats:ALL_FORMATS})
  try {
    const target=new BufferTarget()
    const output=new Output({format:new Mp4OutputFormat(),target})
    const scale=Math.min(1,768/Math.max(video.videoWidth,video.videoHeight))
    const even=n=>Math.max(2,Math.round(n*scale/2)*2)
    const conversion=await Conversion.init({
      input,output,tracks:'primary',tags:{},copy:false,
      video:{codec:'avc',width:even(video.videoWidth),height:even(video.videoHeight),fit:'contain',frameRate:15,bitrate:1200000},
      audio:{codec:'aac',sampleRate:48000,numberOfChannels:1,bitrate:96000}
    })
    if(!conversion.isValid || conversion.discardedTracks.length)throw fail('Браузърът не може да кодира този запис. Опитай в Google Chrome.','The browser cannot encode this recording. Try Google Chrome.')
    conversion.onProgress=progress
    await conversion.execute()
    return new Blob([target.buffer],{type:'video/mp4'})
  } finally { input.dispose() }
}
