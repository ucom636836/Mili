'use strict'
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),net=require('node:net'),crypto=require('node:crypto')
const {WebSocketServer}=require(fs.existsSync(path.join(__dirname,'ws','index.js'))?'./ws':'ws')
const root=path.resolve(__dirname,'../famicom-web'), port=Number(process.env.LAN_PORT||8765)
const games=new Map(JSON.parse(fs.readFileSync(path.join(root,'catalog.js'),'utf8').split('=')[1].slice(0,-1)).map(g=>[g.id,g]))
const rooms=new Map(),files=new Map(),types={'.js':'text/javascript','.html':'text/html','.css':'text/css','.txt':'text/plain'}
function scan(dir){for(const f of fs.readdirSync(dir,{withFileTypes:true})){
 const p=path.join(dir,f.name)
 if(f.isDirectory())scan(p)
 if(f.isFile()&&types[path.extname(p)])files.set('/'+path.relative(root,p).split(path.sep).join('/'),p)
}}
scan(root)
const addresses=()=>Object.values((()=>{try{return os.networkInterfaces()}catch{return {}}})()).flat().filter(i=>i.family==='IPv4'&&!i.internal).map(i=>i.address)
const local=a=>/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(a)
function allowed(req){
 const h=req.headers.host
 return local(req.socket.remoteAddress)&&[req.socket.localAddress,'localhost','127.0.0.1'].includes(h?.split(':')[0])&&req.method==='GET'
}
const srv=http.createServer((req,res)=>{
 if(!allowed(req)){res.writeHead(403);return res.end('LAN only')}
 let key=req.url.split('?')[0]
 if(key==='/lan-status'){res.setHeader('Cache-Control','no-store');return res.end('LAN103')}
 const p=files.get(key==='/'?'/index.html':key)
 if(!p){res.writeHead(404);return res.end()}
 const stream=fs.createReadStream(p)
 stream.on('error',()=>res.destroy())
 res.on('close',()=>stream.destroy())
 res.writeHead(200,{'Content-Type':types[path.extname(p)]+'; charset=utf-8','Content-Length':fs.statSync(p).size,'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin','X-Frame-Options':'DENY','Cache-Control':p.endsWith('.html')?'no-store':'no-cache'})
 stream.pipe(res)
})
const wss=new WebSocketServer({noServer:true,maxPayload:220000,perMessageDeflate:false})
srv.on('upgrade',(req,sock,head)=>{
 if(!allowed(req)||req.headers.origin!=='http://'+req.headers.host||req.url!=='/room'||wss.clients.size>=100)return sock.destroy()
 wss.handleUpgrade(req,sock,head,c=>wss.emit('connection',c))
})
function send(c,p){if(c?.readyState===1)c.send(JSON.stringify(p))}
function state(r){r.ver++;const seats=r.s.map((c,i)=>c?i+1:0).filter(Boolean)
 for(const c of r.s)if(c)send(c,{t:'state',code:r.code,id:r.id,me:c.seat,seats,max:r.s.length,active:r.active,ver:r.ver})}
function fail(c,msg){send(c,{t:'error',msg});c.close()}
function release(r){send(r.s[0],{t:'keys',mask:0})}
const attempts=new Map()
wss.on('connection',c=>{
 c.alive=true;c.on('pong',()=>c.alive=true);c.on('error',()=>c.terminate())
 const ip=c._socket.remoteAddress
 c.on('message',(raw,binary)=>{
  let r=c.room
  if(binary){
   if(!r||c!==r.s[0]||raw.length<3||raw[0]!==255||raw[1]!==216)return
   for(const peer of r.s.slice(1))if(peer?.readyState===1&&peer.bufferedAmount<64000&&(!peer.wait||Date.now()-peer.wait>1500)){
    peer.wait=Date.now();peer.send(raw)
   }
   return
  }
  if(raw.length>300)return c.terminate()
  let m;try{m=JSON.parse(raw)}catch{return}
  if(!m||typeof m!=='object')return
  if(!r){
   if(m.t==='host'&&games.has(m.id)){
    if(rooms.size>=32)return fail(c,'房間已滿，請稍後再試')
    let code;do{code=String(crypto.randomInt(100000,1000000))}while(rooms.has(code))
    const turn=['GBA','NDS'].includes(games.get(m.id).system)
    r={code,id:m.id,s:Array(m.id==='g129'?4:2).fill(null),active:turn?1:0,ver:0}
    rooms.set(code,r);c.seat=1
   }else if(m.t==='join'){
    const n=attempts.get(ip)||0
    if(n>=20)return fail(c,'嘗試次數過多，請等一分鐘')
    r=rooms.get(m.code)
    if(!r){attempts.set(ip,n+1);return fail(c,'找不到房間，請確認六位數房號')}
    c.seat=r.s.indexOf(null)+1
    if(!c.seat)return fail(c,'房間已滿')
   }else return fail(c,'無效的房間設定')
   c.room=r;r.s[c.seat-1]=c;state(r);return
  }
  if(r.s[c.seat-1]!==c)return
  if(m.t==='ack'){c.wait=0;return}
  if(m.t==='keys'&&c.seat!==1&&(!r.active||r.active===c.seat)&&m.ver===r.ver&&Number.isInteger(m.mask)&&m.mask>=0&&m.mask<65536){
   send(r.s[0],{t:'keys',mask:m.mask});return
  }
  if(r.active&&m.ver===r.ver&&((m.t==='pass'&&r.active===c.seat)||(m.t==='take'&&c.seat===1))){
   release(r)
   if(m.t==='take')r.active=1
   else do{r.active=r.active%r.s.length+1}while(!r.s[r.active-1])
   state(r)
  }
 })
 c.on('close',()=>{
  const r=c.room;if(!r||r.s[c.seat-1]!==c)return
  r.s[c.seat-1]=null
  if(c.seat===1){
   rooms.delete(r.code)
   for(const p of r.s)if(p)fail(p,'房主已離開，房間已關閉')
  }else if(r.s[0]){
   if(!r.active||r.active===c.seat){release(r);if(r.active)r.active=1}
   state(r)
  }
 })
})
setInterval(()=>attempts.clear(),60000)
setInterval(()=>{for(const c of wss.clients){if(!c.alive)c.terminate();else{c.alive=false;c.ping()}}},5000)
srv.on('error',e=>{console.error('無法啟動，請檢查連接埠',port,e.message);process.exit(1)})
srv.listen(port,'0.0.0.0',()=>{
 console.log('內網遊戲庫已啟動。兩支手機請開啟同一個網址，遊玩期間請保留本視窗。')
 for(const a of addresses().filter(local))console.log('   http://'+a+':'+port+'/')
 console.log('本機測試 http://127.0.0.1:'+port+'/   Ctrl+C 停止')
})
