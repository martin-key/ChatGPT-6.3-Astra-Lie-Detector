function configure(server){
 server.middlewares.use('/api/astra',async(req,res)=>{
 const key=process.env.ASTRA_API_KEY
 res.setHeader('Content-Type','application/json')
 if(req.method==='GET')return res.end(JSON.stringify(!!key))
 try{
 if(!key||req.headers['x-replay']!=='1')throw Error()
 let bytes=0,parts=[]
 for await(const part of req){if((bytes+=part.length)>14000000)throw Error();parts.push(part)}
 const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',{method:'POST',headers:{'x-goog-api-key':key,'Content-Type':'application/json'},body:JSON.stringify({contents:[{parts:[{inlineData:{mimeType:req.headers['content-type'],data:Buffer.concat(parts).toString('base64')}},{text:'Return JSON {events:[{start,end,text}], subtitles:[{start,end,text}]}. All times numeric seconds. Bulgarian. Transcribe speech in short cues. Give up to five short factual observations about visible movements or audible pauses only. No mental states or truthfulness.'}]}],generationConfig:{responseMimeType:'application/json'}})})
 res.end(JSON.stringify(JSON.parse((await r.json()).candidates[0].content.parts[0].text)))
 }catch{res.statusCode=502;res.end('{}')}
 })
}
export default {plugins:[{name:'astra',configureServer:configure,configurePreviewServer:configure}]}
