import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,dirname,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {apiVersion,assets,check,edit,preset,maxBytes} from './map-api.mjs';
const root=dirname(fileURLToPath(import.meta.url));
const [cmd,...args]=process.argv.slice(2);
const help=['new OUT.json [OPS.json]','edit IN.json OPS.json OUT.json','check IN.json','assets','build IN.json OUT.html'];
async function read(path){
  const data=await readFile(path);
  if(data.length>maxBytes)throw Error(path+' exceeds 512000 bytes');
  return JSON.parse(data.toString().replace(/^\uFEFF/,''));
}
async function run(){
  if(!cmd||cmd==='help'||cmd==='--help')return {apiVersion,commands:help};
  if(cmd==='assets'&&!args.length)return {apiVersion,units:'m',assets:assets()};
  if(!({new:[1,2],edit:[3],check:[1],build:[2]})[cmd]?.includes(args.length))throw Error(help.join(' | '));
  const m=cmd==='new'?preset():await read(args[0]);
  const report=check(m);
  if(!report.ok||cmd==='check')return report;
  const out=resolve(args[cmd==='new'?0:cmd==='edit'?2:1]);
  if(extname(out).toLowerCase()!==(cmd==='build'?'.html':'.json'))throw Error('Incorrect output extension');
  const data=cmd==='edit'||cmd==='new'&&args[1]?edit(m,await read(args[1])):m;
  await mkdir(dirname(out),{recursive:true});
  if(cmd==='build'){
    process.chdir(root);
    const {bundle}=await import('./build.mjs');
    await bundle(false,data,out);
  }else await writeFile(out,JSON.stringify(data),{flag:'wx'});
  return {...check(data),output:out};
}
try{
  const result=await run();
  console.log(JSON.stringify(result,null,2));
  if(result.ok===false)process.exitCode=1;
}catch(e){
  console.log(JSON.stringify(e.report??{ok:false,errors:[e.message]}));process.exitCode=1;
}
