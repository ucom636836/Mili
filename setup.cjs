// Restore the vetted FC snapshot from the owner's site. No remote code is evaluated here.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib')
const {execFile}=require('node:child_process')
const curl=require('node:util').promisify(execFile)
const site='https://fc-duel-boc636.boc.bocapp.org/'
const root=path.join(__dirname,'famicom-web'),deps=require('./deps.json')
const catalog=JSON.parse(fs.readFileSync(path.join(root,'catalog.js'),'utf8').slice('window.CATALOG='.length,-1))
const hash=b=>crypto.createHash('sha256').update(b).digest('hex')
function check(data,sha,n){if(hash(data)!==sha)throw Error('檔案驗證失敗 '+n);return data}
function save(n,b){const p=path.join(root,n);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p+'.part',b);fs.renameSync(p+'.part',p)}
async function get(n){
 if(!/^[a-zA-Z0-9_.\/-]+$/.test(n)||n.includes('..'))throw Error('路徑錯誤')
 return (await curl(process.platform==='win32'?'curl.exe':'curl',['--fail','--silent','--show-error','--retry','2','--max-time','75',site+n],{encoding:'buffer',maxBuffer:8*1024*1024})).stdout
}
async function raw(id){
 const entry=deps.parts[id],chunks=[]
 for(const k of entry.parts)chunks.push(check(await get('assets/'+k),k,k))
 return check(zlib.gunzipSync(Buffer.concat(chunks),{maxOutputLength:entry.size}),entry.sha,id)
}
function extract(b){return Buffer.from(b.toString().split('"')[1],'base64')}
function existing(n,digest,decode=false){
 try{const bytes=fs.readFileSync(path.join(root,n));return hash(decode?extract(bytes):bytes)===digest}catch{return false}
}
const work=[]
for(const [n,digest] of Object.entries(deps.files))work.push(async()=>{
 if(!existing(n,digest))save(n,check(await get(n),digest,n))
})
for(const x of catalog)work.push(async()=>{
 if(x.system!=='FC')throw Error('僅限 FC 遊戲')
 if(existing(x.path,x.hash,true))return
 const b=check(x.builtIn?extract(await get(x.path)):await raw(x.id),x.hash,x.id)
 const data=JSON.stringify(b.toString('base64'))
 save(x.path,x.core?'window.localGame=decode('+data+');':'window.PACKED_DATA='+data+';')
})
work.push(async()=>{
 const n='retro/fceumm.js'
 if(fs.existsSync(path.join(root,n))&&hash(fs.readFileSync(path.join(root,n)))===deps.coreScript)return
 const b=await raw('fceumm')
 save(n,'window.localReport={ "core": "fceumm", "buildStart": "2025-06-14T17:55:31+00:00", "buildEnd": "2025-06-14T17:56:45+00:00", "options": {} }\n;window.localCore=decode("'+b.toString('base64')+'");')
})
async function worker(){
 while(work.length)await work.shift()()
}
Promise.all(Array.from({length:6},worker)).then(()=>console.log('Mili 已備妥 '+catalog.length+' 款 FC 遊戲。')).catch(e=>{console.error(e.message);process.exitCode=1})
