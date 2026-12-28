import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
const read = path => readFile(path,'utf8');
const css = await read('src/style.css');
const template = await read('src/index.html');
const license = await read('node_modules/three/LICENSE');
await mkdir('dist',{recursive:true});

async function bundle(desktop) {
  const js = await build({
    entryPoints:['src/main.js'],bundle:true,platform:'browser',target:'es2020',
    format:'iife',minify:true,write:false,legalComments:'none',
    define:{__WINDOWS_APP__:JSON.stringify(desktop)}
  });
  const html = template
    .replace('/* STYLE */',()=>css)
    .replace('/* CROUCH */',desktop?'点按 Ctrl 或 C 切换蹲姿，长按可临时蹲下。可以按住 Ctrl 和 W 蹲走。':'点按 C 切换蹲姿，长按 C 临时蹲下。前进时用 C + W，避免 Ctrl + W 关闭标签页。')
    .replace('/* GAME */',()=>js.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'))
    +'\n<!-- Three.js\n'+license+'-->\n';
  if(desktop && Buffer.byteLength(html,'utf16le')>=2*1024*1024)
    throw Error('Desktop game exceeds the WebView2 NavigateToString limit');
  const file = desktop?'dist/desktop.html':'dist/index.html';
  await writeFile(file,html);
  console.log('Built offline game',file);
}
await bundle(false);
if(process.argv.includes('--windows'))await bundle(true);
