const canvas=document.querySelector('#hero canvas')
const g=canvas.getContext('2d')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const tau=Math.PI*2
async function render(){
 const lines=(await (await fetch('/face.obj')).text()).split('\n')
 const points=lines.filter(x=>x.startsWith('v ')).map(x=>x.split(/\s+/).slice(1).map(Number))
 const faces=lines.filter(x=>x.startsWith('f ')).map(x=>x.trim().split(/\s+/).slice(1).map(y=>parseInt(y)-1))
 g.scale(2,2)
 g.translate(260,254)
 function ring(r,angle,squash,color,dash){
   g.save()
   g.rotate(angle)
   g.strokeStyle=color
   g.setLineDash(dash)
   g.beginPath()
   g.ellipse(0,0,r,r*squash,0,0,tau)
   g.stroke()
   g.restore()
 }
 let previous=-100
 function frame(ms){
   if(document.querySelector('#upload').hidden)return
   if(!reduced.matches)requestAnimationFrame(frame)
   if(ms-previous<32)return
   previous=ms
   const t=reduced.matches?1:ms/1000
   g.clearRect(-260,-254,520,520)
   g.lineWidth=1
   ring(236,t*.04,1,'#3596ff77',[1,6])
   ring(227,-t*.12,1,'#367bc466',[110,16,8,16])
   ring(227,t*.22,1,'#77f1ff',[14,342.5])
   ring(214,t*.18,.95,'#3973a644',[])
   for(let j=0;j<90;j++){
     let a=j*2.4+t*.075,r=186+66*Math.sin(j*52.4)
     g.fillStyle=j%4?'#4a8eed80':'#afffff'
     g.fillRect(r*Math.cos(a),r*Math.sin(a),1.6,1.6)
   }
   const yaw=.65*Math.sin(t*.62+.4),pitch=.1*Math.cos(t*.8)
   const xy=points.map(([x,y,z])=>{
     z-=3
     const h=x*Math.cos(yaw)+z*Math.sin(yaw),depth=z*Math.cos(yaw)-x*Math.sin(yaw)
     const scale=19.8*48/(48-depth)
     return [h*scale,(-y*Math.cos(pitch)+depth*Math.sin(pitch))*scale+Math.sin(t)*5,depth]
   })
   const scan=184*Math.sin(t*.92)
   g.lineWidth=.62
   for(const [a,b,c] of faces){
     const u=xy[a],v=xy[b],w=xy[c]
     const depth=(u[2]+v[2]+w[2])/3
     const light=Math.max(0,1-Math.abs(u[1]-scan)/42)
     g.strokeStyle='rgba(65,185,255,'+Math.max(.06,.32+.06*depth+light*.45)+')'
     g.fillStyle='rgba(25,133,255,'+(.03+Math.max(0,depth)*.024+light*.26)+')'
     g.beginPath();g.moveTo(u[0],u[1]);g.lineTo(v[0],v[1]);g.lineTo(w[0],w[1]);g.closePath();g.fill();g.stroke()
   }
   for(const [x,y,z] of xy){
     g.fillStyle=Math.abs(y-scan)<15?'white':z>0?'#99ecff':'#3490da'
     g.beginPath();g.arc(x,y,z>0?1.45:.85,0,tau);g.fill()
   }
   const width=Math.sqrt(217**2-scan**2)
   const beam=g.createLinearGradient(-width,0,width,0)
   ;['#30cdff00','#4be9ff','#cdffff','#4be9ff','#30cdff00'].forEach((c,i)=>beam.addColorStop(i/4,c))
   g.fillStyle=beam;g.shadowBlur=14;g.shadowColor='#12fbff';g.fillRect(-width,scan,width*2,1.3);g.shadowBlur=0
   g.fillStyle='#5bd6fc'
   for(let i=0;i<36;i++){
     const y=2+Math.abs(Math.sin(i*.47+t*2)*Math.cos(i*.22-t))*17
     g.fillRect(-72+i*4,195-y/2,2,y)
   }
 }
 frame(0)
}
render().catch(()=>{canvas.hidden=true})
