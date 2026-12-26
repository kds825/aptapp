'use client'
import {useRef,useState,useLayoutEffect,useEffect,useMemo,useImperativeHandle} from 'react'
import {Maximize,Plus,Minus,LocateFixed,Layers,Check,Star,Building2,Flag,MapPin} from 'lucide-react'
import {readAsset} from './assets.js'
import {paint,unpack,centers,gus,project,invert,guAt} from './geo'

const minZoom=.0105,maxZoom=1.85
function bound(x,min,max){return Math.min(max,Math.max(min,x))}
const position=({x,y,s,ax,ay},a,b)=>[ax+(a-x)*s,ay+(b-y)*s]
function home({w,h,ax,ay,small}){
 if(small){
  // 첫 화면의 검색창과 하단 목록, 오른쪽 지도 버튼을 피해 서울을 맞춥니다.
  const s=bound(Math.min((w-65)/28000,(h-255)/22600),Math.max(minZoom,h/59500),.023)
  return {x:660+27/s,y:-1500+10/s,s}
 }
 return {x:350,y:-1080,s:Math.max(.015,Math.min((w-ax)*2/35300,(h-95)/28400,.035))}
}
function arrange(data,v){
 const {s,small,w,h}=v
 if(!w)return []
 let groups=[]
 if(s<.037&&data.length>70&&new Set(data.map(a=>a.gu)).size>4){
  const byGu={}
  for(const a of data)(byGu[a.gu]??=[]).push(a)
  for(const name of gus){
   if(!byGu[name])continue
   let [l,t]=position(v,...project(...centers[name]))
   groups.push({l,t,original:[l,t],key:name,gu:name,data:byGu[name]})
  }
  // 구별 원과 지명이 겹치지 않도록 좁은 화면에서 글자 폭만큼 이동합니다.
  const start=home(v)
  // 경계도 지도와 함께 움직여 드래그하거나 확대할 때 핀이 화면에 붙지 않게 합니다.
  const dxMap=(start.x-v.x)*s,dyMap=(start.y-v.y)*s
  const pad=Math.max(0,s-start.s)*16000
  for(let run=0;run<(small?48:24);run++)for(const a of groups){
   for(const b of groups){
    if(a===b)continue
    const dx=a.l-b.l,dy=a.t-b.t
    const gw=small?45:57,gh=small?56:68
    if(Math.abs(dx)<gw&&Math.abs(dy)<gh){
     if((gw-Math.abs(dx))*(small?1.35:1)<gh-Math.abs(dy)){const d=(gw-Math.abs(dx))*.42*Math.sign(dx||1);a.l+=d;b.l-=d}
     else{const d=(gh-Math.abs(dy))*.42*Math.sign(dy||1);a.t+=d;b.t-=d}
    }
   }
   if(small){
    a.l=bound(a.l,dxMap+24-pad,dxMap+w-78+pad)
    a.t=bound(a.t,dyMap+130-pad,dyMap+Math.max(344,h-(h<=492?103:153))+pad)
   }
  }
 }else{
  const gap=s>.55?42:s>.22?50:small?52:65
  for(const a of data){
   const [l,t]=position(v,a.x,a.y)
   if(l<-gap||l>w+gap||t<-gap||t>h+gap)continue
   let group
   for(const g of groups)if((g.l-l)**2+(g.t-t)**2<gap*gap){group=g;break}
   if(group)group.data.push(a)
   else groups.push({l,t,key:a.id,data:[a]})
  }
 }
 return groups.filter(g=>g.l>-50&&g.t>-50&&g.l<w+50&&g.t<h+50)
}
export default function Atlas({ctrl,data,log,gu,chooseGu,select,selected,overlap,notifier,adding,onPick,onStations}){
 const map=useRef(),canvas=useRef(),geo=useRef({}),points=useRef(new Map()),frame=useRef(),motion=useRef(),view=useRef({w:0,h:0,x:0,y:0,s:0,ax:0,ay:0})
 const [v,sv]=useState(view.current),[layers,setLayers]=useState(false),[lines,setLines]=useState(false),[borders,setBorders]=useState(true),[user,setUser]=useState(null)
 const [loaded,setLoaded]=useState(0),[bad,setBad]=useState(false)
 const [locating,locate]=useState(false)
 function set(next){
  const pre=view.current
  view.current={...pre,...next,x:bound(next.x??pre.x,-20100,17600),y:bound(next.y??pre.y,-17400,14500),s:bound(next.s??pre.s,minZoom,maxZoom)}
  if(!frame.current)frame.current=requestAnimationFrame(()=>{frame.current=0;sv(view.current)})
 }
 function move(to){
  cancelAnimationFrame(motion.current)
  const from=view.current,start=performance.now()
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){set(to);return}
  function tick(time){
   const p=bound((time-start)/320,0,1),k=1-(1-p)**3
   set({x:from.x+(to.x-from.x)*k,y:from.y+(to.y-from.y)*k,s:from.s*Math.pow(to.s/from.s,k)})
   if(p<1)motion.current=requestAnimationFrame(tick)
  }
  motion.current=requestAnimationFrame(tick)
 }
 function zoom(ratio,pt,animated=true){
  const {s,x,y,ax,ay}=view.current
  const [X,Y]=pt||[ax,ay],newS=bound(s*ratio,minZoom,maxZoom)
  const to={s:newS,x:x+(X-ax)*(1/s-1/newS),y:y+(Y-ay)*(1/s-1/newS)}
  if(animated)move(to);else{cancelAnimationFrame(motion.current);set(to)}
 }
 function fit(pts,max=.42){
  if(!pts.length){move(home(view.current));return}
  const {ax,w,h,small}=view.current
  const x=pts.map(a=>a.x),y=pts.map(a=>a.y),l=Math.min(...x),r=Math.max(...x),t=Math.min(...y),b=Math.max(...y)
  move({x:(l+r)/2,y:(t+b)/2,s:Math.min(max,Math.max(.018,Math.min((2*(w-ax)-115)/Math.max(1,r-l),(h-(small?245:160))/Math.max(1,b-t))))})
 }
 useImperativeHandle(ctrl,()=>({
  home:()=>move(home(view.current)),
  fit,recenter:(a)=>{const v=view.current;if(v.small)move({x:a.x,y:a.y,s:v.s})},focus:(a)=>{
   const v=view.current,s=Math.max(.33,v.s),topPin=Math.min(v.h*.22,150)*.69
   move({x:a.x,y:v.small?a.y+(v.ay-topPin)/s:a.y,s})
  },
  district:(g)=>{const p=geo.current.regions?.[g];if(p)fit(p.map(([x,y])=>({x,y})),.16);else{const [x,y]=project(...centers[g]);move({x,y,s:.078})}},
  getCenter:()=>{const {x,y}=view.current;return {...invert(x,y),gu:guAt(geo.current.regions||{},x,y)}}
 }))
 useEffect(()=>{
  let stopped=false
  const read=(url)=>readAsset(url).then(data=>url.endsWith('.bin')?unpack(data):data)
  Promise.all([read('base.bin'),read('districts.json')]).then(([shapes,regions])=>{
   if(stopped)return
   Object.assign(geo.current,shapes,{regions});setLoaded(1)
   return Promise.all([read('local.bin'),read('labels.json'),document.fonts.ready]).then(([small,labels])=>{
    if(!stopped){Object.assign(geo.current,small,{labels});onStations(labels.filter(p=>p[3]==='station'));setLoaded(2)}
   })
  }).catch(()=>{if(!stopped)setBad(true)})
  return ()=>{stopped=true}
 },[])
 useLayoutEffect(()=>{
  const el=map.current
  function resize(){
   const w=el.clientWidth,h=el.clientHeight,small=window.innerWidth<=760
   const left=small?0:document.querySelector('.side')?.getBoundingClientRect().right||390
   const dims={w,h,ax:(w+left)/2,ay:h/2+(small?2:21),small}
   const old=view.current
   const fresh=old.s>.035?{}:home(dims)
   set({...dims,...fresh})
  }
  const ro=new ResizeObserver(resize);ro.observe(el);resize()
  function wheel(e){
   e.preventDefault();const rect=el.getBoundingClientRect()
   zoom(Math.exp(-bound(e.deltaY*(e.deltaMode?20:1),-180,180)*(e.ctrlKey?.012:.003)),[e.clientX-rect.left,e.clientY-rect.top],false)
  }
  el.addEventListener('wheel',wheel,{passive:false})
  return ()=>{el.removeEventListener('wheel',wheel);ro.disconnect();cancelAnimationFrame(frame.current);frame.current=0;cancelAnimationFrame(motion.current)}
 },[])
 useLayoutEffect(()=>{paint(canvas.current,v,geo.current,{lines,borders,gu})},[v,loaded,lines,borders,gu])
 const groups=useMemo(()=>arrange(data,v),[data,v])
 function cluster(g){
  if(g.gu){chooseGu(g.gu);return}
  if(g.data.length===1){select(g.data[0]);return}
  const a=g.data[0]
  if(view.current.s>1.66||g.data.every(b=>Math.hypot(b.x-a.x,b.y-a.y)<20)){overlap(g.data);return}
  fit(g.data,Math.min(maxZoom,view.current.s*3.25))
 }
 const gesture=useRef(null)
 const pixel=e=>{const rect=map.current.getBoundingClientRect();return [e.clientX-rect.left,e.clientY-rect.top]}
 function down(e){
  if(e.button!==0)return
  cancelAnimationFrame(motion.current)
  setLayers(false)
  const [x,y]=pixel(e)
  points.current.set(e.pointerId,[x,y])
  if(points.current.size===1)gesture.current={x,y,button:e.target.closest('button'),moved:false}
  else gesture.current.moved=true
  map.current.setPointerCapture(e.pointerId)
 }
 function drag(e){
  if(!points.current.has(e.pointerId))return
  const [px,py]=points.current.get(e.pointerId),[X,Y]=pixel(e)
  const g=gesture.current
  if(Math.hypot(g.x-X,g.y-Y)<5&&!g.moved)return
  g.moved=true
  points.current.set(e.pointerId,[X,Y])
  let {x,y,s}=view.current
  if(points.current.size===2){
   const [a,b]=Array.from(points.current.entries()).find(([id])=>id!==e.pointerId)[1]
   const ratio=Math.hypot(a-X,b-Y)/Math.max(1,Math.hypot(a-px,b-py))
   zoom(ratio,[(a+px)/2,(b+py)/2],false)
   const next=view.current
   set({x:next.x-(X-px)/next.s/2,y:next.y-(Y-py)/next.s/2})
  }else set({x:x-(X-px)/s,y:y-(Y-py)/s})
 }
 function up(e){
  if(!points.current.delete(e.pointerId))return
  const g=gesture.current
  if(g.moved||e.type==='pointercancel')return
  if(adding){
   const {ax,ay,x,y,s}=view.current
   const X=x+(g.x-ax)/s,Y=y+(g.y-ay)/s
   const area=guAt(geo.current.regions||{},X,Y)
   if(!area)notifier('서울시 경계 안에서 위치를 선택해 주세요.')
   else onPick({...invert(X,Y),gu:area})
  }else g.button?.click()
 }
 function where(){
  if(!navigator.geolocation||locating){if(!locating)notifier('위치 기능을 사용할 수 없어요.');return}
  locate(true)
  navigator.geolocation.getCurrentPosition(p=>{
   locate(false);const [x,y]=project(p.coords.longitude,p.coords.latitude)
   if(!guAt(geo.current.regions||{},x,y)){notifier('현재 위치가 서울 밖에 있어요.');return}
   setUser({x,y});move({x,y,s:.24})
  },()=>{locate(false);notifier('위치를 확인할 수 없어요. 위치 접근 권한을 확인해 주세요.')},{timeout:9000})
 }
 const show=selected&&position(v,selected.x,selected.y)
 const meters=[10,20,50,100,200,500,1000,2000,5000,10000].find(n=>n*v.s>=45)??1000
 return <>
  <div className={'map'+(adding?' picking':'')} ref={map} onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={up}
    onDoubleClick={e=>{if(!adding&&!e.target.closest('button'))zoom(2,pixel(e))}} tabIndex={0} role="region" aria-label="서울 아파트 지도"
    onKeyDown={e=>{if(e.target!==map.current)return;const d={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key]
     if(d){e.preventDefault();set({x:v.x+100*d[0]/v.s,y:v.y+100*d[1]/v.s})}
     if(e.key==='+'||e.key==='-')zoom(e.key==='+'?1.7:1/1.7)}}>
    <canvas ref={canvas}/>{!loaded&&!bad&&<div className="loadingMap"><span/>서울 지도를 펼치고 있어요</div>}
    {user&&<i className="user-dot" style={{left:position(v,user.x,user.y)[0],top:position(v,user.x,user.y)[1]}}/>}
    {loaded>0&&!adding&&groups.map(g=>{
     const a=g.data[0],n=g.data.length,solo=n===1&&!g.gu
     const r=log[a.id],cleared=g.data.filter(p=>log[p.id]?.mask===7).length
     const state=cleared===n?'done':solo&&(r?.mask||r?.visit||r?.note)?'doing':solo&&r?.star?'fav':''
     const Icon=state==='done'?Check:state==='doing'?Flag:state==='fav'?Star:Building2
     if(solo&&selected?.id===a.id)return null
     return <button key={g.key} type="button" className={'pin '+(g.gu?'district ':solo?'single ':'bubble ')+state}
       style={{left:g.l,top:g.t}} onClick={()=>cluster(g)}
       aria-label={g.gu?g.gu+' '+n+'개 단지':solo?a.name:'아파트 '+n+'개 확대'}>
      <span className="orb">{solo?<Icon size={17} strokeWidth={2.4}/>:n}
      {!solo&&cleared>0&&<b className="cleared"><Check size={11} strokeWidth={4}/>{cleared}</b>}</span>
      {g.gu?<em>{g.gu}</em>:solo&&<em className={v.s>.5&&groups.length<32?'visible':''}>{a.name}</em>}
     </button>
    })}
    {show&&!adding&&<div className="focusPin" style={{left:show[0],top:show[1]}}><b>{selected.name}</b><MapPin size={39} fill={log[selected.id]?.mask===7?'#11b47d':'#3068fa'} color="white" strokeWidth={1.8}/></div>}
  </div>
  {bad&&<button className="mapError" onClick={()=>window.location.reload()}>지도 데이터 다시 불러오기</button>}
  <div className="mapTools">
   <button aria-label="지도 설정" className={layers?'selected':''} onClick={()=>setLayers(!layers)}><Layers size={21}/></button>
   {layers&&<div className="layerBox"><b>지도 설정</b><button aria-pressed={borders} onClick={()=>setBorders(!borders)}>자치구 경계 <i/></button><button aria-pressed={lines} onClick={()=>setLines(!lines)}>철도·지하철 <i/></button></div>}
   <button aria-label="서울 전체 보기" title="서울 전체 보기" onClick={()=>{if(gu)chooseGu('');else move(home(v))}}><Maximize size={20}/></button>
   <button aria-label="내 위치" disabled={locating} title="내 위치" onClick={where}><LocateFixed size={22}/></button>
   <div className="zoom"><button aria-label="지도 확대" onClick={()=>zoom(1.7)}><Plus size={23}/></button><button aria-label="지도 축소" onClick={()=>zoom(1/1.7)}><Minus size={23}/></button></div>
  </div>
  <div className="credits"><span className="scale" style={{width:meters*v.s}}>{meters<1000?meters+' m':meters/1000+' km'}</span><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a></div>
 </>
}
