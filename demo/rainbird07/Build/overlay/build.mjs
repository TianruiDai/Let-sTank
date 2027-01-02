import {fieldPalette} from './fieldTheme.mjs';
import {gzipSync} from 'node:zlib';
import {cast,handId,artPrefix} from './src/cast.js';
import { build } from 'esbuild';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
const read = path => readFile(path,'utf8');
const escapeStyle=await read('src/escapeChart.css')+'\n'+await read('src/northMenu.css')+'\n'+await read('src/crewField05.css')+'\n'+await read('src/lobby05.css')+'\n'+(await read('src/goose.css')).replace('/* QUAY */',(await readFile('src/quay.svg')).toString('base64'))
    +'\n'+await read('src/gooseMenu.css')+'\n'+await read('src/gooseHud.css')+'\n'+await read('src/bench.css');
// Explicit opt-in keeps evaluation-only art out of normal releases.
const local=process.argv.includes('--local'),dir='../../art/local/';
const assets={};
const source=process.env.RAINBIRD_ART||'../../art/runtime/rainbird07/';
if(!source.endsWith('/'))throw Error('Expected a directory ending in /');
for(const file of (await readdir(source)).sort()){
  if(file.endsWith('.glb.gz'))assets[file.slice(0,-7)]=(await readFile(source+file)).toString('base64');
}
if(Object.keys(assets).sort().join()!=='cabin,crew,guns,hands,items,oasis,opposition,sherman') throw Error('Check Rainbird model set');
assets.street=(await readFile('../../art/runtime/bellfoundry/street.glb.gz')).toString('base64');
for(const [name,file] of Object.entries({sherman:'FieldTank',opposition:'FieldEnemy',crew:'fieldCrew',hands:'ForgeHands'}))
  assets[name]=(await readFile('src/'+file+'.glb.gz')).toString('base64');
assets.guns=(await readFile('../../art/runtime/frontline/guns.glb.gz')).toString('base64');
assets.ruins=gzipSync(await readFile('src/FrontRuins.glb')).toString('base64');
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
const css = fieldPalette(await read('src/style.css')+'\n'+await read('src/crew-ui.css')+'\n'+await read('src/optic.css')+'\n'+await read('src/hud.css')+'\n'+await read('src/menu.css')+'\n'+await read('src/field.css')+'\n'+await read('src/cockpit.css')+'\n'+await read('src/street.css'))+'\n'+await read('src/fieldTheme.css');
const pauseMark=(await readFile('src/crewMark.svg')).toString('base64');
let template=(await read('src/index.html')).replace('/* POSTCARD */',pauseMark).replace('<!-- MODELS -->',()=>blocks);
if(local){
  template=template.replace('V 0.22.0','V 0.22.0　·　本地版');
  template=template.replace('<!-- CAST -->',cast.map(({id,label,look})=>
    '<button data-character="'+id+'" aria-pressed="false" title="'+label+' · '+look+'" aria-label="'+label+' · '+look+'"><img alt=""><strong>'+label+'</strong><span aria-hidden="true">✓</span></button>').join(''));
  for(const {label,look,credit} of cast){
    const file='Readme-'+credit+'.txt';
    const credits=(await read(dir+file)).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
    template=template.replace('<!-- NOTICES -->',()=>'<details name="guide"><summary>'+label+' · '+look+' · 模型署名与原版说明</summary><p>仅供本地使用，请勿二次配布。</p><pre style="white-space:pre-wrap;overflow-wrap:anywhere;font:inherit">'+credits+'</pre></details><!-- NOTICES -->');
  }
}else{
  template=template.replace(/ <section id="characterPicker"[\s\S]*?<\/section>/,'');
}
const license = await read('node_modules/three/LICENSE');
await mkdir('dist',{recursive:true});

async function bundle(desktop) {
  const js = await build({
    entryPoints:['src/main.js'],bundle:true,platform:'browser',target:'es2020',
    format:'iife',minify:true,write:false,legalComments:'none',
    define:{__ORDNANCE__:JSON.stringify((await readFile('src/ordnance05.wav')).subarray(44).toString('base64')),__LINER__:await read(process.env.RAINBIRD_LINER||source+'../../rainbird07/liner.json'),__PLAYER_BADGES__:JSON.stringify(badges),__ASSETS__:JSON.stringify(refs),__WINDOWS_APP__:JSON.stringify(desktop)}
  });
  const html = template
    .replace('/* AVATAR */',(await readFile('windows/rainbird.png')).toString('base64'))
    .replace('/* STYLE */',()=>css+escapeStyle)
    .replace('/* GAME */',()=>js.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'))
    +'\n<!-- Three.js\n'+license+'-->\n';
  const file = desktop?'dist/desktop.html':'dist/index.html';
  await writeFile(file,html);
  console.log('Built offline game',file);
}
if(!process.argv.includes('--windows'))await bundle(false);
if(process.argv.includes('--windows'))await bundle(true);
