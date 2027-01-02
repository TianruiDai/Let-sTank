const {chromium}=require('playwright'),path=require('path'),fs=require('fs');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.BROWSER||undefined,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--ignore-gpu-blocklist','--disable-dev-shm-usage']});
 try{
 const p=await b.newPage({viewport:{width:1152,height:648}});
 let failure=false;
 p.on("pageerror",e=>{failure=true;console.log('ERROR',e.stack?.slice(0,480));});
 p.on("console",m=>{if(m.type()==='error')failure=true;console.log(m.type(),m.text().slice(0,550));});
 await p.goto('file://'+path.resolve('dist/review.html'),{timeout:120000});
 await p.waitForFunction(()=>window.snap,undefined,{timeout:60000});
 for(const id of process.argv.slice(2)){
   const uri=await p.evaluate(i=>window.snap(i),id);
   if(failure||!uri.startsWith('data:image/jpeg'))throw Error('Invalid render '+id);
   fs.writeFileSync((process.env.PREFIX||'dist/view')+'-'+id+'.jpg',Buffer.from(uri.split(',')[1],'base64'));
 }
 }finally{await b.close();}
})().catch(e=>{console.error(String(e).slice(0,650));process.exitCode=1;});
