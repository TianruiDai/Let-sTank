import {readFileSync,statSync,writeFileSync} from 'node:fs';
import {schema} from './format.mjs';
import {migrate} from './legacy.mjs';
import {market} from './demo.mjs';
import {edit,check,validated,unityPoint} from './world.mjs';

const limit=48*1024*1024;
function read(file){
  if(statSync(file).size>limit)throw Error('input >48 MiB');
  return JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''));
}
function main([op,...args]){
  if(op==='schema'&&!args.length)return schema;
  if(op==='check'&&args.length===1)return check(read(args[0]));
  if(op==='sample'&&args.length===3){
    const p=args.slice(1).map(Number);
    return {ok:true,xyz:unityPoint(validated(read(args[0])),p)};
  }
  let map;
  if(op==='demo'&&args.length===1)map=market();
  else if(op==='edit'&&args.length===3)map=edit(read(args[0]),read(args[1]));
  else if(op==='migrate'&&args.length===3)map=migrate(read(args[0]),args[1]);
  else throw Error('schema | check file | sample file east north | demo out | edit file actions out | migrate file id out');
  const output=args.at(-1),data=JSON.stringify(map)+'\n';
  if(Buffer.byteLength(data)>limit)throw Error('output >48 MiB');
  writeFileSync(output,data,{flag:'wx'});
  return {...check(map),output};
}
try{
  const result=main(process.argv.slice(2));
  console.log(JSON.stringify(result));
  if(result.ok===false)process.exitCode=1;
}catch(e){
  console.log(JSON.stringify({ok:false,errors:[e.message]}));
  process.exitCode=1;
}
