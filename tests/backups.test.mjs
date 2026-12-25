import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parseBackup} from '../app/import-log.js'
import {unpack} from '../app/geo.js'
const all=JSON.parse(readFileSync('public/apts.json'))
const a=all[0]
const row={단지명:a.name,자치구:a.gu,주소:a.address,위도:a.lat,경도:a.lng,관심:true,단지정보:true,입지분석:true,시세비교:false,임장일:'2026-12-25',노트:'84㎡ 입지 확인',기록일시:new Date(Date.now()-86400000).toISOString()}
test('과거 비공개 앱의 한글 내보내기 형식과 호환',()=>{
 const {updates,skipped}=parseBackup([row],all,{})
 assert.equal(updates[a.id].mask,3);assert.equal(updates[a.id].note,row.노트)
 assert.equal(updates[a.id].visit,row.임장일);assert.equal(updates[a.id].star,true);assert.equal(skipped,0)
})
test('기존 기록이 더 최신이면 보존하고, 불러온 파일이 최신이면 덮어쓰기 수를 알려줌',()=>{
 const r={...row,단지ID:a.id}
 assert.deepEqual(parseBackup([r],all,{[a.id]:{at:Date.now()}}).updates,{})
 assert.equal(parseBackup([r],all,{[a.id]:{at:1}}).overwrites,1)
})
test('지도에 직접 찍은 단지 복구와 잘못된 형식 거부',()=>{
 const {updates,skipped}=parseBackup([{...row,단지명:'신규 단지'},{...row,위도:0},{임의:'기록'},null],all,{})
 assert.equal(Object.values(updates)[0].custom.name,'신규 단지');assert.equal(skipped,3)
})
test('25개 구의 단지 ID와 지도 레이어 확인',()=>{
 assert.equal(all.length,7138);assert.equal(new Set(all.map(a=>a.id)).size,7138);assert.equal(new Set(all.map(a=>a.gu)).size,25)
 assert.ok(unpack(readFileSync('public/base.bin').buffer).water.length>0)
})
test('모든 외부 파일을 HTML에 포함하고 서버 요청 제거',()=>{
 const html=readFileSync('dist/index.html','utf8')
 assert.ok(!html.includes('/api/log')&&!html.includes('chatgpt.site')&&!html.includes('appgprj_'))
 assert.ok(!/<(?:script|img|link)\b[^>]*(?:src|href)="(?!data:)/i.test(html))
 assert.ok(Buffer.byteLength(html)<25*1024*1024)
 for(const file of ['apts.json','labels.json','districts.json','base.bin','local.bin','blocks.webp','scout.webp','favicon.svg','pretendard.woff2','font-license.txt','sources.txt','boundaries-license.txt']){
  assert.ok(html.includes(readFileSync('public/'+file).toString('base64')),file)
 }
})
