// 서울 시역에서 경위도를 미터 단위의 평면으로 변환
export const project=(lng,lat)=>[(lng-126.98)*88300,(37.55-lat)*111100]
export const invert=(x,y)=>({lng:126.98+x/88300,lat:37.55-y/111100})
export const centers={
 강서구:[126.823,37.561],양천구:[126.849,37.5185],구로구:[126.845,37.488],금천구:[126.9,37.462],
 영등포구:[126.9,37.518],동작구:[126.948,37.499],관악구:[126.948,37.464],
 서초구:[127.009,37.474],강남구:[127.061,37.493],송파구:[127.117,37.505],강동구:[127.152,37.55],
 마포구:[126.909,37.553],서대문구:[126.933,37.579],은평구:[126.917,37.617],
 종로구:[126.976,37.593],중구:[126.998,37.563],용산구:[126.98,37.532],
 성동구:[127.04,37.551],광진구:[127.088,37.544],중랑구:[127.096,37.601],
 동대문구:[127.055,37.583],성북구:[127.019,37.606],강북구:[127.001,37.636],도봉구:[127.033,37.665],노원구:[127.071,37.642]
}
export const gus=Object.keys(centers).sort()
export function guAt(regions,x,y){
 for(const [name,r] of Object.entries(regions)){
  let inside=false
  for(let i=0,j=r.length-1;i<r.length;j=i++){
   const [a,b]=r[i],[c,d]=r[j]
   if(((b>y)!==(d>y))&&(x<(c-a)*(y-b)/(d-b)+a))inside=!inside
  }
  if(inside)return name
 }
 return ''
}
const layers=['forest','park','water','stream','rail','subway','tunnel','motorway','trunk','primary','secondary','tertiary','link','local']
export function unpack(buffer){
 const numbers=new Int16Array(buffer),obj={}
 for(let i=0;i<numbers.length;){
  const kind=layers[numbers[i++]],len=numbers[i++]&65535
  let l=40000,t=40000,r=-40000,b=-40000
  const seg=numbers.subarray(i,i+len*2)
  for(let m=0;m<len;m++){const x=numbers[i++],y=numbers[i++];l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y)}
  ;(obj[kind]??=[]).push({seg,l,t,r,b})
 }
 return obj
}
const towns=[['고양시',126.832,37.653],['부천시',126.772,37.497],['광명시',126.859,37.454],['안양시',126.932,37.404],['과천시',126.993,37.426],['성남시',127.133,37.435],['하남시',127.214,37.535],['구리시',127.146,37.605],['남양주시',127.22,37.651],['의정부시',127.04,37.725],['김포시',126.729,37.61]]
const mountains=[['북한산',126.969,37.643],['불암산',127.124,37.668],['아차산',127.111,37.575],['관악산',126.96,37.431],['청계산',127.046,37.427],['검단산',127.244,37.52],['남한산',127.188,37.47],['계양산',126.714,37.554],['덕양산',126.824,37.598]]
export function paint(canvas,view,geo,{lines,borders,gu}){
 const {w,h,ax,ay,s,x,y}=view,dpr=Math.min(2,devicePixelRatio||1)
 if(!canvas||!w||!h)return
 if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
 const ctx=canvas.getContext('2d',{alpha:false})
 ctx.setTransform(dpr,0,0,dpr,0,0)
 ctx.fillStyle='#eef1f5';ctx.fillRect(0,0,w,h)
 const x0=ax-x*s,y0=ay-y*s,L=-x0/s,R=(w-x0)/s,T=-y0/s,B=(h-y0)/s
 const toScreen=([a,b])=>[x0+a*s,y0+b*s]
 const polygon=(ring)=>{ctx.moveTo(...toScreen(ring[0]));for(let i=1;i<ring.length;i++)ctx.lineTo(...toScreen(ring[i]));ctx.closePath()}
 const draw=(k,color,width=0,min=0)=>{
  if(!geo[k])return
  ctx.beginPath()
  for(const {seg,l,t,r,b} of geo[k]){
   if(l>R||r<L||t>B||b<T||(r-l+b-t)*s<min)continue
   ctx.moveTo(x0+seg[0]*s,y0+seg[1]*s)
   for(let i=2;i<seg.length;i+=2)ctx.lineTo(x0+seg[i]*s,y0+seg[i+1]*s)
   if(!width)ctx.closePath()
  }
  if(width){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}else{ctx.fillStyle=color;ctx.fill()}
 }
 ctx.lineCap='round';ctx.lineJoin='round'
 draw('forest','#cfe9d4',0,3);draw('park','#c2e8cc',0,2)
 if(s>.045)draw('local','#ffffff',Math.min(6,.56+s*6))
 draw('stream','#a8d5fb',Math.max(.9,s*9))
 draw('water','#96cefa',0,1)
 const roads=[['tunnel','#f8fafccc',.95],['tertiary','#fff',1.05],['secondary','#fff',1.45],['primary','#fff',1.85],['trunk','#fff',2.4],['motorway','#fffef9',2.6]]
 if(s>.05)draw('link','#fff',1+s*6)
 const wide=Math.min(8,Math.max(.87,.69+s*6.6))
 if(s>.04)for(const [name,,width] of roads.slice(2))draw(name,'#dce1e6',width*wide+1.5)
 for(const [name,c,width] of roads)draw(name,c,width*wide)
 if(lines){
  ctx.setLineDash([5,3]);draw('subway','#9792c0',s>.06?2:1.1);draw('rail','#8d9cb0',s>.06?1.6:.95);ctx.setLineDash([])
 }
 if(geo.regions){
  if(gu&&geo.regions[gu]){
   ctx.beginPath();polygon(geo.regions[gu]);ctx.fillStyle='#3268fa0d';ctx.fill();ctx.strokeStyle='#547ff4';ctx.lineWidth=2;ctx.stroke()
  }
  if(borders){
   ctx.beginPath()
   for(const ring of Object.values(geo.regions))polygon(ring)
   ctx.lineWidth=1.15;ctx.setLineDash([3.5,4.5]);ctx.strokeStyle='#8395a4a6';ctx.stroke();ctx.setLineDash([])
  }
 }
 const taken=[]
 function label(txt,X,Y,size,color,weight,halo='#ffffff',angle=0,force=false){
  if(X<0||Y<0||X>w||Y>h)return
  const half=txt.length*size*.48
  if(!force&&taken.some(([a,b,wid])=>Math.abs(a-X)<half+wid+7&&Math.abs(b-Y)<size*1.6))return
  taken.push([X,Y,half]);ctx.save();ctx.translate(X,Y);ctx.rotate(angle);ctx.font=weight+' '+size+'px Pretendard, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.lineWidth=3.8;ctx.strokeStyle=halo;ctx.strokeText(txt,0,0)
  ctx.fillStyle=color;ctx.fillText(txt,0,0);ctx.restore()
 }
 for(const [txt,a,b] of towns)label(txt,...toScreen(project(a,b)),s<.02?15:18,'#8492a6',700,'#f9fbfa')
 for(const [txt,a,b] of mountains)label('⛰ '+txt,...toScreen(project(a,b)),13,'#61966e',600,'#e5f5e5')
 for(const [a,b,angle] of [[126.869,37.551,.44],[126.946,37.524,-.39],[127.007,37.522,-.04],[127.077,37.527,.08],[127.183,37.582,0]]){
  if(s<.035&&a!==127.007&&a!==126.869)continue
  label('한 강',...toScreen(project(a,b)),s>.04?17:14,'#438aca',750,'#b3dcfc',angle)
 }
 if(s>.038)for(const [k,p] of Object.entries(centers))label(k,...toScreen(project(...p)),18,'#53637a',750)
 if(geo.labels&&s>.047){
  for(const [a,b,name,k] of geo.labels){
   const X=x0+a*s,Y=y0+b*s
   if(X<-20||X>w+20||Y<-20||Y>h+20||!name)continue
   if(k==='station'&&(s>.085||lines)){
    ctx.beginPath();ctx.arc(X,Y,4,0,7);ctx.fillStyle='#7787b6';ctx.fill();ctx.lineWidth=1.5;ctx.strokeStyle='#fff';ctx.stroke()
    label(name.replace(/역$/,'')+'역',X,Y+14,13,'#596a99',640)
   }
   if(k==='town')label(name,X,Y,15,'#768398',650)
   if(k==='peak'&&s>.16)label(name,X,Y,13,'#61966e',590,'#f5faf3')
  }
 }
}
