// 빌드 결과물 한 파일에 앱 코드, 지도, 아파트 목록, 이미지와 라이선스를 포함합니다.
import { build } from 'esbuild'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
const read=p=>readFileSync(p,'utf8')
// 개인 기록이 담긴 파일은 배포 자료에 포함하지 않습니다.
const publishFiles=['apts.json','base.bin','blocks.webp','boundaries-license.txt',
  'districts.json','favicon.svg','font-license.txt','labels.json','local.bin',
  'pretendard.woff2','scout.webp','sources.txt']
const data=Object.fromEntries(publishFiles.map(n=>[n,readFileSync('public/'+n).toString('base64')]))
const credits=['react','react-dom','scheduler','lucide-react'].map(p=>p+'\n'+read('node_modules/'+p+'/LICENSE')).join('\n\n')
data['software-licenses.txt']=Buffer.from(credits).toString('base64')
const css=read('app/globals.css').replace("'/pretendard.woff2'","'data:font/woff2;base64,"+data['pretendard.woff2']+"'").replace("'/blocks.webp'","'data:image/webp;base64,"+data['blocks.webp']+"'")
delete data['pretendard.woff2'];delete data['blocks.webp']
const result=await build({
  entryPoints:['app/main.jsx'],jsx:'automatic',bundle:true,format:'iife',target:'es2020',
  define:{'process.env.NODE_ENV':'"production"'},minify:true,legalComments:'inline',
  write:false,charset:'utf8'
})
const js=result.outputFiles[0].text
if(/<\/script/i.test(js))throw new Error('스크립트 종료 태그 확인 필요')
const doc=`<!doctype html>
<html lang="ko"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#ffffff">
<title>아파트퀘스트 | 서울 탐험 지도</title>
<meta name="description" content="서울의 아파트를 지도에서 찾고 단지별 입지와 시세, 임장 기록을 내 브라우저에 저장해 보세요.">
<link rel="icon" href="data:image/svg+xml;base64,${data['favicon.svg']}">
<style>#app{height:100%;width:100%} ${css}</style>
</head><body><div id="app"><div style="text-align:center;padding:25vh 0;font-weight:700;color:#315ec5">서울 아파트 지도를 준비하고 있어요.<noscript>자바스크립트 실행을 허용해 주세요.</noscript></div></div>
${Object.entries(data).map(([n,b])=>'<script type="application/octet-stream" id="data-'+n+'">'+b+'</script>').join('\n')}
<script>${js}</script></body></html>`
mkdirSync('dist',{recursive:true});writeFileSync('dist/index.html',doc)
console.log('dist/index.html',Buffer.byteLength(doc),'bytes')
