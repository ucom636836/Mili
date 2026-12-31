;(()=>{
const params=new URLSearchParams(location.search),host=params.get('host')==='1',guest=document.body.classList.contains('remote')
if(!host&&!guest)return
const el=id=>document.getElementById(id), css=document.createElement('link')
css.rel='stylesheet';css.href='room.css';document.head.append(css);const theme=document.createElement('link');theme.rel='stylesheet';theme.href='tablet.css';document.head.append(theme)
let game=CATALOG.find(i=>i.id===params.get('id')),state,ended=false,lastMask=0,lastInput=0
const bar=document.createElement('div');bar.id='lanBar'
bar.innerHTML='<strong id="pin"></strong><span id="who">連線中…</span><small id="members"></small><button id="give" hidden>交棒</button><button id="takeBack" hidden>收回</button><a href="index.html">離房</a>'
document.body.prepend(bar)
new ResizeObserver(()=>document.body.style.setProperty('--barH',bar.offsetHeight+'px')).observe(bar)
if(host){
 document.body.classList.add('lanHost')
 if(game?.system==='FC'&&!game.core)document.body.classList.add('lanFC')
}
const send=o=>{if(ws.readyState===1)ws.send(JSON.stringify(o))}
function end(msg){
 if(ended)return
 ended=true
 if(host&&game){apply(0);window.lanLocked=false;window.lanP2=null;el('pad')?.classList.remove('locked');if(game.system==='NDS')el('frame').inert=false}
 for(const id of ['give','takeBack','pin','members'])el(id).hidden=true
 el('who').textContent=msg
 if(guest){el('controls').inert=true;el('gameTitle').textContent='請回遊戲庫重新加入';el('waiting').hidden=true}
 bar.querySelector('a').textContent='回遊戲庫'
}
if(location.protocol!=='http:'){end('請由電腦的內網網址開啟');return}
const ws=new WebSocket('ws://'+location.host+'/room')
ws.onopen=()=>send(host?{t:'host',id:game?.id}:{t:'join',code:params.get('room')})
ws.onclose=()=>end('連線已中斷，請重新加入')
ws.onerror=()=>end('找不到內網服務，請確認電腦已啟動 Start-LAN.cmd')
addEventListener('pagehide',()=>ws.close())
addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
function command(t){if(state)send({t,ver:state.ver})}
el('give').onclick=()=>command('pass')
el('takeBack').onclick=()=>command('take')
function allowed(){return !!state&&!ended&&(!state.active||state.active===state.me)}
function show(s){
 const first=!state
 if(host&&state&&state.active!==s.active)apply(0)
 state=s;game=CATALOG.find(x=>x.id===s.id)
 const turns=!!s.active,can=allowed()
 bar.dataset.count=s.seats.length;el('pin').textContent='房號 '+s.code
 el('who').textContent='你是 '+s.me+'P'+(turns?' ・ 輪到 '+s.active+'P':s.seats.length<2?' ・ 等待 2P':' ・ 雙人已連線')
 el('members').textContent=Array.from({length:s.max},(_,i)=>(s.seats.includes(i+1)?'●':'○')+(i+1)+'P').join('  ')
 el('give').hidden=!turns||!can
 el('give').disabled=s.seats.length<2
 el('takeBack').hidden=!turns||!host||can
 if(host){
  window.lanLocked=!can
  if(first)stream()
 }else{
  if(first)makePad()
  el('controls').classList.toggle('locked',!can)
  clear()
 }
}
let prev=0
function apply(mask){
 lastInput=performance.now();lastMask=mask
 if(game.core){
  if(!window.started)return
  const player=game.system==='NDS'?0:1
  for(let b=0;b<16;b++)if((prev^mask)&(1<<b))EJS_emulator.gameManager.simulateInput(player,b,mask>>b&1)
  prev=mask
 }else if(game.system==='FC'){
  window.lanP2=mask
  for(let b=0;b<8;b++)sync(2,b)
 }else if(window.lanLocked)applyMask(mask)
}
if(host)setInterval(()=>{if(lastMask&&performance.now()-lastInput>1200)apply(0)},250)
function stream(){
 const scaled=document.createElement('canvas'),ctx=scaled.getContext('2d',{alpha:false})
 let busy=false
 const timer=setInterval(()=>{
  if(ended){clearInterval(timer);return}
  if(state.seats.length<2||busy||ws.bufferedAmount>48000||ws.readyState!==1)return
  const from=game.core?window.EJS_emulator?.canvas:el('screen')
  if(!from?.width||!from.height||!(game.core?window.started:!!nes))return
  const f=Math.min(1,600/from.width,540/from.height),w=Math.round(from.width*f),h=Math.round(from.height*f)
  if(scaled.width!==w||scaled.height!==h){scaled.width=w;scaled.height=h}
  ctx.drawImage(from,0,0,w,h);busy=true
  scaled.toBlob(b=>{busy=false;if(b&&b.size<215000&&ws.readyState===1)ws.send(b)},'image/jpeg',.78)
 },game.id==='g129'?65:40)
}
async function draw(blob){
 try{
  const img=await createImageBitmap(blob),cv=el('feed')
  if(cv.width!==img.width||cv.height!==img.height){cv.width=img.width;cv.height=img.height}
  cv.getContext('2d').drawImage(img,0,0);img.close();el('waiting').hidden=true
 }finally{send({t:'ack'})}
}
ws.onmessage=e=>{
 if(ended)return
 if(typeof e.data!=='string'){if(guest)draw(e.data);return}
 const m=JSON.parse(e.data)
 if(m.t==='error')end(m.msg)
 if(m.t==='state')show(m)
 if(host&&m.t==='keys')apply(m.mask)
}
const down=new Map(),began=new Map()
function transmit(){
 let mask=0
 if(allowed())for(const bit of down.values())mask|=1<<bit
 for(const b of document.querySelectorAll('#controls button'))b.classList.toggle('down',!!(mask&(1<<b.dataset.bit)))
 if(allowed())send({t:'keys',mask,ver:state.ver})
}
function clear(){began.clear();down.clear();transmit()}
function makePad(){
 document.title=el('gameTitle').textContent=game.title
 el('help').textContent=state.active?'輪到你時才能操作，完成回合後按「交棒」。聲音由房主播放。':'請由房主在遊戲內選擇雙人模式。聲音由房主播放。'
 function button(root,label,bit,col){
  const b=document.createElement('button');b.type='button';b.dataset.bit=bit;b.textContent=label
  if(col)b.style.gridColumn=col
  b.onpointerdown=e=>{e.preventDefault();if(!allowed())return;b.setPointerCapture(e.pointerId);down.set(e.pointerId,bit);began.set(e.pointerId,performance.now());transmit()}
  b.onlostpointercapture=b.onpointercancel=b.onpointerup=e=>{const id=e.pointerId,start=began.get(id);if(start==null)return
   const finish=()=>{if(began.get(id)===start){began.delete(id);down.delete(id);transmit()}}
   const ms=65-performance.now()+start
   if(ms>0)setTimeout(finish,ms);else finish()}
  el(root).append(b)
 }
 for(const [ch,bit,col] of [['▲',4,2],['◀',6,1],['▶',7,3],['▼',5,2]])button('arrows',ch,bit,col)
 const retro=!!game.core
 const face=[['B',retro?0:1],['A',retro?8:0]]
 for(const [label,bit] of face)button('actions',label,bit)
 button('options','選擇',2);button('options','開始',3)
 el('controls').oncontextmenu=e=>e.preventDefault()
 const keys={ArrowLeft:6,ArrowRight:7,ArrowUp:4,ArrowDown:5,Enter:3,ShiftLeft:2,KeyZ:retro?8:0,KeyX:retro?0:1,KeyA:1,KeyS:9,KeyQ:retro?10:8,KeyW:retro?11:9}
 for(const ev of ['keydown','keyup'])addEventListener(ev,e=>{
  if(!(e.code in keys)||e.repeat)return
  e.preventDefault();if(ev==='keydown'&&allowed())down.set(e.code,keys[e.code]);else down.delete(e.code);transmit()
 })
 setInterval(()=>{if(down.size)transmit()},350)
 addEventListener('blur',clear);document.addEventListener('visibilitychange',()=>{if(document.hidden)clear()})
}
})()
