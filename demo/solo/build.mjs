import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {cast,handId,artPrefix} from './src/cast.js';
import { build } from 'esbuild';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
const read = path => readFile(path,'utf8');
// Explicit opt-in keeps evaluation-only art out of normal releases.
const local=process.argv.includes('--local'),dir='../../art/local/';
const assets={};
const source='../../art/runtime/';
for(const file of (await readdir(source)).sort()){
  if(file.endsWith('.glb.gz'))assets[file.slice(0,-7)]=(await readFile(source+file)).toString('base64');
}
let badges=null;
if(local){
  for(const name of cast.flatMap(c=>[c.id,handId(c.id)])){
    assets[name]=(await readFile(dir+name+'.glb.gz')).toString('base64');
  }
  delete assets.crew;
  badges={};
  for(const {id,label} of cast){
    const prefix=artPrefix(id);
    const faces=JSON.parse(await read(dir+prefix+'badges.json'));
    const card='data:image/webp;base64,'+(await readFile(dir+prefix+'postcard.webp')).toString('base64');
    badges[id]={label,faces,card};
  }
}
// Huge inline source literals increase parsing and inspection costs. Keep
// binary data in inert tags and decode it directly when the page starts.
const blocks=Object.entries(assets).map(([id,data])=>
  '<script type="application/octet-stream" id="mesh-'+id+'">'+data+'</script>').join('\n');
const refs=Object.fromEntries(Object.keys(assets).map(id=>[id,'#mesh-'+id]));
const css = await read('src/style.css')+'\n'+await read('src/crew-ui.css')+'\n'+await read('src/hud.css')+'\n'+await read('src/menu.css')+'\n'+await read('src/field.css');
const postcard=local?'':(await readFile('src/postcard.webp')).toString('base64');
let template=(await read('src/index.html')).replace('<!-- MODELS -->',()=>blocks);
if(local){
  template=template.replace(' src="data:image/webp;base64,/* POSTCARD */"','')
    .replace('V 0.20.0','V 0.20.0　·　本地版');
  template=template.replace('<!-- CAST -->',cast.map(({id,label,look})=>
    '<button data-character="'+id+'" aria-pressed="false" title="'+label+' · '+look+'" aria-label="'+label+' · '+look+'"><img alt=""><strong>'+label+'</strong><span aria-hidden="true">✓</span></button>').join(''));
  for(const {label,look,credit} of cast){
    const file='Readme-'+credit+'.txt';
    const credits=(await read(dir+file)).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
    template=template.replace('<!-- NOTICES -->',()=>'<details name="guide"><summary>'+label+' · '+look+' · 模型署名与原版说明</summary><p>仅供本地使用，请勿二次配布。</p><pre style="white-space:pre-wrap;overflow-wrap:anywhere;font:inherit">'+credits+'</pre></details><!-- NOTICES -->');
  }
}else{
  template=template.replace('/* POSTCARD */',postcard).replace(/ <section id="characterPicker"[\s\S]*?<\/section>/,'');
}
const license = await read('node_modules/three/LICENSE');
export async function bundle(desktop,map=null,output=null) {
  const route=JSON.stringify(map);
  const id=createHash('sha256').update(route).digest('hex').slice(0,20);
  const js = await build({
    entryPoints:['src/main.js'],bundle:true,platform:'browser',target:'es2020',
    format:'iife',minify:true,write:false,legalComments:'none',
    define:{__ROUTE_DATA__:route,__ROUTE_ID__:JSON.stringify(id),__PLAYER_BADGES__:JSON.stringify(badges),__ASSETS__:JSON.stringify(refs),__WINDOWS_APP__:JSON.stringify(desktop)}
  });
  const html = template
    .replace('/* STYLE */',()=>css)
    .replace('/* CROUCH */',desktop?'点按 Ctrl 或 C 切换蹲姿，长按可临时蹲下。可以按住 Ctrl 和 W 蹲走。':'点按 C 切换蹲姿，长按 C 临时蹲下。前进时用 C + W，避免 Ctrl + W 关闭标签页。')
    .replace('/* GAME */',()=>js.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'))
    +'\n<!-- Three.js\n'+license+'-->\n';
  const file = desktop?'dist/desktop.html':'dist/index.html';
  if(output)return writeFile(output,html,{flag:'wx'});
  await writeFile(file,html);
  console.log('Built offline game',file);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
await mkdir('dist',{recursive:true});
await bundle(false);
if(process.argv.includes('--windows'))await bundle(true);
}
