import {useState,useEffect,useRef} from 'react'
import {project} from './geo'
const key='aptquest:pages:v1:'+location.pathname.replace(/index[.]html$/,'').replace(/[/]$/,'')
export const base={mask:0,note:'',star:false,visit:'',at:0}
export const active=r=>!!(r?.mask||r?.star||r?.visit||r?.note?.trim()||r?.custom)
export const started=r=>!!(r?.mask||r?.note?.trim()||r?.visit)&&r?.mask!==7
export const count=r=>Number(!!(r?.mask&1))+Number(!!(r?.mask&2))+Number(!!(r?.mask&4))
export const points=r=>(r?.mask&1?10:0)+(r?.mask&2?15:0)+(r?.mask&4?25:0)+(r?.visit?20:0)
export const dateToday=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
export const title=lv=>lv>=100?'서울 마스터':lv>=50?'서울 전문가':lv>=25?'입지 분석가':lv>=10?'임장 전문가':lv>=5?'동네 연구가':lv>=2?'동네 탐험가':'새내기 탐험가'
export const kr=n=>n.toLocaleString('ko-KR')
export const norm=t=>(t||'').toLowerCase().replace(/아파트|apt\.?|[\s.\-·()_]/gi,'').replace(/아이파크/g,'ipark').replace(/래미안/g,'레미안')
export function enrich(a,i){
 const [x,y]=project(a.lng,a.lat)
 const n=norm(a.name),d=norm(a.dong),g=norm(a.gu)
 return {...a,x,y,style:i%4,search:[g+d+n,d.replace(/동$/,'')+n,g+n,norm(a.address),n].join(' ')}
}
// 완전히 정적인 버전입니다. 관심 표시, 노트와 임장일은 브라우저에만 저장합니다.
function current(){
  const result=JSON.parse(localStorage.getItem(key)||'{}')
  if(!result||Array.isArray(result)||typeof result!=='object')throw new Error('데이터 형식')
  return result
}
export function useRecords(){
 const [sync,status]=useState('이 브라우저에 저장')
 const [records,set]=useState(()=>{try{return current()}catch{return {}}})
 const store=useRef(records)
 useEffect(()=>{
  const update=e=>{
   if(e.key!==key)return
   try{store.current=current();set(store.current)}catch{status('저장 상태 확인 필요')}
  }
  window.addEventListener('storage',update)
  return ()=>window.removeEventListener('storage',update)
 },[])
 function keep(changes){
  const next={...store.current,...changes}
  store.current=next;set(next)
  try{localStorage.setItem(key,JSON.stringify(next));status('이 브라우저에 저장됨');return true}
  catch{status('저장 실패 · 기록을 내보내세요');return false}
 }
 function write(id,change){
  const prev=store.current[id]||base
  const row={...prev,...change,id,at:Math.max(Date.now(),prev.at+1)}
  keep({[id]:row})
  return row
 }
 return [records,write,sync,keep]
}
