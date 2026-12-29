// 기존 비공개 앱의 한글 JSON과 GitHub Pages 버전에서 만든 JSON을 함께 읽습니다.
import {gus} from './geo.js'
const loc=a=>[a.gu,a.name,a.address,Number(a.lat).toFixed(6),Number(a.lng).toFixed(6)].join('|')
const text=(s,n)=>typeof s==='string'&&s.length<=n
function isValid(v){
  return v&&text(v.단지명,150)&&!!v.단지명.trim()&&gus.includes(v.자치구)&&text(v.주소,280)
    &&Number.isFinite(v.위도)&&Number.isFinite(v.경도)&&v.위도>=37.39&&v.위도<=37.73&&v.경도>=126.73&&v.경도<=127.2
    &&['단지정보','입지분석','시세비교','관심'].every(k=>typeof v[k]==='boolean')
    // 입력 제한 전에 쓴 긴 노트도 복원합니다. 파일 크기는 불러올 때 검사합니다.
    &&typeof v.노트==='string'&&text(v.임장일,10)&&(!v.임장일||/^\d{4}-\d{2}-\d{2}$/.test(v.임장일)&&Number.isFinite(Date.parse(v.임장일)))
    &&text(v.기록일시,40)&&Number.isFinite(Date.parse(v.기록일시))
}
export function parseBackup(input,all,log){
  if(!Array.isArray(input)||!input.length||input.length>30000)throw Error('아파트퀘스트에서 내보낸 JSON 파일을 선택해 주세요.')
  const byLoc=new Map(),byId=new Map()
  for(const a of all){
    const key=loc(a)
    if(!byLoc.has(key))byLoc.set(key,[])
    byLoc.get(key).push(a);byId.set(a.id,a)
  }
  const updates={},seen=new Set()
  let skipped=0,overwrites=0
  for(const v of input){
    if(!isValid(v)){skipped++;continue}
    const item={name:v.단지명,gu:v.자치구,address:v.주소,lat:v.위도,lng:v.경도,dong:''}
    const key=loc(item),matches=byLoc.get(key)||[]
    let a=byId.get(v.단지ID)
    if(!a||loc(a)!==key)a=matches.length===1?matches[0]:null
    if(!a&&(matches.length||seen.has(key)||v.단지ID&&!String(v.단지ID).startsWith('U'))){skipped++;continue}
    if(!a){
      const id='U'+Date.now().toString(36)+'x'+Object.keys(updates).length.toString(36)+Math.random().toString(36).slice(2,7)
      a={...item,id}
    }
    const id=a.id,at=Date.parse(v.기록일시)
    if(at<0||at>Date.now()+86400000||at<=(log[id]?.at||0)||at<=(updates[id]?.at||0)){skipped++;continue}
    if(log[id]&&!updates[id])overwrites++
    seen.add(key)
    updates[id]={id,at,star:v.관심,mask:(v.단지정보?1:0)+(v.입지분석?2:0)+(v.시세비교?4:0),note:v.노트,visit:v.임장일}
    if(id.startsWith('U'))updates[id].custom={...item,id}
  }
  return {updates,overwrites,skipped}
}
