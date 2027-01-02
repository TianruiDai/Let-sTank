// Run from a staged build folder after node build.mjs --windows. No QA hooks ship.
import {readFileSync as read,writeFileSync as write} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const {build}=createRequire(resolve('build.mjs'))('esbuild');
const page=read('dist/desktop.html','utf8');
const blocks=[...page.matchAll(/<script type="application\/octet-stream" id="mesh-(\w+)">(.*?)<\/script>/g)];
if(!blocks.length)throw Error('No game models in staged build');
const js=await build({stdin:{contents:read(new URL('views.js',import.meta.url),'utf8'),resolveDir:process.cwd()},bundle:true,write:false,
  define:{__ASSETS__:JSON.stringify(Object.fromEntries(blocks.map(a=>[a[1],'#mesh-'+a[1]]))),
    __LINER__:read('../../art/rainbird07/liner.json','utf8'),__PLAYER_BADGES__:'null',__WINDOWS_APP__:'false'}});
write('dist/review.html','<!doctype html><body style="margin:0"><canvas></canvas>'+blocks.map(a=>a[0]).join('')+'<script>'+js.outputFiles[0].text+'</script></body>');
