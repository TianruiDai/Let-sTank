import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Group,Matrix4,Raycaster,Vector3,DoubleSide,Texture,Mesh,BoxGeometry,MeshBasicMaterial} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {breachLayer} from './src/breachMesh.js';
import {createRange,strike} from './src/range.js';
import {fragments,flight} from './src/collapse.js';
import {shell} from './src/destruction.js';

function scene(kind){
  const r=createRange(true,false,true),o=r.objects.find(obj=>obj.kind===kind);
  const xyz=(x,y,z)=>({x:o.x+o.c*x+o.sn*z,y,z:o.z+o.c*z-o.sn*x});
  const hit=(x,y,type)=>strike(r,{object:o},xyz(x,y,o.d/2),type);
  const actors=r.objects.map(()=>({base:new Group()}));
  const root=new Group(),draw=breachLayer(root);
  return {r,o,xyz,hit,draw,root,actors};
}

test('localized shots release only lost courses and vary the delay, direction and spin of falling stone',()=>{
  const {o,r,hit}=scene('house');
  const before=shell(true);
  hit(.1,.91,'AP');
  const a=fragments(o,before,r.events);
  assert.ok(a.length>12&&a.length<120);
  assert.deepEqual(a,fragments(o,before,r.events));
  assert.equal(fragments(o,o.boxes,r.events).length,0);
  assert.ok(a.every(f=>f.localZ>1.8&&Math.abs(f.localX)<1.96));
  assert.ok(new Set(a.map(f=>f.tint)).size>2);
  assert.ok(Math.max(...a.map(f=>f.delay))>.12);
  const n=a.map(f=>f.vx*o.sn+f.vz*o.c);
  assert.ok(n.some(x=>x<0)&&n.some(x=>x>0));
  for(const f of a){
    const u=flight(f,0),mid=flight(f,f.delay+.08),ground=flight(f,f.delay+f.hit),bounce=flight(f,f.delay+f.hit+f.hop*.5),end=flight(f,4);
    assert.notEqual(u.spin,mid.spin);
    assert.ok(Math.abs(ground.y-f.floor)<1e-5);
    assert.ok(bounce.y>ground.y);
    assert.deepEqual(end,flight(f,8));
    assert.ok(end.y<.25&&end.y>=0&&Number.isFinite(end.x+end.z));
    assert.ok(Math.hypot(end.x-u.x,end.z-u.z)<4.2);
  }
});

test('real street shell retains original window geometry, material and flip on both sides of a cut, then restores',async()=>{
  const bytes=readFileSync(new URL('./src/FrontRuins.glb',import.meta.url));
  const {scene:models}=await new GLTFLoader().register(()=>({name:"test-textures",loadTexture:()=>Promise.resolve(new Texture())})).parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  for(const [kind,name,flip] of [['house','ruin_d',true],['house','ruin_a',false],['wall','broken_wall',false]]){
    const {r,o,hit,draw,root,actors}=scene(kind),actor=actors[o.index];
    const body=actor.body=models.getObjectByName(name).clone(),raw=body.geometry,mat=body.material;
    if(flip)body.rotation.y=Math.PI;
    actor.base.add(body);draw(r,actors,0);
    hit(0,.85,'AP');draw(r,actors,.01);
    assert.equal(actor.base.visible,true);
    assert.notEqual(body.geometry,raw);assert.equal(body.material,mat);
    assert.ok(body.geometry.attributes.position.count>120);
    assert.ok(body.geometry.attributes.color);
    body.updateMatrixWorld();mat.side=DoubleSide;
    const ray=x=>new Raycaster(new Vector3(x,.75,4),new Vector3(0,0,-1),0,4).intersectObject(body);
    assert.equal(ray(0).length,0);
    assert.ok(ray(kind==='wall'?1.37:2.63).length>0);
    draw(createRange(true,false,true),actors,0);
    assert.equal(body.geometry,raw);assert.equal(actor.base.visible,true);
    assert.equal(root.getObjectByName('masonry.debris').count,0);
  }
});

test('collapse is frame independent, settles without fresh uploads, bounded on destruction and cleared on reset',()=>{
  const {r,o,hit,draw,root,actors}=scene('wall');
  draw(r,actors,0);hit(0,1,'HE');draw(r,actors,1);
  const debris=root.getObjectByName('masonry.debris');
  assert.ok(debris.count>0);
  const m=new Matrix4();debris.getMatrixAt(0,m);
  const first=m.clone();draw(r,actors,1.52);debris.getMatrixAt(0,m);
  assert.notDeepEqual(first,m);
  draw(r,actors,5);const v=debris.instanceMatrix.version;
  draw(r,actors,7);assert.equal(debris.instanceMatrix.version,v);
  for(const b of r.objects)if(['wall','house'].includes(b.kind)&&b.hp){
    strike(r,{object:b},{x:b.x,y:.88,z:b.z+b.d*.5},'HE');
  }
  draw(r,actors,10);assert.ok(debris.count<=2048&&debris.count<=debris.instanceMatrix.count);
  draw(r,actors,14);assert.ok([...debris.instanceMatrix.array].every(Number.isFinite));
  draw(createRange(true,false,true),actors,0);
  assert.equal(debris.count,0);
});

test('a supported upper floor spans a narrow hit, then loses that span after the roof breaks',()=>{
  const {r,o,hit,draw,actors}=scene('house'),actor=actors[o.index];
  const body=actor.body=new Mesh(new BoxGeometry(6,8,5).translate(0,4,0),new MeshBasicMaterial({side:DoubleSide}));
  actor.base.add(body);draw(r,actors,0);
  hit(0,.85,'AP');draw(r,actors,.01);
  const ray=y=>new Raycaster(new Vector3(0,y,4),new Vector3(0,0,-1),0,4).intersectObject(body);
  assert.equal(ray(1).length,0);
  assert.ok(ray(5).length);
  strike(r,{object:o},{x:o.x-o.sn*2.5,y:.85,z:o.z-o.c*2.5},'AP');draw(r,actors,.8);
  assert.equal(ray(5).length,0);
});

test('terminal attrition removes even an intact street shell using the same debris path',()=>{
  const {o,r,hit}=scene('house');o.hp=1;
  hit(.2,1.5,'mg');assert.equal(o.hp,0);
  assert.ok(o.breakage&&!o.breakage.roof);
  assert.deepEqual(o.boxes,[]);
  assert.ok(r.events.some(e=>e.kind==='brick'));
});

test('debris contact shadows follow the same transforms and clear on reset',()=>{
  const {r,hit,draw,root,actors}=scene('wall');
  draw(r,actors,0);hit(0,.91,'AP');draw(r,actors,1);
  const batch=root.getObjectByName('masonry.debris'),shadow=batch.getObjectByName('debris.contact');
  assert.ok(shadow&&batch.visible);
  assert.equal(shadow.instanceMatrix,batch.instanceMatrix);
  assert.equal(shadow.count,batch.count);
  assert.equal(shadow.material.depthWrite,false);
  draw(createRange(true,false,true),actors,0);
  assert.equal(batch.visible,false);
  assert.equal(shadow.count,0);
});
