const link=window.MiliLink
link.start(host?game.id:'',params.get('room')||'',(params.get('ip')||'').trim())
addEventListener('pagehide',()=>{ended=true;link.stop()})
let phase='',drawing=false
const tick=setInterval(()=>{
 if(ended){clearInterval(tick);return}
 const [next,id,code,ip]=link.status().split('|')
 if(next!==phase){
  phase=next
  if(next==='start')return
  if(next==='missing')return end('找不到房間。請確認房號及 Wi-Fi，或加填房主 IP。')
  if(next==='lost')return end('房主已離線，請重新加入。')
  if(next==='bind')return end('無法開房，請檢查網路後重試。')
  if(!CATALOG.some(x=>x.id===id))return end('遊戲版本不同，請更新 Mili。')
  if(host&&state)apply(0)
  show({id,code,me:host?1:2,active:0,seats:next==='live'?[1,2]:[1],max:2,ver:1})
  if(host&&ip)el('members').textContent='房主 IP '+ip
 }
 if(phase!=='live')return
 if(host){
  const mask=link.poll()
  if(mask>=0)apply(mask)
 }else if(!drawing){
  const data=link.pull()
  if(!data)return
  drawing=true
  const image=new Image()
  image.onload=()=>{
   const cv=el('feed')
   if(cv.width!==image.width||cv.height!==image.height){cv.width=image.width;cv.height=image.height}
   cv.getContext('2d').drawImage(image,0,0)
   el('waiting').hidden=true
   drawing=false
  }
  image.onerror=()=>{drawing=false}
  image.src='data:image/jpeg;base64,'+data
 }
},host?14:20)
