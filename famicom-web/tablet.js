;(()=>{
 const fingers=new Map(),buttons=[...document.querySelectorAll('[data-button]')]
 function paint(){
  let bits=0
  for(const p of fingers.values())bits|=p.mask
  window.padBits=bits
  for(let i=0;i<8;i++)sync(1,i)
  for(const b of buttons)b.classList.toggle('pressed',!!(bits&(1<<Number(b.dataset.button))))
 }
 const pad=document.getElementById('dpad')
 function direction(e){
  const rect=pad.getBoundingClientRect(),dx=(e.clientX-rect.left)/rect.width-.5,dy=(e.clientY-rect.top)/rect.height-.5
  if(Math.max(Math.abs(dx),Math.abs(dy))>.74)return 0
  return (Math.abs(dx)>Math.max(.105,Math.abs(dy)*.55)?1<<(dx<0?6:7):0)|(Math.abs(dy)>Math.max(.105,Math.abs(dx)*.55)?1<<(dy<0?4:5):0)
 }
 for(const zone of [pad,document.querySelector('#fire'),document.querySelector('#system')]){
  zone.oncontextmenu=e=>e.preventDefault()
  zone.onpointerdown=e=>{
   const b=e.target.closest('button')
   if(!b&&zone!==pad)return
   e.preventDefault();zone.setPointerCapture(e.pointerId)
   fingers.set(e.pointerId,{mask:zone===pad?direction(e):1<<Number(b.dataset.button),start:performance.now()})
   paint()
  }
  zone.onpointermove=e=>{const p=fingers.get(e.pointerId);if(p&&zone===pad){p.mask=direction(e);paint()}}
  zone.onpointerup=zone.onlostpointercapture=zone.onpointercancel=e=>{
   const p=fingers.get(e.pointerId);if(!p||p.done)return
   p.done=true
   const clear=()=>{if(fingers.get(e.pointerId)===p){fingers.delete(e.pointerId);paint()}}
   setTimeout(clear,e.type==='pointercancel'?0:Math.max(0,60-performance.now()+p.start))
  }
 }
 const clear=()=>{fingers.clear();paint()}
 window.addEventListener('blur',clear)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clear()})
 window.addEventListener('pagehide',clear)
 const toggle=document.querySelector('#bFull')
 function focus(on){document.body.classList.toggle('focused',on);toggle.textContent=on?'退出全螢幕':'全螢幕';window.scrollTo(0,0)}
 toggle.onclick=()=>{
  if(document.body.classList.contains('focused')){focus(false);if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})}
  else{focus(true);document.documentElement.requestFullscreen?.().catch(()=>{})}
 }
 document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement)focus(false)})
 window.addEventListener('keydown',e=>{if(e.key==='Escape')focus(false)})
})()
