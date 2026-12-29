// Publish selected GLBs only. Never overwrite .blend masters when rebuilding.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
const names=['hands','crew','guns','sherman','cabin','opposition','oasis'];
const args=process.argv.slice(2);
await mkdir(new URL('../runtime/',import.meta.url),{recursive:true});
for(const key of args.length?args:names){
  if(!names.includes(key))throw Error('unknown model '+key);
  const raw=await readFile(new URL('../generated/'+key+'.glb',import.meta.url));
  if(raw.readUInt32LE(0)!==0x46546c67||raw.readUInt32LE(4)!==2||raw.readUInt32LE(8)!==raw.length)
    throw Error('invalid GLB 2.0 container '+key);
  const packed=gzipSync(raw,{level:9});
  await writeFile(new URL('../runtime/'+key+'.glb.gz',import.meta.url),packed);
  console.log(key,raw.length,'->',packed.length);
}
