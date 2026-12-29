// JSON Schema 2020-12. inspect implements the subset used here.
const num=(minimum,maximum,type='number')=>({type,minimum,maximum});
const list=(items,minItems=0,maxItems=4096)=>({type:'array',items,minItems,maxItems});
const obj=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const choice=(...values)=>({enum:values});
const id={type:'string',pattern:'^[a-z][a-z0-9._-]{0,63}$'};
const label={type:'string',minLength:1,maxLength:100};
const pos=list(num(-100000,100000),2,2);
const yaw={type:'number',minimum:0,exclusiveMaximum:360};
export const schema={
  $schema:'https://json-schema.org/draft/2020-12/schema',
  ...obj({
    version:{const:3},id,title:label,
    grid:obj({northWest:pos,step:num(1,100,'integer'),cols:num(2,2049,'integer'),rows:num(2,2049,'integer'),
      heightsDm:list(num(-10000,30000,'integer'),4,2049**2)}),
    spawn:obj({at:pos,yaw}),exit:pos,
    assets:list(obj({id,kind:choice('building','vegetation','prop','vehicle')}),0,512),
    objects:list(obj({id,asset:id,at:pos,yaw}),0,50000),
    roads:list(obj({id,width:num(1,100),points:list(pos,2,8192)}),1,128),
    areas:list(obj({id,kind:choice('camp','village','forest','ruins','depot'),at:pos,radius:num(1,5000)})),
    triggers:list(obj({id,event:choice('enter','interact','park'),at:pos,radius:num(.5,500),once:{type:'boolean'}})),
    tasks:list(obj({id,title:label,trigger:id,optional:{type:'boolean'}}),1)
  })
};

export function inspect(v,s=schema,path='$',issues=[]){
  const bad=msg=>{if(issues.length<32)issues.push(path+': '+msg)};
  if('const' in s && v!==s.const)bad('expected '+s.const);
  if(s.enum&&!s.enum.includes(v))bad('expected '+s.enum.join('|'));
  if(s.type==='object'){
    if(!v||typeof v!=='object'||Array.isArray(v))bad('object required');
    else{
      for(const k of Object.keys(v))if(!Object.hasOwn(s.properties,k))bad('unknown '+k);
      for(const k of s.required)inspect(v[k],s.properties[k],path+'.'+k,issues);
    }
  }else if(s.type==='array'){
    if(!Array.isArray(v)||v.length<s.minItems||v.length>s.maxItems)bad('array length '+s.minItems+'..'+s.maxItems);
    else for(let i=0;i<v.length&&issues.length<32;i++)inspect(v[i],s.items,path+'['+i+']',issues);
  }else if(s.type==='string'){
    if(typeof v!=='string'||(s.pattern&&!new RegExp(s.pattern).test(v))||
        (s.minLength&&(!v.trim()||[...v].length>s.maxLength)))bad('invalid string');
  }else if(s.type==='boolean'){
    if(typeof v!=='boolean')bad('boolean required');
  }else if(s.type){
    if(!Number.isFinite(v)||(s.type==='integer'&&!Number.isInteger(v))||
        v<s.minimum||v>s.maximum||v>=s.exclusiveMaximum)bad('invalid '+s.type);
  }
  return issues;
}
