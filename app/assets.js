// HTML 안의 파일을 그대로 꺼내 사용해 저장소 이름이 바뀌어도 경로가 깨지지 않습니다.
function bytes(name) {
  const el=document.getElementById('data-'+name)
  if(!el)throw Error('자료 없음 '+name)
  const raw=atob(el.textContent.trim())
  const result=new Uint8Array(raw.length)
  for(let i=0;i<raw.length;i++)result[i]=raw.charCodeAt(i)
  return result
}
export async function readAsset(name){
  const file=bytes(name)
  return name.endsWith('.bin')?file.buffer:JSON.parse(new TextDecoder().decode(file))
}
export function assetUrl(name){
  const type=name.endsWith('.svg')?'image/svg+xml':'image/webp'
  return 'data:'+type+';base64,'+document.getElementById('data-'+name).textContent.trim()
}
export function downloadAsset(name){
  const link=document.createElement('a')
  const url=URL.createObjectURL(new Blob([bytes(name)]))
  link.href=url;link.download=name;link.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
