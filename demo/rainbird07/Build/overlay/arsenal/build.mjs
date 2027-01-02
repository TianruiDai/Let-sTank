// Run in the staged Rainbird desktop project, after the overlay and npm ci.
// The catalogue uses the same gun meshes, optics and bench as the player.
import {build} from 'esbuild';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const stage=new URL('../',import.meta.url);
const read=path=>readFile(new URL(path,stage),'utf8');
const css=(await read('src/optic.css')).replaceAll('vmin','cqmin')+'\n'+await read('src/bench.css');
const guns=await readFile(new URL('../../art/runtime/frontline/guns.glb.gz',stage),'base64');
const app=await build({
  absWorkingDir:fileURLToPath(stage),
  entryPoints:['arsenal/view.js'],bundle:true,format:'iife',platform:'browser',
  minify:true,target:'es2020',charset:'utf8',write:false,legalComments:'inline',
  define:{__ASSETS__:JSON.stringify({guns:'#arsenalGuns'})}
});
const license=await read('node_modules/three/LICENSE');
const js=app.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
const html=(await read('arsenal/template.html'))
  .replace('/* STYLES */',()=>css)
  .replace('<!-- GUNS -->',()=>'<script type="application/octet-stream" id="arsenalGuns">'+guns+'</script>')
  .replace('/* BUNDLE */',()=>'/*!\n'+license+'\n*/\n'+js);
await mkdir(new URL('dist/',stage),{recursive:true});
await writeFile(new URL('dist/Arsenal.html',stage),html);
console.log('Built offline catalogue dist/Arsenal.html');
