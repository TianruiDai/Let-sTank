// Surface codes travel in the alpha of the opaque vertex paint. Keeping UVs
// implicit and sampling in joint space preserves the same finish through LOD.
import * as T from 'three';
let weave;
function textiles(){
  if(weave)return weave;
  const n=256,pixels=new Uint8Array(n*n*4);
  let seed=76171;
  const noise=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)-.5;
  const random=Float32Array.from({length:n*n},noise);
  const blend=(a,b,t)=>a+(b-a)*t;
  function field(x,y,period){
    const tx=Math.floor(x/period),ty=Math.floor(y/period);
    const dx=x/period-tx,dy=y/period-ty;
    const u=dx*dx*(3-2*dx),v=dy*dy*(3-2*dy);
    const get=(i,j)=>random[(i*period%n)+(j*period%n)*n];
    return blend(blend(get(tx,ty),get(tx+1,ty),u),blend(get(tx,ty+1),get(tx+1,ty+1),u),v);
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=4*(y*n+x),t=(x+y)%9;
    const mottle=.48*field(x,y,64)+.29*field(x,y,32)+.23*field(x,y,16)+.16*field(x,y,8)+.08*field(x,y,4);
    pixels[i]=126+noise()*87+((x%3)?-11:22)+(t<3?37:-18);
    pixels[i+1]=120+noise()*209;
    pixels[i+2]=125+noise()*61+90*field(x,y*4,8)+82*field(x,y*9,16);
    pixels[i+3]=Math.min(255,Math.max(0,128+237*mottle));
  }
  // Oxidation scratches, attenuated by mipmaps on distant figures.
  for(let i=0;i<182;i++){
    let x=(noise()+.5)*n,y=(noise()+.5)*n;
    const slope=noise()*(i%6?.38:2),len=3+30*(noise()+.5)**2;
    for(let j=0;j<len;j++,x++,y+=slope){
      const index=4*((Math.floor(x)&255)+n*(Math.floor(y)&255))+2;
      pixels[index]=Math.min(255,pixels[index]+Math.sin(j*Math.PI/len)*(68+noise()*41));
    }
  }
  weave=new T.DataTexture(pixels,n,n);
  weave.wrapS=weave.wrapT=T.RepeatWrapping;
  weave.generateMipmaps=true;weave.minFilter=T.LinearMipmapLinearFilter;
  weave.magFilter=T.LinearFilter;weave.needsUpdate=true;
  return weave;
}
// Seamless, prefiltered ripstop print. Each texel stores pigment weights
// rather than a final colour, so fabric shadows and team hues survive.
let print;
function fieldPrint(){
  if(print)return print;
  const n=512,mask=n-1,pixels=new Uint8Array(n*n*4);
  let seed=60811;
  const random=Float32Array.from({length:n*n},()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)-.5);
  const sample=(x,y)=>random[(x&mask)+n*(y&mask)];
  const field=(x,y,r)=>{
    let i=Math.floor(x/r),j=Math.floor(y/r);
    const u=x/r-i,v=y/r-j,a=u*u*(3-2*u),b=v*v*(3-2*v);
    i*=r;j*=r;
    return (1-b)*((1-a)*sample(i,j)+a*sample(i+r,j))+b*((1-a)*sample(i,j+r)+a*sample(i+r,j+r));
  };
  const pigment=(v)=>Math.round(255*Math.min(1,Math.max(0,.5+v*27)));
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=4*(y*n+x);
    const dx=x+24*field(x,y,32)+7*field(x+45,y+71,4);
    const dy=y+30*field(x+82,y-35,64)+16*field(x+97,y,16)+5*field(x,y,4);
    const coarse=field(dx,dy,64)+.48*field(dx,dy,32)+.18*field(dx,dy,8);
    const stain=field(dx+59,dy+4,32)+.39*field(dx,dy,16)+.19*field(x+3,y,4);
    const flakes=field(dx+50,dy,8)+.34*field(dx,dy,4)+.17*field(x,y,2);
    const patch=field(x+122,y+11,16)+.46*field(dx+9,dy+13,8)+.35*flakes;
    // Olive substrate, loam, shadow green, small chalk breaks and deep flecks.
    pixels[i]=pigment(stain-.56*coarse-.115);
    pixels[i+1]=pigment(coarse+.2*flakes-.102);
    pixels[i+2]=pigment(patch-.49*coarse-.375);
    pixels[i+3]=pigment(flakes+.33*coarse+.23*patch-.412);
  }
  print=new T.DataTexture(pixels,n,n);
  print.wrapS=print.wrapT=T.RepeatWrapping;
  print.generateMipmaps=true;print.minFilter=T.LinearMipmapLinearFilter;
  print.magFilter=T.LinearFilter;print.needsUpdate=true;
  return print;
}
export function makeFieldMaterial(enemy=false){
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.8,metalness:.045});
  m.onBeforeCompile=shader=>{
    shader.uniforms.opponent={value:enemy?1:0};
    shader.uniforms.fieldDye={value:fieldPrint()};
    shader.uniforms.twill={value:textiles()};
    const vary='varying vec3 kitPosition,kitAxis;\n';
    shader.vertexShader=vary+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      // Sleeve and cuff meshes have unit length and scale to the arm.
      kitPosition=position;
      kitPosition.y*=mix(.31,1.,step(.62,length(modelMatrix[1].xyz)));
      kitAxis=normal;
    `);
    shader.fragmentShader=vary+'uniform float opponent;uniform sampler2D twill,fieldDye;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        float surface=0.;
        #ifdef USE_COLOR_ALPHA
          surface=floor((1.-vColor.a)*32.+.5);
        #endif
        diffuseColor.a=1.;
        vec3 p=kitPosition*6.15, w=kitAxis*kitAxis;
        w*=w;w/=max(dot(w,vec3(1.)),.01);
        vec4 finish=texture2D(twill,p.zy)*w.x+texture2D(twill,p.zx)*w.y+texture2D(twill,p.xy)*w.z;
        bool cloth=surface==0.||surface==7.||surface==9.;
        float grain=(cloth?finish.r:finish.g)-.5;
        float grime=finish.a-.5;
        float warp=texture2D(twill,kitPosition.xy*1.6+kitPosition.z*.86).a-.5;
        float slope=length(fwidth(kitAxis))/max(.0001,length(fwidth(kitPosition)));
        float convex=smoothstep(55.,315.,slope);
        float nick=smoothstep(.69,.93,finish.b);
        // Joint-local projections avoid swimming while the operator turns.
        // Mipmaps remove the fine pigment islands before the far LOD kicks in.
        vec3 uvw=kitPosition*vec3(1.64,2.43,1.64)+opponent*vec3(.37,.21,.33);
        vec4 ink=texture2D(fieldDye,uvw.zy)*w.x+
                 texture2D(fieldDye,uvw.zx)*w.y+
                 texture2D(fieldDye,uvw.xy)*w.z;
        vec3 basePaint=diffuseColor.rgb;
        float olive=(1.-opponent)*(1.-smoothstep(.81,.95,basePaint.b/max(basePaint.g,.00001)));
        float band=1.-smoothstep(1.08,1.45,basePaint.r/max(basePaint.g,.00001));
        // Preserve rank, insignia, arm bands and suede; nylon gets a lighter print.
        // The helmet and rolled rain cape share a waxed, printed fabric.
        // It holds slightly more pigment than the cotton field jacket.
        float printWeight=surface==9.?1.12:surface==0.?1.:surface==7.?.285:surface==8.?.54:0.;
        // Both troops use the same gaiters. Cool their fabric for the
        // opposing uniform, while preserving the red team markings.
        if(cloth){
          float neutral=dot(basePaint,vec3(.24,.68,.08));
          diffuseColor.rgb=mix(basePaint,neutral*vec3(.91,.99,1.04),.84*band*opponent);
        }
        vec3 dye=mix(vec3(.95,.988,1.04),vec3(1.06,1.00,.98),olive);
        dye=mix(dye,mix(vec3(.57,.62,.635),vec3(.86,.644,.545),olive),ink.r);
        dye=mix(dye,mix(vec3(.33,.36,.39),vec3(.36,.449,.405),olive),ink.g);
        dye=mix(dye,mix(vec3(1.52,1.57,1.57),vec3(2.15,1.685,1.57),olive),ink.b);
        dye=mix(dye,vec3(.192,.202,.207),ink.a);
        diffuseColor.rgb*=mix(vec3(1.),dye,band*printWeight);
        float dust=clamp(.28+1.38*warp+.88*grime+convex*.22,0.,1.);
        float rubbed=0.,coarse=0.;
        if(cloth){
          vec2 thread=vec2(dot(p,vec3(1.,.91,.38)),dot(p,vec3(.38,-1.,.69)));
          coarse=texture2D(twill,thread*(surface==7.?.42:.7)).r-.5;
          diffuseColor.rgb*=1.+grain*.58+coarse*.36+grime*.19+warp*.31;
          diffuseColor.rgb+=basePaint*(.41*convex+.18*dust)*vec3(1.,.92,.79);
        }else if(surface==2.||surface==6.||surface==8.){
          float chip=surface==8.?smoothstep(.73,.89,finish.a+warp*.35):0.;
          rubbed=clamp(convex*(.19+.16*grain)+.29*nick+chip*.4,0.,.56);
          vec3 steel=surface==8.?vec3(.109,.108,.091):vec3(.27,.288,.306);
          diffuseColor.rgb=mix(diffuseColor.rgb*(1.+.54*grime+.43*warp+.31*grain),steel,rubbed);
        }else{
          diffuseColor.rgb*=1.+grain*.25+.24*grime;
          if(surface==1.){
            float scuff=.57*convex+.43*nick;
            diffuseColor.rgb*=1.+warp*.36+scuff+.19*dust;
            diffuseColor.rgb+=vec3(.034,.022,.016)*scuff*max(0.,grime+.48);
          }
        }
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        if(surface==9.)roughnessFactor=.71+.12*grime-.165*convex;
        else if(surface==4.)roughnessFactor=.12+.078*grime+.05*nick;
        else if(surface==1.)roughnessFactor=.51+.135*grain+.14*dust-.13*convex;
        else if(surface==6.||surface==2.)roughnessFactor=.47-.22*rubbed+.14*grime;
        else if(surface==8.)roughnessFactor=.66-.22*rubbed+.17*grime;
        else if(cloth)roughnessFactor=.88+.19*grime;
        else roughnessFactor=.63+.12*warp;
        roughnessFactor=clamp(roughnessFactor+.14*grain,.085,.97);
      `)
      .replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        if(surface==2.||surface==6.)metalnessFactor=.44;
        else if(surface==8.)metalnessFactor=.128+rubbed*.34;
      `)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        // Derive the weave's surface gradient from the anchored pattern.
        // A camera-relative tangent would flip near a shoulder or the crown.
        // Use screen derivatives before branching to keep edge samples valid.
        float height=grain+.34*coarse+.18*grime-.21*nick;
        vec3 dxKit=dFdx(-vViewPosition),dyKit=dFdy(-vViewPosition);
        vec3 txKit=cross(dyKit,normal),tyKit=cross(normal,dxKit);
        float areaKit=dot(dxKit,txKit);
        vec3 slopeKit=txKit*dFdx(height)+tyKit*dFdy(height);
        float relief=surface==4.?0.:cloth?.00042:surface==1.?.00031:.00014;
        slopeKit*=sign(areaKit)*relief/max(1.e-9,abs(areaKit));
        normal=normalize(normal-slopeKit/max(1.,length(slopeKit)*4.2));
      `)
      .replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        float fres=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),3.);
        if(surface==4.){
          vec3 reflected=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
          float rim=reflected.y+.064*warp+.037*sin(reflected.x*14.)+.063*grime;
          float sky=smoothstep(-.055,.075,rim);
          float gleam=pow(max(0.,dot(reflected,normalize(vec3(-.43,.51,.78)))),23.);
          float glint=exp(-115.*abs(rim-.02))*.065+exp(-27.*abs(rim-.1))*.028;
          totalEmissiveRadiance+=vec3(.54,.67,.78)*(.062*sky+.18*fres+.205*gleam+glint)
             +vec3(.05,.07,.078)*nick*.17;
        }else if(surface==6.||surface==2.){
          totalEmissiveRadiance+=vec3(.031,.038,.043)*fres*(.4+rubbed);
        }else if(cloth){
          totalEmissiveRadiance+=diffuseColor.rgb*fres*.23;
        }
      `);
  };
  return m;
}
