from pathlib import Path
import sys, shutil
dest=Path(sys.argv[1])
shutil.copytree('../famicom-web',dest)
p=dest/'index.html'
s=p.read_text()
s=s[:s.index('if(location.protocol')]+"online=true;find('#joinForm').hidden=false;render()\n</script></body></html>"
s=s.replace('平板內網版','Android 平板版').replace('單機模式 · 開啟 Start-LAN.cmd 可連線','兩台連同一 Wi-Fi 或熱點。找不到房間時，請加填房主 IP。')
s=s.replace('<button>加入房間','<input name="ip" aria-label="房主 IP（選填）" placeholder="房主 IP（選填）" maxlength="15" autocomplete="off"><button>加入房間')
s=s.replace('</style>','form{flex-wrap:wrap}#joinForm input{letter-spacing:0;font-size:16px;width:170px;min-width:135px}#offline{font-size:14px}</style>')
p.write_text(s.replace('<a href="fc.html" id="extra">匯入遊戲</a>',''))
p=dest/'fc.html'
s=p.read_text().replace('<label class="btn primary">加入 ROM','<label style="display:none">加入 ROM').replace('id="bSav"','style="display:none" id="bSav"')
s=s.replace('這台電腦的瀏覽器裡','這台平板的 Mili 裡').replace('換瀏覽器或清除網站資料會不見，重要的進度請用「匯出 .sav」備份。','解除安裝或清除應用程式資料會刪除存檔。')
p.write_text(s)
p=dest/'room.js'
s=p.read_text()
s=s[:s.index('const send=')]+"const send=o=>{if(o.t==='keys')link.key(o.mask)}\n"+s[s.index('function end('):]
s=s[:s.index('if(location.protocol')]+Path('transport.js').read_text()+s[s.index("addEventListener('pageshow'"):]
s=s.replace('||busy||ws.bufferedAmount>48000||ws.readyState!==1','').replace('let busy=false','')
s=s[:s.index(';busy=true')]+"\n  link.push(scaled.toDataURL('image/jpeg',.78).split(',')[1])\n },40)\n}\n"+s[s.index('const down='):]
assert 'ws.' not in s
p.write_text(s)
