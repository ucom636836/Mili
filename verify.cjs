const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto')
process.chdir(path.join(__dirname,'famicom-web'))
const data=f=>fs.readFileSync(f,'utf8')
const catalog=JSON.parse(data('catalog.js').split('=',2)[1].slice(0,-1))
const list=JSON.parse(data('games/list.js').split('=',2)[1].slice(0,-1)).roms
const sha=b=>crypto.createHash('sha256').update(b).digest('hex')
const jsnes=require('./famicom-web/jsnes.min.js')
assert.equal(catalog.length,44)
assert.equal(new Set(catalog.map(g=>g.id)).size,44)
for(const game of catalog){
 assert.equal(game.system,'FC')
 const bytes=Buffer.from(data(game.path).split('"')[1],'base64')
 assert.equal(bytes.length,game.size)
 assert.equal(sha(bytes),game.hash,game.title)
 if(!game.core){
  assert.equal('games/'+list.find(r=>r.name===game.rom).js,game.path)
  const nes=new jsnes.NES();nes.loadROM(new Uint8Array(bytes));nes.frame()
 }else assert.equal(game.core,'fceumm')
}
const deps=require('./deps.json')
assert.equal(sha(fs.readFileSync('retro/fceumm.js')),deps.coreScript)
for(const [file,hash] of Object.entries(deps.files))assert.equal(sha(fs.readFileSync(file)),hash,file)
for(const name of ['index','room','fc','play']){
 for(const [,src,body] of data(name+'.html').matchAll(/<script(?: src="([^"]*)")?>([\s\S]*?)<\/script>/g))new vm.Script(src?data(src):body)
}
console.log('PASS • 44 FC games, 40 JSNES boots, FCEUmm resources and tablet scripts')
