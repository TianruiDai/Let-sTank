// Invoked from demo/solo by npm run build:win. All tooling runs on the host,
// only the final go build targets Windows. No Node or Go needed at play time.
import {execFileSync} from 'node:child_process';
import {readFile,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';

const dir=new URL('./',import.meta.url);
const encoding='utf8';
const go=(args,options={})=>execFileSync('go',args,{cwd:dir,encoding,...options}).trim();
const file='LetsTank-Bellfoundry-win-x64.exe';
const resources=JSON.parse(await readFile('windows/winres.json',encoding));
if(resources.RT_VERSION['#1']['0000'].info['0804'].OriginalFilename!==file)
  throw Error('Update the Windows file version in winres.json');

go(['mod','download']);
go(['mod','verify']);
const moduleDir=name=>go(['list','-m','-f','{{.Dir}}',name]);
const engine=moduleDir('github.com/wailsapp/go-webview2');
const notices=[
  ['Go',go(['env','GOROOT'])],
  ['golang.org/x/sys',moduleDir('golang.org/x/sys')],
  ['w32',moduleDir('github.com/gonutz/w32/v2')],
  ['go-webview2',engine],
  ['go-winloader',moduleDir('github.com/jchv/go-winloader'),'LICENSE.md'],
  ['WebView2 loader',join(engine,'webviewloader')],
  ['Three.js','node_modules/three']
];
let credits='';
for(const [name,root,license='LICENSE'] of notices)credits+=name+'\n'+await readFile(join(root,license),encoding)+'\n\n';
const notes='<details><summary>开源许可</summary><pre style="white-space:pre-wrap;font:12px/1.4 monospace">'+
  credits.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</pre></details>';
const page=(await readFile('dist/desktop.html',encoding)).replace('<!-- NOTICES -->',()=>notes);
if(!page.includes(notes)||!page.includes('</head>')||!page.includes('cabin:'))
  throw Error('Invalid WebView2 payload');
for (const name of ['crew','hands','guns','items','cabin','sherman','oasis','opposition','street'])
  if (!page.includes('id="mesh-'+name+'"')) throw Error('Missing bundled model '+name);
await writeFile('dist/desktop.html',page);
await writeFile(new URL('desktop.html',dir),page);
try{
  const resArgs=['make','--arch','amd64','--in','winres.json'];
  if(process.env.GO_WINRES)execFileSync(process.env.GO_WINRES,resArgs,{cwd:dir,encoding});
  else go(['run','github.com/tc-hib/go-winres@v0.3.3',...resArgs]);
  const target={env:{...process.env,GOOS:'windows',GOARCH:'amd64',CGO_ENABLED:'0'}};
  go(['vet','-buildvcs=false','.'],target);
  go(['build','-buildvcs=false','-trimpath','-ldflags=-H=windowsgui -s -w','-o','../dist/'+file,'.'],target);
  const binary=await readFile('dist/'+file);
  const pe=binary.readUInt32LE(60);
  if(binary.readUInt32LE(pe)!==0x4550||binary.readUInt16LE(pe+4)!==0x8664||
    binary.readUInt16LE(pe+24+68)!==2||!binary.includes(Buffer.from(page)))
    throw Error('Not a Windows x64 GUI binary with the expected embedded game');
  console.log(file,binary.length+' bytes','SHA-256',createHash('sha256').update(binary).digest('hex'));
}finally{
  for(const temp of ['desktop.html','rsrc_windows_amd64.syso'])await rm(new URL(temp,dir),{force:true});
}
