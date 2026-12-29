'use client'
import {useEffect,useLayoutEffect,useState,useMemo,useRef} from 'react'
import {Map as MapIcon,BookOpen,Trophy,Plus,Search,Star,Check,ChevronDown,X,MapPin,Flag,ChevronLeft,Building2,BookMarked,Footprints,TrainFront,CheckCircle2,Medal,NotebookPen,Trash2,HardDrive,Upload,Download,CircleHelp,List,MapPinPlus,TrendingUp,RotateCcw,Info} from 'lucide-react'
import {assetUrl,downloadAsset,readAsset} from './assets.js'
import {parseBackup} from './import-log.js'
import Atlas from './Atlas'
import {gus} from './geo'
import {base,active,started,count,points,title,norm,enrich,kr,useRecords,dateToday} from './records'

const states=[['all','전체',null],['star','관심',Star],['doing','진행 중',BookOpen],['done','완료',CheckCircle2]]
const stages=[['단지 정보 확인','연식·세대수·주차 여건을 확인해요.',10],['입지 분석','교통, 학교, 생활 편의시설을 살펴봐요.',15],['시세 비교','같은 평형의 최근 거래와 호가를 비교해요.',25]]
const today=dateToday
const external={target:'_blank',rel:'noreferrer noopener'}

function Picture({item}){return <i aria-hidden="true" className={'building b'+item.style}/>}
function StarBtn({item,log,toggle,location=''}){
 const on=!!log[item.id]?.star
 return <button title={on?'관심 해제':'관심 등록'} className={'starBtn'+(on?' on':'')} aria-label={item.name+location+(on?' 관심 해제':' 관심 등록')} aria-pressed={on} onClick={()=>toggle(item)}><Star size={21} strokeWidth={1.8} fill={on?'currentColor':'none'}/></button>
}
function Rank({stats,onStatus,onOpen}){
 return <section className="summary">
  <button className="sky" onClick={onOpen} aria-label="레벨과 업적 보기">
   <div className="hills"/><div className="city"/><i className="cloud c1"/><i className="cloud c2"/>
   <div className="ranktop"><span>Lv. {stats.level}</span><strong>{title(stats.level)}</strong></div>
   <div className="xp"><div><b>{stats.xp%100}</b> / 100 XP</div><div className="track"><i style={{width:(stats.xp%100)+'%'}}/></div></div>
   <img src={assetUrl('scout.webp')} alt=""/>
  </button>
  <div className="counters">
   {[[CheckCircle2,'탐험 완료','done',stats.done],[BookOpen,'진행 중','doing',stats.doing],[Star,'관심 단지','star',stats.star]].map(([Icon,name,key,n])=>
    <button key={key} onClick={()=>onStatus(key)}><span className={key}><Icon size={15} strokeWidth={2.3}/>{name}</span><strong>{kr(n)}</strong></button>)}
  </div>
 </section>
}
// ‘4단지’와 ‘14단지’, ‘2차’와 ‘12차’를 구분하도록 목록 검색과 메모 강조에 같은 기준을 씁니다.
function termIndex(text,term){
 let index=text.indexOf(term)
 if(!/^\d+(?:단지|차)/.test(term))return index
 while(index>0&&/\d/.test(text[index-1]))index=text.indexOf(term,index+1)
 return index
}
function noteSearchTerms(item,terms){
 // 메모로만 찾은 단어를 우선합니다. ‘공원로’에 있어도 ‘공원’ 메모를 보여 줍니다.
 const keywords=terms.filter(t=>termIndex(item.search,t)<0)
 if(keywords.length||terms.some(t=>/^\d+$/.test(t)))return keywords
 const place=norm(item.gu+item.dong+item.name)
 return terms.filter(t=>termIndex(place,t)<0)
}
function noteMatch(note,terms){
 if(!note||!terms?.length)return null
 const text=norm(note)
 let index=-1
 const term=terms.find(t=>(index=termIndex(text,t))>=0)
 if(!term)return null
 // 띄어쓰기와 단지명 표기를 통일한 검색 위치를 원문에 맞춥니다.
 let offset=0,start=-1
 for(const {0:part,index:pos} of note.matchAll(/아이파크|래미안|아파트|apt\.?|./gisu)){
  offset+=norm(part).length
  if(offset<=index)continue
  if(start<0)start=pos
  if(offset<index+term.length)continue
  return {start,end:pos+part.length}
 }
 return null
}
function NotePreview({note,terms}){
 const match=noteMatch(note,terms)
 if(!match)return <p>{note}</p>
 const {start,end}=match
 const before=Array.from(note.slice(note.lastIndexOf('\n',start-1)+1,start)).slice(-10).join('')
 return <p style={{whiteSpace:'normal',overflowWrap:'anywhere',display:'-webkit-box',WebkitLineClamp:2,WebkitBoxOrient:'vertical'}}>
  {start>before.length?'…':''}{before}<mark style={{background:'#fff0b8',color:'inherit',fontWeight:700}}>{note.slice(start,end)}</mark>{note.slice(end)}
 </p>
}
// 붙여 쓴 지역명은 처음부터 일치할 때만 봅니다. '목동성원'과 '면목동성원'을 구분합니다.
function matchesPlace(item,query){
 if(query.length<3)return false
 const gu=item.gu||'',dong=item.dong||''
 const district=gu.length>2?gu.slice(0,-1):gu
 const town=dong.replace(/동$/,'')
 if(!query.startsWith(district)&&!query.startsWith(town))return false
 const name=norm(item.name)
 if((district+name).startsWith(query))return true
 // '잠실동 + 잠실엘스'에서 겹치는 '잠실'을 한 번만 입력해도 찾습니다.
 if(town.length<2||!name.startsWith(town))return false
 const rest=name.slice(name.startsWith(dong)?dong.length:town.length)
 return [dong+rest,town+rest].some(place=>
  place.startsWith(query)||(gu+place).startsWith(query)||(district+place).startsWith(query))
}
// 주소의 숫자와 섞이지 않도록 검색어 전체가 날짜일 때만 방문일을 찾습니다.
function visitQuery(input){
 const date=input.match(/^(?:(\d{4})[./년-]\s*)?(\d{1,2})[./월-]\s*(\d{1,2})[.일]?$/)
 if(!date||+date[2]<1||+date[2]>12||+date[3]<1||+date[3]>31)return ''
 return (date[1]?date[1]+'-':'')+date[2].padStart(2,'0')+'-'+date[3].padStart(2,'0')
}
function Row({item,log,open,toggle,records,terms,sameName}){
 const r=log[item.id]
 const address=(item.address||'').replace(/^서울특별시 /,'')
 const street=address.startsWith(item.gu+' ')?address.slice(item.gu.length+1):address
 const byAddress=terms.some(t=>norm(item.address).includes(t)&&!norm(item.gu+item.dong+item.name).includes(t))
 const showStreet=street&&street!==item.dong&&(sameName||byAddress)
 return <article className="row"><button className="rowBody" onClick={()=>open(item)}><Picture item={item}/>
   <div className="rowText"><strong>{item.name}</strong><div className="sub">{item.gu} {item.dong}{item.units?'  ·  '+kr(item.units)+'세대':item.year?'  ·  '+item.year+'년':''}</div>
   {showStreet&&<div className="sub" style={{whiteSpace:'normal',overflowWrap:'anywhere'}}>{street}</div>}
   {(started(r)||r?.mask===7||item.id[0]==='U')&&<div className="tags" style={{flexWrap:'wrap'}}>{r?.mask===7?<span className="done"><Check size={13}/>퀘스트 완료</span>:started(r)?<span className="doing">진행 중 {count(r)}/3</span>:<span>직접 추가</span>}{r?.visit&&<span>임장 {(records?r.visit:r.visit.slice(5)).replace(/-/g,'.')}</span>}</div>}
   {records&&r?.note&&<NotePreview note={r.note} terms={noteSearchTerms(item,terms)}/>}</div></button>
   <StarBtn item={item} log={log} toggle={toggle} location={sameName?' '+(address||item.gu+' '+item.dong):''}/>
  </article>
}
function nearestStations(item,stations){
  const names=new Set()
  return stations.map(([x,y,n])=>[n.replace(/역$/,'')+'역',Math.hypot(item.x-x,item.y-y)]).sort((a,b)=>a[1]-b[1])
    .filter(([n,d])=>{if(names.has(n)||d>3000)return false;names.add(n);return true}).slice(0,2)
}
function Nearby({near}){
 return <div className="resources">
  {near.length>0&&<div><TrainFront size={16}/><span>{near.map(([n,d])=>n+' '+Math.max(10,Math.round(d/10)*10)+'m').join(' · ')}<small>지도 핀에서 역까지의 대략적인 직선거리</small></span></div>}
  <a {...external} href="https://rt.molit.go.kr/pt/gis/gis.do"><TrendingUp size={16}/> 국토교통부 실거래가 조회</a>
 </div>
}
// 당산동5가처럼 숫자가 들어간 동네도 상세 주소와 구분합니다.
function isNeighborhoodAddress(item){
 return !!item.dong&&item.address==='서울특별시 '+item.gu+' '+item.dong
}
// 현재 단지에서 실제로 확인할 수 있는 정보로 다음 질문을 만듭니다.
function studySteps(item,near,sharedAddress){
 const facts=[item.year&&item.year+'년 준공',item.units&&kr(item.units)+'세대'].filter(Boolean)
 const missing=[!item.year&&'준공 연도',!item.units&&'세대수'].filter(Boolean).join('와 ')
 const ask=[!item.year&&'몇 년에 준공됐나요?',!item.units&&'모두 몇 세대인가요?'].filter(Boolean).join(' ')
 const areaOnly=isNeighborhoodAddress(item)
 const placeCheck=areaOnly?'동네와 단지명이 맞는지 확인하세요. '
  :sharedAddress?'같은 주소에 단지가 여럿이에요. 조회한 단지 이름이 아래와 같은지 확인하세요. '
  :item.address?'주소가 맞는지 먼저 확인하세요. ':''
 const station=near[0]?.[0]
 const ratio=item.units&&item.parking/item.units
 const parking=ratio>.05&&ratio<10?'세대당 주차 '+ratio.toFixed(2)+'대':'주차 공간은 별도 확인'
 return [
  {
   question:missing
    ? (facts.length?'위에서 '+(item.year?'준공 연도':'세대수')+'를 확인해요. ':'단지명과 위치를 확인해요. ')+missing+'는 나중에 찾아도 돼요.'
    : '위에서 준공 연도와 세대수를 찾아보세요.',
   tip:'준공 연도는 건물을 다 지은 해예요. 세대수는 단지에 있는 집의 수예요. '+(missing?'관리사무소에 “'+ask+'”라고 물어보세요.':'관리사무소에 밤에도 주차 공간이 남는지 물어보세요.'),
   example:[...facts,missing?missing+' 확인 필요':parking].join(' · ')
  },
  {
   question:'단지 입구에서 '+(station||'가까운 정류장')+'까지 걸어서 몇 분 걸릴까요?',
   copyWithName:areaOnly||sharedAddress,
   tip:sharedAddress&&!areaOnly
    ? '같은 주소에 단지가 여럿이에요. 지도 앱에 아래 검색어를 붙여 넣고 단지명을 확인하세요. 단지 입구를 출발지로 정해 ‘도보’ 시간을 보세요.'
    : (station?'역까지의 거리는 직선거리예요. ':'')+(areaOnly
    ? '지도 앱에 아래 검색어를 붙여 넣고 단지 위치를 확인하세요. 입구에서 ‘도보’로 걸리는 시간과 횡단보도 수를 살펴보세요.'
    : '지도 앱에 아래 '+(item.address?'주소를':'단지명을')+' 붙여 넣고 ‘도보’를 선택하세요. 단지 입구부터 걸리는 시간과 횡단보도 수를 확인해 보세요.'),
   example:(station||'정류장')+'까지 도보 ___분 · 횡단보도 ___개 · 가는 길에 보이는 곳 ___'
  },
  {
   copyWithName:areaOnly,
   question:'같은 전용면적의 실거래가와 호가는 얼마나 다른가요?',
   tip:'실거래가는 계약한 가격, 호가는 집주인이 원하는 가격이에요. '+placeCheck+'전용면적(집 안 넓이)이 같은 매물과 최근 거래를 비교할 때 층과 계약일도 보세요.',
   example:'전용 ___㎡ · ___월 ___층 실거래가 ___억 원 · 현재 ___층 호가 ___억 원'
  }
 ]
}
function PlaceCopy({item,showName,copyWithName}){
 const [status,setStatus]=useState('')
 useEffect(()=>{
  if(status!=='복사 완료')return
  const timer=setTimeout(()=>setStatus(''),2500)
  return ()=>clearTimeout(timer)
 },[status])
 const label=copyWithName?'검색어':item.address?'주소':'단지명'
 const place=copyWithName?item.address+' '+item.name:item.address||item.name
 async function copy(){
  try{
   await navigator.clipboard.writeText(place)
   setStatus('복사 완료')
  }catch{
   setStatus('직접 복사하려면 '+label+(label==='단지명'?'을':'를')+' 길게 누르거나 드래그하세요.')
  }
 }
 return <div style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap'}}>
  <span style={{flex:'1 1 145px',overflowWrap:'anywhere',userSelect:'text',WebkitUserSelect:'text',fontSize:'.92rem'}}>{showName&&item.address&&!copyWithName&&<><b>{item.name}</b><br/></>}{place}</span>
  <button className="goNote" style={{width:'auto',minWidth:76}} onClick={copy} aria-live="polite">{status==='복사 완료'?status:label+' 복사'}</button>
  {status&&status!=='복사 완료'&&<small role="status" style={{paddingBottom:8,color:'#2359ce'}}>{status}</small>}
 </div>
}
function Detail({item,sharedAddress,log,back,change,toggle,remove,sync,stations,close,focusVisit,noteTerms}){
 const r=log[item.id]||base,n=count(r)
 const near=useMemo(()=>nearestStations(item,stations),[item,stations])
 const lessons=studySteps(item,near,sharedAddress)
 const next=stages.findIndex((_,i)=>!(r.mask&(1<<i)))
 const [opened,show]=useState(null)
 const exampleIndex=opened??next
 const visitPrompt=r.visit&&opened===null
 const guide=useRef(null)
 useEffect(()=>{
  const card=guide.current
  if(card)card.scrollIntoView({block:card.offsetHeight>card.parentElement.clientHeight?'start':'nearest'})
 },[opened])
 const visitBox=useRef(null)
 useLayoutEffect(()=>{
  if(focusVisit){
   visitBox.current.focus({preventScroll:true})
   visitBox.current.scrollIntoView({block:'center'})
  }
 },[focusVisit])
 const note=useRef(null)
 // 새로 쓰는 노트는 4,000자까지 허용하고, 긴 글을 일부만 붙여 넣지 않습니다.
 const noteLimit=4000
 const [excess,setExcess]=useState(0)
 function checkPaste(e){
  const field=e.currentTarget
  const pasted=e.clipboardData.getData('text/plain').replace(/\r\n?/g,'\n')
  const size=field.value.length-(field.selectionEnd-field.selectionStart)+pasted.length
  if(size>noteLimit){
   e.preventDefault()
   setExcess(size-noteLimit)
  }
 }
 function editNote(e){
  const value=e.target.value
  // 이미 긴 노트는 원문을 자르지 않고 조금씩 줄일 수 있게 합니다.
  if(value.length>noteLimit&&value.length>=r.note.length){
   setExcess(value.length-noteLimit)
   return
  }
  setExcess(0)
  change(item,{note:value})
 }
 const warning=excess?'4,000자를 넘었어요. '+kr(excess)+'자 이상 줄여 다시 시도하세요.'
  :r.note.length>noteLimit?'긴 노트도 그대로 백업돼요. 더 쓰려면 4,000자 미만으로 줄여 주세요.'
  :r.note.length===noteLimit?'4,000자를 모두 썼어요. 더 쓰려면 내용을 줄여 주세요.':''
 // 검색 결과를 처음 열 때만 이동합니다. 키보드를 띄우거나 원문을 선택하지 않습니다.
 useLayoutEffect(()=>{
  const field=note.current
  const match=noteMatch(field.value,noteTerms)
  if(!match)return
  if(field.scrollHeight>field.clientHeight){
   // 같은 폭으로 줄바꿈을 재서 긴 메모 안에서도 검색한 줄이 보이게 합니다.
   const measure=field.cloneNode()
   measure.style.cssText='position:fixed;visibility:hidden;height:0;min-height:0;width:'+field.offsetWidth+'px'
   measure.value=field.value.slice(0,match.start+1)
   field.after(measure)
   const height=measure.scrollHeight
   measure.remove()
   field.scrollTop=height-field.clientHeight*.75
  }
  field.scrollIntoView({block:'center'})
 },[])
 const progress=useRef(null)
 function finishFromNote(){
  change(item,{mask:r.mask|(1<<opened)})
  show(null)
  progress.current.focus({preventScroll:true})
  progress.current.scrollIntoView({block:'start'})
 }
 function writeNote(){
  // 기존 메모를 그대로 두고 맨 끝에서 이어 쓰도록 합니다.
  const field=note.current
  field.focus({preventScroll:true})
  field.setSelectionRange(field.value.length,field.value.length)
  field.scrollIntoView({block:'center'})
 }
 return <div className="detail">
  <div className="detailNav"><button onClick={back}><ChevronLeft size={20}/>목록</button><div><StarBtn item={item} log={log} toggle={toggle}/><button title="지도 보기" aria-label="상세 닫고 지도 보기" onClick={close}><X size={21}/></button></div></div>
  <div className="detailScroll">
  <div className="detailMain"><Picture item={item}/><div><small>{item.gu} {item.dong}</small><h2>{item.name}</h2></div></div>
  {item.address&&<div className="address"><MapPin size={15}/>{item.address.replace(/^서울특별시 /,'')}</div>}
  <div className="facts">{[[item.year,'준공',item.year+'년'],[item.units,'규모',item.units&&kr(item.units)+'세대'],[item.buildings,'동수',item.buildings+'개 동'],[item.heating,'난방',item.heating],[item.parking&&item.units&&item.parking/item.units>.05&&item.parking/item.units<10,'세대당 주차',(item.parking/item.units).toFixed(2)+'대']].filter(a=>a[0]).map(([,t,c])=><span key={t}>{t} <b>{c}</b></span>)}</div>
  <Nearby near={near}/>
  <div ref={progress} tabIndex={-1} className={'questTop '+(n===3?'finished':'')}><h3>{n===3?<><Flag size={18} fill="currentColor"/> 퀘스트 완료!</>:'단지 퀘스트'}</h3><b>{n} / 3</b></div>
  <div className={'track questTrack '+(n===3?'finished':'')}><i style={{width:(n/3*100)+'%'}}/></div>
  <p className="questHint">{n===3?'세 가지를 마쳤어요! 총 50 XP · 현장 방문은 선택이에요.':'제목을 눌러 예시를 보고, 공부를 마치면 왼쪽에 체크하세요.'}</p>
  {stages.map(([name,desc,xp],i)=>{
    const expanded=opened===i,current=exampleIndex===i,lesson=lessons[i]
    const done=!!(r.mask&(1<<i))
    return <div key={name} ref={expanded?guide:null} className={'studyStep'+(current?' nextStep':'')}>
     <div style={{display:'flex',alignItems:'flex-start'}}>
      <button className="mission" style={{width:44,height:46,flexShrink:0,marginLeft:-10}} role="checkbox" aria-label={name+' 완료'} aria-checked={done} onClick={()=>{show(null);change(item,{mask:r.mask^(1<<i)})}}>
       <i><Check size={16} strokeWidth={3}/></i>
      </button>
      <button className="mission" style={{border:0,paddingBottom:13}} aria-expanded={expanded} aria-label={name+' 공부 방법과 예시'} aria-controls={expanded?'studyExample':undefined} onClick={()=>show(expanded?null:i)}>
       <div><b>{name} <ChevronDown size={16} color="var(--blue)" style={{transform:expanded?'rotate(180deg)':undefined}}/></b><small>{current?lesson.question:desc}</small></div>
       <span>{done?'완료':'+'+xp+' XP'}</span>
      </button>
     </div>
     {expanded&&<div id="studyExample">
       <p>{lesson.tip}</p>
       {(i===1||i===2)&&<PlaceCopy item={item} copyWithName={lesson.copyWithName} showName={i===2}/>}
       {i===2&&<a {...external} href="https://rt.molit.go.kr/pt/gis/gis.do">국토교통부 실거래가 조회 ↗</a>}
       <div className="noteExample"><b>한 줄 메모 예시</b><p>{lesson.example}</p></div>
       <button className="goNote" onClick={writeNote}><NotebookPen size={16}/>탐험 노트에 쓰기</button>
     </div>}
    </div>
  })}
  <section className="visit">
   <button ref={visitBox} className="mission" role="checkbox" aria-checked={!!r.visit} onClick={()=>{show(null);change(item,{visit:r.visit?'':today()})}}><i><Check size={16} strokeWidth={3}/></i><div><b>임장 다녀옴</b><small>{r.visit?'다른 날에 갔다면 아래 날짜를 바꾸세요.':'직접 방문한 뒤 체크하면 오늘 날짜가 들어가요.'}</small></div><span>+20 XP</span></button>
   {r.visit&&<label>방문일<input aria-label="방문일" type="date" style={{minHeight:44,fontSize:16}} value={r.visit} max={today()} onChange={e=>{if(e.target.value&&e.target.value<=today())change(item,{visit:e.target.value})}}/></label>}
  </section>
  <div className="noteTitle"><h3><NotebookPen size={18}/> 탐험 노트</h3><small title={sync}>{sync}</small></div>
  {visitPrompt&&<p className="questHint">단지까지 걸어 보니 어땠나요? 경사나 차 소리처럼 직접 느낀 점을 한 줄 남겨 보세요.</p>}
  {opened!==null&&<p id="noteHint" className="questHint"><b>{stages[opened][0]} 예시</b> · {lessons[opened].example}</p>}
  <textarea ref={note} aria-describedby={warning?'noteLimit':opened!==null?'noteHint':undefined} value={r.note} maxLength={noteLimit} aria-label="탐험 노트" onPaste={checkPaste} onChange={editNote} placeholder={opened!==null?'직접 확인한 내용을 적어 보세요.':visitPrompt?'예) 정문 앞은 오르막이고, 단지 안은 조용했어요.':exampleIndex<0?'세 가지를 확인한 뒤 느낀 장점과 아쉬운 점을 적어보세요.':'예) '+lessons[exampleIndex].example}/>
  {warning&&<p id="noteLimit" role="alert" className="questHint" style={{color:'#a33b16'}}>{warning}</p>}
  {opened!==null&&!(r.mask&(1<<opened))&&
   <button className="goNote" onClick={finishFromNote}><Check size={17}/>{stages[opened][0]} 완료하기</button>}
  <div className="footnote">{item.id.startsWith('T')?'2020~2024년 매매 기록 기준 · 과거 단지명과 출입구 위치가 표시될 수 있어요.':item.id.startsWith('U')?'내가 지도에 추가한 단지':'서울시 공동주택 아파트 정보 · 2026년 12월 기준'}</div>
  {active(r)&&<button className="remove" onClick={()=>remove(item)}><Trash2 size={15}/>{r.custom?'추가한 단지 삭제':'이 단지 기록 초기화'}</button>}
  <div className="spacer"/>
  </div>
 </div>
}
function Dialog({title,children,close,wide=false}){
 const box=useRef()
 useEffect(()=>{const prev=document.activeElement;const el=box.current;el.showModal();return()=>{el.close();prev?.focus?.({preventScroll:true})}},[])
 return <dialog ref={box} className={wide?'wide':''} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===box.current)close()}}>
  <div className="dialogBody"><div className="dialogHead"><h2>{title}</h2><button aria-label="닫기" onClick={close}><X size={22}/></button></div><div className="dialogScroll">{children}</div></div>
 </dialog>
}
function Badges({stats,all,log,chooseGu}){
 const cleared=all.filter(a=>log[a.id]?.mask===7),byGu={}
 for(const a of all){const g=byGu[a.gu]??={all:0,done:0};g.all++;if(log[a.id]?.mask===7)g.done++}
 const badges=[
  ['첫 발걸음','첫 단지 퀘스트 완료',stats.done,1,Flag],
  ['발로 뛴 탐험가','3개 단지 임장',stats.visit,3,Footprints],
  ['꼼꼼한 기록가','탐험 노트 5개 작성',stats.note,5,NotebookPen],
  ['동네 전문가','한 자치구에서 10개 완료',Math.max(0,...Object.values(byGu).map(g=>g.done)),10,Building2],
  ['백 단지 정복','100개 단지 완료',stats.done,100,Medal],
  ['서울 일주','25개 구에서 1개씩 완료',new Set(cleared.map(a=>a.gu)).size,25,Trophy]]
 return <>
 <div className="badgeRank"><img alt="" src={assetUrl('scout.webp')}/><div><b>Lv. {stats.level}　{title(stats.level)}</b><p>누적 {kr(stats.xp)} XP · 다음 레벨까지 {100-stats.xp%100} XP</p></div></div>
 <h3>탐험 배지 <span>{badges.filter(a=>a[2]>=a[3]).length} / {badges.length}</span></h3>
 <div className="badges">{badges.map(([name,desc,n,max,Icon])=><div className={n>=max?'unlocked':''} key={name}><i><Icon size={25} strokeWidth={2.3}/></i><b>{name}</b><small>{desc}</small><strong>{n>=max?'획득 완료':n+' / '+max}</strong></div>)}</div>
 <h3>자치구별 탐험 <span>{kr(stats.done)} / {kr(all.length)}</span></h3>
 <div className="guStats">{gus.map(g=><button onClick={()=>chooseGu(g)} key={g}>{g}<span>{byGu[g]?.done||0} / {byGu[g]?.all||0}</span></button>)}</div>
 </>
}
// 같은 날 여러 번 저장해도 파일명으로 백업 순서를 구별할 수 있게 합니다.
function backupFilename(){
 const parts=new Intl.DateTimeFormat('ko-KR',{
  timeZone:'Asia/Seoul',hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',
  hour:'2-digit',minute:'2-digit',second:'2-digit'
 }).formatToParts(new Date())
 const {year,month,day,hour,minute,second}=Object.fromEntries(parts.map(p=>[p.type,p.value]))
 return '아파트퀘스트_'+year+'-'+month+'-'+day+'_'+hour+'시'+minute+'분'+second+'초.json'
}
function BackupPanel({sync,backup,restore,total}){
 const picker=useRef()
 const [feedback,report]=useState('')
 async function handle(e){
   const file=e.target.files?.[0]
   e.target.value=''
   if(!file)return
   if(file.size>32*1024*1024){report('백업 파일이 너무 커요. 32MB 이하인 파일을 선택하세요.');return}
   try{
     const rows=JSON.parse((await file.text()).replace(/^\uFEFF/,''))
     report(restore(rows))
   }catch{report('파일을 읽을 수 없어요. 아파트퀘스트에서 저장한 JSON 파일을 선택하세요.')}
 }
 return <div className="help">
  <p>{total?'기록은 이 브라우저에만 남아요. 기기를 바꾸기 전에 파일로 저장하세요.':'이 브라우저에 저장한 기록이 없어요. 백업 파일이 있다면 아래에서 불러오세요.'}</p>
  <div className="syncbox">
   {total>0&&<><span>{sync}</span>
    <button style={{minHeight:44}} onClick={()=>report(backup())}><Download size={16}/> 전체 {kr(total)}개 단지 저장</button></>}
   <button style={{minHeight:44}} onClick={()=>picker.current.click()}><Upload size={16}/> 기록 불러오기</button>
   <input hidden ref={picker} type="file" accept=".json,application/json" onChange={handle}/>
  </div>
  {feedback&&<p className="importmsg" role="status" style={{overflowWrap:'anywhere',whiteSpace:'pre-line'}}>{feedback}</p>}
  <p>백업이 여러 개라면 파일명에 적힌 날짜와 시간(한국 시간)을 보고 .json 파일을 고르세요. 불러오면 내 기록 전체가 열려요. 노트가 담긴 파일은 혼자 보관하세요.</p>
 </div>
}
function Help(props){
 return <div className="help">
  <h3><MapIcon size={20}/> 지도로 단지 찾기</h3><p>파란 숫자는 해당 지역의 단지 수예요. 누르면 지도가 확대되고, 건물 핀을 누르면 단지 퀘스트가 열려요. 동네나 단지명, 도로명으로도 검색할 수 있어요.</p>
  <h3><Flag size={20}/> 퀘스트 완료하기</h3><p>단지 정보, 입지, 시세를 공부한 뒤 하나씩 체크하세요. 세 가지를 마치면 지도에 초록색 체크가 생기고 총 50 XP를 얻어요. 임장은 선택이며 20 XP를 더 받아요. 100 XP마다 레벨이 올라요.</p>
  <h3><HardDrive size={20}/> 내 기록 보관</h3>
  <BackupPanel {...props}/>
  <h3><Info size={20}/> 데이터 범위와 출처</h3>
  <p>서울 25개 구의 공동주택·매매 기록을 단지명과 주소로 대조한 지도예요. 일부 재건축·신축·소규모 단지의 누락, 중복, 과거 명칭이나 위치 오차가 있을 수 있어요. 빠진 단지는 ‘단지 추가’로 등록하세요.</p>
  <ul>
   <li><a {...external} href="https://data.seoul.go.kr/dataList/OA-15818/S/1/datasetView.do">서울특별시 열린데이터광장 · 서울시 공동주택 아파트 정보</a> 2026년 12월 자료 2,871건. 일부 세대수는 2025년 자료로 보완.</li>
   <li>국토교통부 2020~2024 아파트 매매 기록 4,267건 보완. <a {...external} href="https://www.kaggle.com/datasets/yschoe/seoul-apartment-trades">yschoe</a> · <a {...external} href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. 좌표 변환 및 중복 정리.</li>
   <li>위치 보완은 <a {...external} href="https://github.com/openaddresses/openaddresses/tree/master/sources/kr">행정안전부·서울시 도로명주소 (OpenAddresses)</a>, 주소가, Clustead, OpenStreetMap 자료를 이용했어요.</li>
   <li>지도 © <a {...external} href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors · ODbL 1.0</a> (BBBike, Geofabrik, VersaTiles). 가공 자료 <button className="sourceBtn" onClick={()=>downloadAsset('base.bin')}>지형</button> · <button className="sourceBtn" onClick={()=>downloadAsset('local.bin')}>도로</button> · <button className="sourceBtn" onClick={()=>downloadAsset('labels.json')}>지명</button> · <button className="sourceBtn" onClick={()=>downloadAsset('apts.json')}>단지</button> · <button className="sourceBtn" onClick={()=>downloadAsset('sources.txt')}>형식</button></li>
   <li>자치구 경계는 통계청 2013년 자료를 사용해 단순화·보정했어요. <a {...external} href="https://github.com/southkorea/seoul-maps">Lucy Park</a> · <button className="sourceBtn" onClick={()=>downloadAsset('boundaries-license.txt')}>Apache 2.0</button> / <button className="sourceBtn" onClick={()=>downloadAsset('font-license.txt')}>Pretendard</button> · <button className="sourceBtn" onClick={()=>downloadAsset('software-licenses.txt')}>오픈소스 고지</button></li>
  </ul>
 </div>
}
export default function Explorer(){
 const [stations,setStations]=useState([])
 const [data,setData]=useState([]),[failed,fail]=useState(false)
 const [log,write,sync,keep]=useRecords()
 const [q,query]=useState(''),[gu,region]=useState(''),[filter,status]=useState('all'),[sort,order]=useState(0)
 const [page,tab]=useState('map'),[selected,choose]=useState(null),[sheet,expand]=useState(false)
 const [popup,modal]=useState(''),[menu,drop]=useState(''),[batch,group]=useState(null),[limit,more]=useState(35)
 const [toast,tell]=useState(''),[award,celebrate]=useState(''),[adding,add]=useState(false),[spot,pick]=useState(null)
 const ctrl=useRef(),list=useRef(),timeout=useRef(),win=useRef(),search=useRef(),sortRef=useRef(),guRef=useRef()
 useEffect(()=>{
  readAsset('apts.json').then(arr=>setData(arr.map(enrich))).catch(()=>fail(true))
 },[])
 function notifier(text){tell(text);clearTimeout(timeout.current);timeout.current=setTimeout(()=>tell(''),2400)}
 function change(a,delta){
  const old=log[a.id]||base,now=write(a.id,delta),newXp=points(now)-points(old)
  if(now.mask===7&&old.mask!==7){
   celebrate(a.name);clearTimeout(win.current);win.current=setTimeout(()=>celebrate(''),2750)
  }else if(newXp>0)notifier((delta.visit?'임장 기록 완료':'퀘스트 진행')+'  +'+newXp+' XP')
  else if(newXp<0)notifier('체크를 해제했어요.  '+newXp+' XP')
 }
 function toggle(a){
  const star=!log[a.id]?.star
  write(a.id,{star})
  notifier(star?'관심 단지에 추가했어요.':'관심 단지에서 해제했어요.')
 }
 const all=useMemo(()=>{
  const extra=Object.values(log).filter(r=>r.custom).map((r,i)=>enrich(r.custom,i))
  return extra.length?[...extra,...data]:data
 },[data,log])
 // 검색 결과가 한 곳이어도 같은 주소를 쓰는 다른 단지가 있을 수 있습니다.
 const sharedAddress=useMemo(()=>!!selected?.address&&all.some(a=>
  a.address===selected.address&&a.id!==selected.id&&a.name!==selected.name
 ),[all,selected])
 const stats=useMemo(()=>{
  const r=Object.values(log),xp=r.reduce((s,r)=>s+points(r),0)
  return {xp,level:1+Math.floor(xp/100),star:r.filter(t=>t.star).length,doing:r.filter(started).length,done:r.filter(t=>t.mask===7).length,visit:r.filter(t=>t.visit).length,note:r.filter(t=>t.note?.trim()).length}
 },[log])
 const visitDate=page==='log'&&visitQuery(q.trim())
 const {results,wider,inRecords,terms}=useMemo(()=>{
  // ‘서울시 올림픽로 99’처럼 구를 생략해도 찾되, ‘서울숲’ 같은 단지명은 보존합니다.
  const input=q.trim()
  const prefix=input.match(/^서울(?:특별시|시)?[\s,，]*/)?.[0]||''
  const local=input.slice(prefix.length)
  const text=/[\s,，]$/.test(prefix)||gus.some(g=>local.startsWith(g))?local.replace(/[,，]/g,' '):input
  const terms=text.replace(/(\d)\s+(단지|차(?=\s|$|아파트))/g,'$1$2').split(/\s+/).map(norm).filter(Boolean)
  const joined=terms.join('')
  // '올림픽로 99'와 '올림픽로99'는 같은 주소입니다. 정확히 맞는 주소가 없으면 부분 검색을 유지합니다.
  const address=text.replace(/\s+/g,'')
  const exact=/(?:로|길)\d+(?:-\d+)?$/.test(address)?all.filter(a=>{
   const road=(a.address||'').replace(/^서울특별시 /,'').replace(/\s+/g,'')
   return road===address||road===a.gu+address||a.gu+road===address
  }):[]
  const matches=visitDate
   ? a=>log[a.id]?.visit?.endsWith(visitDate)||filter!=='visit'&&log[a.id]?.note?.includes(input)
   : exact.length
   ? a=>exact.includes(a)||page==='log'&&norm(log[a.id]?.note).includes(joined)
   : a=>terms.every(t=>termIndex(a.search,t)>=0||page==='log'&&log[a.id]?.note&&termIndex(norm(log[a.id].note),t)>=0)
     ||termIndex(a.search,joined)>=0||matchesPlace(a,joined)
  const rows=all.filter(a=>{
   const r=log[a.id]
   if(gu&&a.gu!==gu||page==='log'&&!active(r))return false
   if(filter==='star'&&!r?.star||filter==='doing'&&!started(r)||filter==='done'&&r?.mask!==7||filter==='visit'&&!r?.visit)return false
   return matches(a)
  })
  if(sort===1)rows.sort((a,b)=>a.name.localeCompare(b.name,'ko'))
  else if(sort===2)rows.sort((a,b)=>(b.year||0)-(a.year||0))
  else if(sort===3)rows.sort((a,b)=>{
   const left=log[a.id],right=log[b.id]
   // 임장 목록에서는 방문일이 같은 경우에만 최근에 수정한 기록을 먼저 보여 줍니다.
   if(filter==='visit'&&left.visit!==right.visit)return left.visit>right.visit?-1:1
   return (right?.at||0)-(left?.at||0)
  })
  else rows.sort((a,b)=>(b.units||0)-(a.units||0))
  // 조건에 가려진 내 기록부터 찾고, 없으면 같은 검색어로 지도에서 찾습니다.
  const filtered=gu||filter!=='all'
  const wider=terms.length&&!rows.length&&(page==='log'||filtered)?all.filter(matches):[]
  const saved=page==='log'&&filtered?wider.filter(a=>active(log[a.id])):[]
  return {results:rows,terms,wider:saved.length?saved:wider,inRecords:saved.length>0}
 },[all,q,gu,page,filter,sort,log,visitDate])
 const rows=batch||results
 // 같은 이름의 단지가 다음 화면에 있어도 첫 결과부터 주소를 표시합니다.
 const repeatedNames=useMemo(()=>{
  const seen=new Set(),repeated=new Set()
  for(const a of rows){
   if(seen.has(a.name))repeated.add(a.name)
   seen.add(a.name)
  }
  return repeated
 },[rows])
 useEffect(()=>{more(35);if(list.current)list.current.scrollTop=0},[q,gu,filter,page,sort,batch])
 useEffect(()=>{
  if(!q.trim())return
  const timer=setTimeout(()=>{if(results.length&&!selected)ctrl.current?.fit(results)},310)
  return ()=>clearTimeout(timer)
 },[q])
 function reset(dest='map'){
  tab(dest);region('');query('');status('all');order(dest==='map'?0:3);choose(null);group(null);drop('');modal('');add(false);expand(dest==='log');ctrl.current?.home()
 }
 function chooseGu(g){
  drop('');modal('');choose(null);group(null);region(g);expand(page==='log'&&sheet)
  if(popup==='badges'){tab('map');status('all');order(0);query('')}
  if(g)ctrl.current?.district(g)
  else ctrl.current?.home()
 }
 function setFilter(k){
  drop('');group(null);choose(null);status(k);expand(page==='log'&&sheet)
  if(gu)ctrl.current?.district(gu);else ctrl.current?.home()
 }
 function filterFromCard(k){
  region('');query('');setFilter(k);ctrl.current?.home();expand(true)
 }
 // 목록에서 연 상세 화면을 ‘목록’ 또는 Esc로 닫을 때만 위치를 복원합니다.
 const listReturn=useRef(null)
 useLayoutEffect(()=>{
  if(selected)return
  const saved=listReturn.current
  listReturn.current=null
  if(saved?.restore&&list.current)list.current.scrollTop=saved.top
 },[selected])
 function select(a,fromList=false){
  listReturn.current=fromList?{top:list.current.scrollTop}:null
  drop('');choose(a);expand(true);ctrl.current?.focus(a);search.current?.blur()
 }
 function back(){
  if(listReturn.current)listReturn.current.restore=true
  choose(null);expand(true);if(q.trim()&&rows.length)ctrl.current?.fit(rows);else if(gu)ctrl.current?.district(gu);else ctrl.current?.home()}
 function overlap(items){group(items);choose(null);expand(true);ctrl.current?.fit(items,1.8)}
 function backList(){group(null);if(gu)ctrl.current?.district(gu);else ctrl.current?.home()}
 function begin(){tab('map');region('');query('');status('all');choose(null);group(null);drop('');modal('');add(true);expand(false)}
 function onPick(p){pick(p);modal('add')}
 function create(e){
  e.preventDefault();const form=new FormData(e.currentTarget)
  const name=form.get('name').trim(),address=form.get('address').trim()
  if(!name){e.currentTarget.elements.namedItem('name').focus();return}
  const custom={...spot,name,id:'U'+Date.now().toString(36)+Math.random().toString(36).slice(2,8),address,dong:''}
  write(custom.id,{custom,star:true});modal('');add(false);select(enrich(custom,0));notifier('내 단지로 추가하고 관심 등록했어요.')
 }
 function erase(){
  write(selected.id,{...base,custom:undefined});modal('');choose(null);group(null);expand(true);notifier('기록을 삭제했어요.')
 }
 function restore(input){
  if(!data.length)return '지도 자료를 불러온 후 다시 시도하세요.'
  const {updates,skipped,overwrites}=parseBackup(input,all,log)
  const count=Object.keys(updates).length
  if(!count)return '새로 적용할 기록이 없어요. 같은 기록과 이전 버전, 형식이 다른 항목은 건너뜁니다.'
  const detail='백업에서 '+count+'개 단지를 불러올까요? 기존 기록 중 '+overwrites+'개를 파일의 더 최신 내용으로 바꿉니다. '+skipped+'개를 건너뜁니다.'
  if(!window.confirm(detail))return '불러오기를 취소했어요.'
  if(!keep(updates))return '저장 공간이 부족해요. 브라우저를 닫기 전에 백업하세요.'
  // 이전 검색어나 필터 때문에 방금 불러온 기록이 가려지지 않도록 합니다.
  reset('log')
  if(list.current)list.current.scrollTop=0
  notifier(kr(count)+'개 단지의 기록을 불러왔어요.')
  return ''
 }
 // 검색과 필터에 관계없이 백업할 단지 수와 파일 내용을 일치시킵니다.
 const itemsToSave=popup==='backup'||popup==='help'?all.filter(a=>active(log[a.id])):[]
 const backupProps={sync,restore,backup,total:itemsToSave.length}
 function backup(){
  const data=itemsToSave.map(a=>({단지ID:a.id,단지명:a.name,자치구:a.gu,주소:a.address,위도:a.lat,경도:a.lng,관심:log[a.id].star,단지정보:!!(log[a.id].mask&1),입지분석:!!(log[a.id].mask&2),시세비교:!!(log[a.id].mask&4),임장일:log[a.id].visit,노트:log[a.id].note,기록일시:new Date(log[a.id].at).toISOString()}))
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));link.download=backupFilename();link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  return '다운로드 목록에서 이 파일을 확인하세요.\n'+link.download
 }
 useEffect(()=>{
  const hide=e=>{if(!sortRef.current?.contains(e.target)&&!guRef.current?.contains(e.target))drop('')}
  const key=e=>{
   if(e.key!=='Escape'||popup)return
   if(menu)drop('');else if(adding)add(false);else if(selected)back();else if(sheet)expand(false)
  }
  window.addEventListener('pointerdown',hide);window.addEventListener('keydown',key)
  return()=>{window.removeEventListener('pointerdown',hide);window.removeEventListener('keydown',key)}
 },[popup,menu,selected,sheet,adding])
 const recording=page==='log',badge=popup==='badges'
 const hasRecords=recording&&!rows.length&&Object.values(log).some(active)
 // 필터로 가려진 기록과 구분해, 지도에서만 찾은 한 단지를 바로 저장할 수 있게 합니다.
 const mapMatch=recording&&!gu&&filter==='all'&&wider.length===1?wider[0]:null
 const visiting=recording&&filter==='visit'
 const orders=['세대수순','이름순','최신 준공순',visiting?'최근 방문순':'최근 기록순']
 const visitMatch=visiting&&wider.length===1&&(!gu||wider[0].gu===gu)?wider[0]:null
 const widerAction=inRecords?'내 기록에서 보기':recording?'탐험 지도에서 보기':'서울 전체에서 보기'
 const recordAction=hasRecords?'내 기록 전체 보기':'단지 찾기'
 function showRecordsOrMap(){
  if(wider.length){
   if(recording&&!inRecords){tab('map');order(0)}
   region('');status('all');group(null);expand(true);ctrl.current?.fit(wider)
   return
  }
  reset(hasRecords?'log':'map')
 }
 const scope=recording?[...states,['visit','임장',Footprints]]:states
 const nav=<nav aria-label="주요 메뉴">
  {[[MapIcon,'탐험 지도','map'],[BookMarked,'내 기록','log'],[Trophy,'업적','badges']].map(([Icon,n,k])=><button key={k} className={(badge?'badges':page)===k?'current':''} onClick={()=>k==='badges'?modal(k):reset(k)}><Icon size={20}/>{n}</button>)}
 </nav>
 function clearSearch(){
  query('');group(null)
  // 한 단지를 보고 있다면 확대 위치를 유지해 주변 단지도 함께 보여 줍니다.
  if(!recording&&results.length===1)return
  if(gu)ctrl.current?.district(gu);else ctrl.current?.home()
 }
 const searchField=<div className="search"><Search size={21}/><input ref={search} type="search" aria-label={recording?'단지명, 동네, 메모, 방문일 검색':'아파트, 동네 검색'} placeholder={visiting?'단지명, 메모, 방문일(예 5.12)':recording?'단지명, 동네, 메모 속 단어':'아파트명, 동네, 주소 검색'} value={q}
 onFocus={()=>{expand(true);group(null)}} onChange={e=>{expand(true);if(!e.target.value){clearSearch();return}query(e.target.value);group(null)}}
 onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.target.blur();if(results.length===1)select(results[0]);else if(results.length)ctrl.current.fit(results)}}}/>
 {q&&<button onClick={clearSearch} style={{width:44,height:44,marginRight:-12,flexShrink:0}} aria-label="검색어 지우기"><X size={17}/></button>}</div>
 const chips=<div className="filters">
  <div className="guPick" ref={guRef}>
   <button className={'pill region '+(gu?'accent':'')} aria-expanded={menu==='gu'} onClick={()=>drop(menu==='gu'?'':'gu')}><MapPin size={17}/>{gu||'서울 전체'}<ChevronDown size={16}/></button>
   {menu==='gu'&&<div className="guMenu"><h3>지역 선택</h3><div>{['',...gus].map(g=><button key={g} className={g===gu?'accent':''} onClick={()=>chooseGu(g)}>{g||'서울 전체'}</button>)}</div></div>}
  </div>
  <div className="stateStrip">{scope.map(([k,n,Icon])=><button key={k} className={'pill '+k+(filter===k?' active':'')} aria-pressed={filter===k} onClick={()=>setFilter(k)}>{Icon&&<Icon size={16} strokeWidth={2.2}/>}{n}</button>)}</div>
 </div>
 return <main className={(sheet?'expanded ':'')+(selected?'chosen ':'')+(adding?'adding ':'')+(recording?'recording':'')}>
 <header><button className="brand" onClick={()=>reset()}><img src={assetUrl('favicon.svg')} alt=""/>아파트퀘스트</button>{nav}
  <div className="tools"><button className="helpBtn" aria-label="도움말 및 데이터" title="도움말 및 데이터" onClick={()=>modal('help')}><CircleHelp size={23}/></button>
  <button className="primary add" onClick={begin}><Plus size={18} strokeWidth={2.5}/>단지 추가</button></div>
 </header>
 <div className="workspace">
  <Atlas ctrl={ctrl} data={results} log={log} gu={gu} chooseGu={chooseGu} select={select} selected={selected} overlap={overlap} notifier={notifier} adding={adding} onPick={onPick} onStations={setStations}/>
  {!adding&&chips}
  {adding&&<section className="addTip"><MapPinPlus size={25}/><div><b>단지 위치를 지도에서 눌러주세요.</b><small>지도를 확대하면 더 정확하게 찍을 수 있어요.</small></div><button aria-label="단지 추가 취소" onClick={()=>add(false)}><X size={21}/></button></section>}
  <aside className="side">
   {selected?<Detail key={selected.id} sharedAddress={sharedAddress} noteTerms={recording&&!visitMatch?noteSearchTerms(selected,terms):null} focusVisit={visitMatch?.id===selected.id} item={selected} back={back} log={log} toggle={toggle} change={change} stations={stations} close={()=>{ctrl.current?.recenter(selected);choose(null);expand(false);group(null)}} sync={sync} remove={()=>modal('remove')}/>:
   <>
   <Rank stats={stats} onStatus={filterFromCard} onOpen={()=>modal('badges')}/>
   <section className="listing">
    {searchField}
    <button className="quick" onClick={()=>expand(true)}>
     <img alt="" src={assetUrl('scout.webp')}/><div><b>Lv. {stats.level}　{title(stats.level)}</b><span>완료 {stats.done} · 진행 중 {stats.doing} · 관심 {stats.star}</span></div><strong><List size={17}/> 목록 {kr(rows.length)}</strong>
    </button>
    <div className="listHead">
      {batch?<button className="backGroup" onClick={backList}><ChevronLeft size={19}/>이 위치의 단지 <b>{batch.length}</b></button>:
      <h2>{recording?'내 기록':q?'검색 결과':gu||filter!=='all'?((gu?gu+' ':'')+(filter==='all'?'아파트':scope.find(t=>t[0]===filter)?.[1]+' 단지')):'아파트 목록'} <b>{kr(rows.length)}</b></h2>}
      {recording&&!batch&&<button style={{color:'var(--blue)',minWidth:44,minHeight:44,fontSize:'.9rem'}} onClick={()=>modal('backup')} aria-label="백업 및 불러오기">백업</button>}
      {!batch&&<div className="sort" ref={sortRef}><button aria-expanded={menu==='sort'} onClick={()=>drop(menu==='sort'?'':'sort')}>{orders[sort]}<ChevronDown size={16}/></button>
       {menu==='sort'&&<div>{orders.map((name,i)=><button key={name} onClick={()=>{order(i);drop('')}} className={i===sort?'accent':''}>{name}{i===sort&&<Check size={15}/>}</button>)}</div>}
      </div>}
      <button className="fold" onClick={()=>expand(false)} aria-label="지도 보기"><ChevronDown size={20}/></button>
    </div>
    <div ref={list} className="entries" onScroll={e=>{const el=e.currentTarget;if(el.scrollTop+el.clientHeight+200>el.scrollHeight&&limit<rows.length)more(n=>n+35)}}>
     {rows.slice(0,limit).map(a=><Row item={a} key={a.id} log={log} open={item=>select(item,true)} toggle={toggle} records={recording} terms={terms} sameName={repeatedNames.has(a.name)}/>)}
     {!data.length?<div className="empty">{failed?<button onClick={()=>window.location.reload()}>단지 목록 다시 불러오기</button>:'서울 아파트를 불러오고 있어요…'}</div>:mapMatch?<section style={{marginTop:6,padding:'0 12px',border:'1px solid #d6e4ff',borderRadius:15,background:'#f2f7ff'}}>
      <p className="questHint" style={{marginBottom:0}}><b>지도에서 찾은 단지</b><br/>별표를 누르면 내 기록에 저장돼요.</p>
      <Row item={mapMatch} log={log} terms={terms} toggle={toggle} open={a=>{showRecordsOrMap();select(a)}}/>
      <button className="goNote" onClick={showRecordsOrMap}><MapIcon size={16}/>{widerAction}</button>
     </section>:!rows.length&&<div className="empty"><div><Building2 size={28}/></div>
      {visitMatch?<>
       <b style={{overflowWrap:'anywhere'}}>{visitMatch.name}</b>
       <p>{visitMatch.gu} {visitMatch.dong}<br/>직접 다녀왔다면 ‘임장 다녀옴’을 체크하세요.</p>
       <button style={{minHeight:44}} onClick={()=>select(visitMatch)}>임장 기록 열기</button>
      </>:wider.length?<>
       <b>{inRecords?'내 기록에':recording?'탐험 지도에':'서울 전체에'} 일치하는 단지가 {kr(wider.length)}개 있어요</b>
       <p>{visiting&&!inRecords?'지도에서 다녀온 단지를 열고 ‘임장 다녀옴’을 체크하세요.':recording&&!inRecords?'내 기록에는 없어요. 단지 옆 별표를 누르면 저장돼요.':[gu,filter!=='all'&&scope.find(t=>t[0]===filter)?.[1]].filter(Boolean).join(' · ')+' 조건을 풀면 볼 수 있어요.'}</p>
       <button style={{minHeight:44}} onClick={showRecordsOrMap}>{widerAction}</button>
      </>:visitDate?<>
       <b>이날은 저장한 임장 기록이 없어요</b>
       <p>다른 날짜나 단지명으로 찾아보세요.</p>
       <button style={{minHeight:44}} onClick={()=>{clearSearch();search.current?.focus()}}>다시 검색하기</button>
      </>:visiting&&!stats.visit?<>
       <b>{q.trim()?'일치하는 단지가 없어요':'아직 임장 기록이 없어요'}</b>
       <p>{q.trim()?'단지명이나 주소를 다시 확인해 보세요.':'다녀온 단지를 검색한 뒤 ‘임장 다녀옴’을 체크하세요.'}</p>
       <button style={{minHeight:44}} onClick={()=>search.current?.focus()}>{q.trim()?'다시 검색하기':'다녀온 단지 찾기'}</button>
      </>:recording?<>
       <b>{hasRecords?'조건에 맞는 기록이 없어요':'아직 저장한 기록이 없어요'}</b>
       <p>{hasRecords?(gu||filter!=='all'?'지역이나 진행 상태를 바꿔 보세요.':'단지명이나 메모에서 ‘공원’처럼 짧은 단어로 찾아보세요.'):'단지를 찾아 별표를 누르면 여기에 모여요.'}</p>
       <button style={{minHeight:44}} onClick={showRecordsOrMap}>{recordAction}</button>
      </>:<>
       <b>{q?'검색 결과가 없어요':'조건에 맞는 단지가 없어요'}</b>
       <p>{q?'단지명이나 주소를 확인하거나 새 단지를 직접 추가하세요.':'다른 지역이나 진행 상태로 찾아보세요.'}</p>
       <button onClick={()=>reset()}>전체 단지 보기</button>{q&&<button onClick={begin}>직접 추가</button>}
      </>}</div>}
    </div>
   </section>
   </>}
  </aside>
  {!selected&&!adding&&!rows.length&&data.length>0&&<button className="noMap" onClick={showRecordsOrMap}>{wider.length?(recording?widerAction:'서울 전체에서 '+kr(wider.length)+'개 보기'):recording?recordAction:'표시할 단지가 없어요 · 전체 보기'} <RotateCcw size={15}/></button>}
 </div>
 {sync.startsWith('저장 실패')&&<button className="storeWarn" onClick={()=>modal('help')}>{sync}</button>}
 {toast&&!award&&<div className="toast" role="status">{toast}</div>}
 {award&&<div className="reward" role="status"><div className="burst">{Array.from({length:26},(_,i)=><i key={i} style={{'--r':(i*13.85)+'deg','--l':(75+(i*37)%155)+'px','--c':['#4673ff','#ffb944','#19c292','#f081af'][i%4]}}/>)}</div><div className="prize"><Trophy size={34} fill="#ffdf68" stroke="#ec9d09"/><div><b>퀘스트 완료!</b><p>{award} · 50 XP 획득</p></div></div></div>}
 {popup==='badges'&&<Dialog title="나의 업적" wide close={()=>modal('')}><Badges all={all} log={log} stats={stats} chooseGu={chooseGu}/></Dialog>}
 {popup==='backup'&&<Dialog title="내 기록 백업 및 불러오기" close={()=>modal('')}><BackupPanel {...backupProps}/></Dialog>}
 {popup==='help'&&<Dialog title="아파트퀘스트 이용 안내" close={()=>modal('')}><Help {...backupProps}/></Dialog>}
 {popup==='add'&&spot&&<Dialog title="새 단지 추가" close={()=>modal('')}><form className="newPlace" onSubmit={create}>
   <div className="pinAddress"><MapPin size={18}/>서울특별시 {spot.gu} · 선택한 지도 위치</div>
   <label>아파트 이름<input name="name" required maxLength={65} pattern=".*\S.*" placeholder="아파트 이름을 입력하세요"/></label>
   <label>상세 주소 (선택)<input name="address" maxLength={160} placeholder="도로명 또는 지번 주소"/></label>
   <div className="actions"><button type="button" onClick={()=>modal('')}>위치 다시 선택</button><button className="primary" type="submit">내 단지에 추가</button></div>
  </form></Dialog>}
 {popup==='remove'&&selected&&<Dialog title={log[selected.id]?.custom?'단지를 삭제할까요?':'기록을 초기화할까요?'} close={()=>modal('')}><p className="warn">{selected.name}의 관심 표시와 퀘스트, 임장일, 노트가 모두 지워지고 경험치가 차감됩니다.</p><div className="actions"><button onClick={()=>modal('')}>취소</button><button className="danger" onClick={erase}>삭제</button></div></Dialog>}
 </main>
}
