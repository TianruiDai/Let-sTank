import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
const read = path => readFile(path,'utf8');
const js = await build({entryPoints:['src/main.js'],bundle:true,platform:'browser',target:'es2020',format:'iife',minify:true,write:false,legalComments:'none'});
const readCss = await read("src/style.css");
const html = (await read('src/index.html'))
  .replace('/* STYLE */',()=>readCss)
  .replace('/* GAME */',()=>js.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'));
const license=await read('node_modules/three/LICENSE');
await mkdir('dist',{recursive:true});
await writeFile('dist/index.html',html+'\n<!-- Three.js\n'+license+'-->\n');
console.log('Built offline game dist/index.html');
