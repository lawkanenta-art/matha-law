import * as T from 'three';import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {buildLevel,regionAt,NAMES,RH} from './level.js';import {Sound} from './audio.js';import {Enemy} from './enemy.js';import {makeHush,dollGeometry} from './hush.js';import LINES from './lines.json';
const $=i=>document.getElementById(i),clamp=T.MathUtils.clamp,lerp=T.MathUtils.lerp,PI=Math.PI;
const cfg=Object.assign({q:1,sens:1,vol:.9,inv:0,br:1},JSON.parse(localStorage.getItem('hb')||'{}'));const saveCfg=()=>localStorage.setItem('hb',JSON.stringify(cfg));
const S=new Sound();S.vol=cfg.vol;
const keys={},stick={x:0,y:0,id:null},lookD={x:0,y:0};
const P={x:18,z:28.3,y:1.62,yaw:0,pitch:0,vx:0,vz:0,light:true,crouch:false,run:false,stam:100,hp:100,hidden:null,caughtHiding:false,hx:0,hz:0,bob:0,roll:0,stepS:1,sp:0};
// story progress (everything that is saved)
const NEW=()=>({winder:0,n:0,gate:0,belt:0,moon:0,star:0,cloud:0,chest:0,lid:0,door:0,tapes:[],seen:{},awake:0});let K=NEW();
const G={P,S,L:null,playing:false,time:0,mode:'load',shakeV:0,zw:0,heart:0};window.__g=G;
G.shake=v=>{G.shakeV=Math.min(1.2,G.shakeV+v)};
const canvas=$('c');let R;
try{R=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',stencil:false})}catch(e){$('ltxt').textContent='This device does not support WebGL 2. Please update "Android System WebView" in the Play Store.';throw e}
R.outputColorSpace=T.LinearSRGBColorSpace;R.toneMapping=T.NoToneMapping;R.shadowMap.enabled=true;R.shadowMap.type=T.PCFShadowMap;R.info.autoReset=false;
const scene=new T.Scene();scene.background=new T.Color(0x010203);scene.fog=new T.FogExp2(0x030405,.045);
const cam=new T.PerspectiveCamera(72,2,.05,45);cam.rotation.order='YXZ';scene.add(cam);
// ---- lights
scene.add(new T.HemisphereLight(0x8fa6c0,0x3a3228,.2));
const flash=new T.SpotLight(0xfff0d8,0,28,.66,.6,2);flash.castShadow=true;flash.shadow.camera.near=.12;flash.shadow.camera.far=22;flash.shadow.bias=-.0006;flash.shadow.normalBias=.02;scene.add(flash,flash.target);
{const c=document.createElement('canvas');c.width=c.height=256;const q=c.getContext('2d');const g=q.createRadialGradient(128,128,0,128,128,128);for(const[a,b]of[[0,255],[.18,250],[.3,175],[.36,205],[.5,135],[.72,92],[.9,50],[1,0]])g.addColorStop(a,`rgb(${b},${b},${b})`);q.fillStyle=g;q.fillRect(0,0,256,256);q.globalAlpha=.07;q.strokeStyle='#000';for(let i=0;i<7;i++){q.lineWidth=2+i%3*3;q.beginPath();q.arc(128+Math.sin(i*2)*5,128+Math.cos(i*3)*5,16+i*15,0,7);q.stroke()}const t=new T.CanvasTexture(c);flash.map=t}
const bounce=new T.PointLight(0xffe6c8,0,6,2);scene.add(bounce);
const pts=[0,1].map(()=>{const l=new T.PointLight(0xffd9a8,0,8.5,1.7);scene.add(l);return l});

// ---- first-person hands: drawn in their own pass so they never clip into walls
const vs=new T.Scene(),vcam=new T.PerspectiveCamera(50,2,.02,4),vk=new T.DirectionalLight(0xfff0dc,1),vh=new T.HemisphereLight(0x9fb4c8,0x3a2c20,.5);vk.position.set(-.6,1.1,.5);vs.add(vk,vh);
const VR=new T.Group(),VL=new T.Group();vs.add(VR,VL);const V={key:null,lamps:[],act:0,walk:0,sx:0,sy:0,spin:0,lift:0};
// ---- post
const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{t:{value:null},time:{value:0},red:{value:0},dark:{value:1},white:{value:0},px:{value:new T.Vector2()},fear:{value:0},ex:{value:1.25}},
 vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
 fragmentShader:`precision highp float;varying vec2 v;uniform sampler2D t;uniform float time,red,dark,white,fear,ex;uniform vec2 px;
 float h(vec2 p){p=fract(p*vec2(443.897,441.423));p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x);}
 vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
 void main(){vec2 d=v-.5;float r=dot(d,d);vec2 u=v+d*r*(-.05+.05*fear);float ca=(.0035+.012*fear)*r*2.;
  vec3 c=vec3(texture2D(t,u+d*ca).r,texture2D(t,u).g,texture2D(t,u-d*ca).b);
  vec3 b=texture2D(t,u+px*vec2(3.,1.)).rgb+texture2D(t,u+px*vec2(-3.,-1.)).rgb+texture2D(t,u+px*vec2(-1.,3.)).rgb+texture2D(t,u+px*vec2(1.,-3.)).rgb;
  c+=max(b*.25-.55,0.)*.35;
  c=aces(c*ex);float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l)*vec3(.9,1.,1.04),c,.95);
  c*=1.-smoothstep(.12,.62,r)*(.75+.2*fear);c=pow(c,vec3(1./2.2));
  float g=h(v*731.+fract(time)*17.)-.5;c+=g*(.055+.05*fear)*(1.-l*.6);
  c=mix(c,vec3(.35,0.,0.)*(.4+l),red*smoothstep(.02,.4,r+red*.14));c=mix(c,vec3(1.),white);gl_FragColor=vec4(c*dark,1.);}`}));quad.frustumCulled=false;
const pScene=new T.Scene();pScene.add(quad);const pCam=new T.Camera(),pu=quad.material.uniforms;let rt,scale=1;
const Q=[{s:.62,sh:512,ms:0,fur:5},{s:.85,sh:1024,ms:2,fur:8},{s:1.15,sh:2048,ms:4,fur:12}];
function resize(){const w=innerWidth,h=innerHeight,q=Q[cfg.q];const dpr=Math.min(devicePixelRatio||1,2)*.75;R.setPixelRatio(Math.min(devicePixelRatio||1,2)*(cfg.q?1:.75));R.setSize(w,h,false);const k=dpr*q.s*scale,W=Math.max(320,w*k|0),H=Math.max(180,h*k|0);rt?.dispose();rt=new T.WebGLRenderTarget(W,H,{type:R.extensions.has('EXT_color_buffer_float')||R.extensions.has('EXT_color_buffer_half_float')?T.HalfFloatType:T.UnsignedByteType,samples:q.ms});pu.t.value=rt.texture;pu.px.value.set(1/W,1/H);cam.aspect=vcam.aspect=w/h;cam.updateProjectionMatrix();vcam.updateProjectionMatrix();if(flash.shadow.mapSize.x!=q.sh){flash.shadow.mapSize.set(q.sh,q.sh);flash.shadow.map?.dispose();flash.shadow.map=null}}
addEventListener('resize',resize);
// ---- dust in the beam
const dustN=420,dg=new T.BufferGeometry();{const a=new Float32Array(dustN*3);for(let i=0;i<a.length;i++)a[i]=Math.random()*7;dg.setAttribute('position',new T.BufferAttribute(a,3))}
const dust=new T.Points(dg,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{o:{value:new T.Vector3()},t:{value:0},lp:{value:flash.position},ld:{value:new T.Vector3()},i:{value:1},s:{value:400}},
 vertexShader:`uniform vec3 o,lp,ld;uniform float t,i,s;varying float a;void main(){vec3 p=position+vec3(sin(t*.11+position.y*3.)*.5,t*-.03+sin(t*.2+position.x*5.)*.1,cos(t*.09+position.x*2.)*.5);p=mod(p-o+3.5,7.)-3.5+o;vec3 d=p-lp;float l=length(d);float c=dot(d/l,ld);a=i*smoothstep(.87,.99,c)*min(1.,.9/(l*l+.35))*(.35+.65*fract(position.x*37.));vec4 m=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=max(1.,s*.0032*(.6+fract(position.z*19.))/-m.z);}`,
 fragmentShader:'varying float a;void main(){vec2 d=gl_PointCoord-.5;float k=smoothstep(.5,.1,length(d));gl_FragColor=vec4(vec3(1.,.93,.8)*a*k*.55,1.);}'}));dust.frustumCulled=false;scene.add(dust);
// ---- loading
let done=0,total=1;const prog=()=>{done++;$('bar').style.width=(100*done/total)+'%'};
const tl=new T.TextureLoader(),gl=new GLTFLoader();
const tex=async(n,srgb)=>{const t=await tl.loadAsync('t/'+n+'.webp');t.wrapS=t.wrapT=T.RepeatWrapping;if(srgb)t.colorSpace=T.SRGBColorSpace;t.anisotropy=Math.min(8,R.capabilities.getMaxAnisotropy());prog();return t};
const bin=async n=>{const b=await(await fetch('m/'+n+'.bin')).arrayBuffer();prog();return b};
function norm(o,{h,w,ry=0}){const g=new T.Group(),i=new T.Group();i.add(o);i.rotation.y=ry;i.updateMatrixWorld(true);let b=new T.Box3().setFromObject(i),z=b.getSize(new T.Vector3());const k=h?h/z.y:w/Math.max(z.x,z.z);i.scale.setScalar(k);i.updateMatrixWorld(true);b=new T.Box3().setFromObject(i);const c=b.getCenter(new T.Vector3());i.position.set(-c.x,-b.min.y,-c.z);g.add(i);return g}
let mats,models={},E1,hush,doll,deyes;
async function load(){
  const sets=['wall','night','brick','plaster','wood','conc','check','metal','rust'],ms=['rig','bed','boxes','cabinet','carousel','conveyor','crate','door','jack','locker','musicbox','press','robot','rocking','shelf','teddy','train'],bs=['hush','doll','handR','handL'],vids=Object.keys(LINES);total=sets.length*3+ms.length+bs.length+vids.length+10;mats={};
  const jobs=[];
  for(const n of sets)jobs.push(Promise.all([tex(n+'_d',1),tex(n+'_n'),tex(n+'_a')]).then(([map,normalMap,a])=>{const me=n=='metal'||n=='rust';mats[n]=new T.MeshStandardMaterial({map,normalMap,roughnessMap:a,metalnessMap:me?a:null,metalness:me?.75:0,roughness:1,vertexColors:true,envMapIntensity:n=='wood'||n=='conc'||n=='check'?.5:.25})}));
  for(const n of['pool','splat','drag'])jobs.push(tex('b_'+n,1).then(map=>{map.wrapS=map.wrapT=T.ClampToEdgeWrapping;mats['b_'+n]=new T.MeshStandardMaterial({map,transparent:true,roughness:n=='pool'?.12:.4,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3})}));
  for(const n of'abcde')jobs.push(tex('po_'+n,1).then(map=>{mats['po_'+n]=new T.MeshStandardMaterial({map,roughness:.8})}));
  jobs.push(tex('paper',1).then(map=>{mats.paper=new T.MeshStandardMaterial({map,roughness:.95,side:T.DoubleSide})}));
  const raw={},bn={};for(const n of ms)jobs.push(gl.loadAsync('m/'+n+'.glb').then(g=>{raw[n]=g;prog()}));for(const n of bs)jobs.push(bin(n).then(b=>{bn[n]=b}));
  jobs.push(S.load(vids,prog));await Promise.all(jobs);
  mats.ceil=mats.plaster.clone();mats.ceil.color.set(0x8d8778);mats.trim=mats.wood.clone();mats.trim.color.set(0x8a6a50);mats.metal.color.set(0xa8b0a4);
  mats.woodp=mats.wood.clone();mats.woodp.color.set(0xd9a070);mats.woodp.roughness=.7;mats.brass=new T.MeshStandardMaterial({color:0xb48a3c,metalness:.85,roughness:.34,vertexColors:true,envMapIntensity:2.2});
  const N=(n,o)=>{models[n]=norm(raw[n].scene,o)};
  N('bed',{w:2.05});N('boxes',{w:1.35});N('cabinet',{h:2});N('carousel',{h:1.75});N('conveyor',{w:2.02});N('crate',{w:1.3});N('jack',{h:.5});N('locker',{h:2.1});N('musicbox',{w:.36});N('press',{h:2.5});N('robot',{h:.5});N('rocking',{w:1.15});N('shelf',{w:2.7});N('teddy',{h:.42});N('train',{w:.58});
  {const d=raw.door.scene,g=new T.Group();d.scale.set(1.5/2.1,2.53/3.46,1.35);g.add(d);models.door=g;d.traverse(m=>{if(m.isMesh)m.material.color.set(0xb0a58c)})}
  for(const n in models)models[n].traverse(m=>{if(m.isMesh){for(const t of[m.material.map,m.material.normalMap])if(t)t.anisotropy=4;if(m.material.isMeshBasicMaterial){const o=m.material;m.material=new T.MeshStandardMaterial({map:o.map,color:o.color,roughness:.7,metalness:.2})}}});
  const es=new T.Scene();es.background=new T.Color(0x0c0c0e);const em=new T.Mesh(new T.BoxGeometry(6,.1,1),new T.MeshBasicMaterial({color:0xb09a7c}));em.position.y=4;es.add(em);const e2=em.clone();e2.position.set(5,1,3);es.add(e2);const pm=new T.PMREMGenerator(R);scene.environment=vs.environment=pm.fromScene(es,.05).texture;scene.environmentIntensity=.2;vs.environmentIntensity=.35;
  let sd=11;const rng=()=>{sd=(sd*16807)%2147483647;return sd/2147483647};
  G.L=buildLevel(scene,mats,models,rng);
  hush=makeHush(raw.rig,bn.hush,12);hush.setShells(Q[cfg.q].fur);G.hush=hush;
  E1=G.E1=new Enemy(hush.root,raw.rig.animations,{main:true,names:{walk:'step',run:'run',idle:'STATIK',attack:'ATACK2',scream:'STATIK2',feed:'FTAC4'},headName:'Bone006_2',walkSp:2.35,runSp:6.9,walkV:1.05,huntV:1.9,runV:3.9,runAt:2.6,hearing:1,sight:1,hitT:.34});
  scene.add(E1.root);G.onSpotted=()=>{S.stinger(.55);if(K.door&&once('m5',0))talk('m5','f10')};
  doll=dollGeometry(bn.doll);buildToys(rng);buildHands(bn);buildItems();resize();world();menuScene();
  if(R.compileAsync){await R.compileAsync(scene,cam);await R.compileAsync(vs,vcam)}prog();
  $('load').classList.add('off');show('menu');G.mode='menu';last=performance.now();requestAnimationFrame(loop)}
// rows of little Hushabyes: gift shop shelves, and the hundreds waiting around the Great Music Box
function buildToys(rng){const L=G.L,mt=new T.MeshStandardMaterial({vertexColors:true,roughness:.95}),o=new T.Object3D(),shop=[],heart=[];
  for(const s of L.toyShelves){const n=4;for(let i=0;i<n;i++){if(rng()<.3)continue;o.position.set(-s.len/2+.33+i*(s.len-.6)/(n-1),s.y-.005,.02);o.rotation.set(0,(rng()-.5)*.5,0);o.scale.setScalar(.215+.01*rng());o.updateMatrix();shop.push(s.g.matrixWorld.clone().multiply(o.matrix))}}
  const row=(x0,z0,dx,dz,n,r)=>{for(const y of[1.35,1.95,2.55]){const a=L.box(Math.abs(dx)*n+.3||.34,.04,Math.abs(dz)*n+.3||.34,x0+dx*(n-1)/2,y,z0+dz*(n-1)/2,mats.woodp);a.castShadow=false;for(let i=0;i<n;i++){o.position.set(x0+dx*i,y+.02,z0+dz*i);o.rotation.set(0,r+(rng()-.5)*.35,0);o.scale.setScalar(.235);o.updateMatrix();heart.push(o.matrix.clone())}}};
  row(.3,1.2,0,.62,11,PI/2);row(13.2,1.2,0,.62,11,-PI/2);row(8.6,.3,.62,0,7,0);row(1.2,.3,.62,0,7,0);
  const I=(a)=>{const m=new T.InstancedMesh(doll.g,mt,a.length);a.forEach((x,i)=>m.setMatrixAt(i,x));m.receiveShadow=true;m.computeBoundingSphere();scene.add(m);return m};G.shopDolls=I(shop);G.heartDolls=I(heart);
  const eg=new T.SphereGeometry(.1,8,6);deyes=new T.InstancedMesh(eg,new T.MeshBasicMaterial({color:0xffd070}),heart.length*2);const q=new T.Matrix4();heart.forEach((m,i)=>doll.eyes.forEach((e,k)=>deyes.setMatrixAt(i*2+k,q.makeTranslation(...e).premultiply(m))));deyes.visible=false;deyes.computeBoundingSphere();scene.add(deyes)}
function meshBin(b,m){const n=new Uint32Array(b,0,1)[0],h=JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n)));let o=4+n;const F=()=>{const a=new Float32Array(b,o,h.n*3);o+=h.n*12;return new T.BufferAttribute(a,3)};const g=new T.BufferGeometry();g.setAttribute('position',F());g.setAttribute('normal',F());g.setAttribute('color',F());g.setIndex(new T.BufferAttribute(new Uint32Array(b,o,h.t*3),1));return new T.Mesh(g,m)}
// wind-up key shape, reused everywhere something can be wound
function windKey(s=1,m){const g=new T.Group(),a=new T.Mesh(G.L.vc(new T.CylinderGeometry(.012,.012,.07,10),1),m);g.add(a);for(const k of[-1,1]){const t=new T.Mesh(G.L.vc(new T.TorusGeometry(.03,.009,8,18),1),m);t.position.set(k*.033,.055,0);g.add(t)}g.scale.setScalar(s);return g}
function winderParts(g){const L=G.L,b=mats.brass,box=(w,h,d,x,y,z,m)=>L.box(w,h,d,x,y,z,m,g);const lea=new T.MeshStandardMaterial({color:0x2a140a,roughness:.7,vertexColors:true});
  for(const z of[.1,.19]){const t=new T.Mesh(L.vc(new T.TorusGeometry(.05,.008,8,26)),lea);t.scale.set(1,1,2.2);t.position.set(0,-.002,z);g.add(t)}
  box(.07,.026,.13,0,.06,.15,b);box(.058,.012,.118,0,.077,.15,mats.metal);const dr=L.cyl(.024,.024,.02,0,.09,.178,b,g);
  const key=windKey(.62,b);key.position.set(0,.118,.178);g.add(key);const lamps=[0,1,2].map(i=>{const m=new T.Mesh(new T.SphereGeometry(.0068,12,8),new T.MeshStandardMaterial({color:0x2a1c0c,emissive:0xffa030,emissiveIntensity:0,roughness:.2}));m.position.set(-.018+i*.018,.085,.106);g.add(m);return m});
  const ho=L.cyl(.015,.018,.05,.05,.045,.1,mats.metal,g);ho.rotation.x=PI/2;const le=new T.Mesh(new T.CircleGeometry(.0135,18),new T.MeshBasicMaterial({color:0xfff2d0}));le.rotation.y=PI;le.position.set(.05,.045,.074);g.add(le);return{key,lamps,le}}
function buildHands(bn){const gm=new T.MeshStandardMaterial({vertexColors:true,roughness:.62,color:0x8a7a70});const r=meshBin(bn.handR,gm),l=meshBin(bn.handL,gm);l.scale.x=-1;gm.side=T.DoubleSide;
  VR.add(r);V.win=new T.Group();VR.add(V.win);Object.assign(V,winderParts(V.win));
  VL.add(l);const w=new T.Group();w.position.set(.004,-.055,-.085);w.rotation.set(.1,0,0);VL.add(w);const pl=new T.MeshStandardMaterial({color:0x9a2a1c,roughness:.5,vertexColors:true}),bk=new T.MeshStandardMaterial({color:0x15161a,roughness:.5,vertexColors:true});
  const bx=(a,b,c,x,y,z,m)=>G.L.box(a,b,c,x,y,z,m,w);bx(.058,.036,.13,0,0,-.02,pl);bx(.05,.004,.05,0,.019,-.045,bk);for(let i=0;i<5;i++)bx(.042,.003,.004,0,.022,-.062+i*.009,pl);bx(.046,.005,.03,0,.019,.012,bk);const an=new T.Mesh(G.L.vc(new T.CylinderGeometry(.0035,.006,.13,8)),bk);an.rotation.x=PI/2;an.position.set(.02,.002,-.145);w.add(an);V.led=new T.Mesh(new T.SphereGeometry(.004,8,6),new T.MeshBasicMaterial({color:0xff2010}));V.led.position.set(-.016,.023,-.012);w.add(V.led)}
// ---- items
let items=[],mk={};const itemG=new T.Group();scene.add(itemG);
const TAPES=[['a1',34,.79,25,'Finch, tape one'],['a2',30.6,.02,6.6,'Toby, recording booth'],['a3',31.4,.72,16.6,'Finch, tape nine'],['a4',12.4,1.12,27.15,'Radio advert']];
function buildItems(){const L=G.L,gold=c=>new T.MeshStandardMaterial({color:c,metalness:.75,roughness:.3,emissive:c,emissiveIntensity:.16,envMapIntensity:2});
  const sh={moon(){const s=new T.Shape();s.absarc(0,0,.05,.7,5.58,false);s.absarc(.032,0,.041,5.0,1.28,true);return s},star(){const s=new T.Shape();for(let i=0;i<10;i++){const r=i%2?.024:.056,a=i*PI/5+PI/2;s[i?'lineTo':'moveTo'](Math.cos(a)*r,Math.sin(a)*r)}return s},cloud(){const s=new T.Shape();s.moveTo(-.055,-.025);s.absarc(-.036,-.002,.024,PI*1.2,PI*.5,true);s.absarc(0,.014,.032,PI*.95,PI*.1,true);s.absarc(.038,-.004,.022,PI*.5,-PI*.5,true);return s}};
  mk.key=k=>{const g=new T.Group(),m=gold({moon:0xe8b64a,star:0xe86a4a,cloud:0x7fb4e8}[k]);const a=new T.Mesh(new T.ExtrudeGeometry(sh[k](),{depth:.014,bevelSize:.004,bevelThickness:.004,bevelSegments:2}),m);a.position.y=.1;g.add(a);const s=new T.Mesh(new T.CylinderGeometry(.008,.008,.12,10),m);s.position.set(0,.01,.007);g.add(s);for(const y of[-.035,-.012]){const t=new T.Mesh(new T.BoxGeometry(.03,.011,.009),m);t.position.set(.018,y,.007);g.add(t)}g.traverse(o=>{o.castShadow=true});g.scale.setScalar(1.35);return g};
  mk.winder=()=>{const g=new T.Group(),i=new T.Group();winderParts(i);i.position.set(0,.05,-.14);g.add(i);g.scale.setScalar(1.25);return g};
  const tb=new T.MeshStandardMaterial({color:0x35383a,roughness:.5,vertexColors:true}),tr=new T.MeshStandardMaterial({color:0xb6402c,roughness:.5,vertexColors:true});
  mk.tape=()=>{const g=new T.Group();L.box(.26,.07,.19,0,.035,0,tb,g);for(const x of[-.06,.06]){L.cyl(.045,.045,.012,x,.077,-.02,mats.metal,g)}for(let i=0;i<4;i++)L.box(.03,.014,.025,-.06+i*.04,.076,.07,i?mats.metal:tr,g);return g};
  // keys floating over toys that can be drained
  for(const t of L.toys){t.k=windKey(1.1,mats.brass);t.k.position.set(t.x,t.ky+.06,t.z);scene.add(t.k);t.rot=t.obj.rotation.clone()}
  // belt parcel
  const p=G.parcel=new T.Group();L.box(.42,.3,.34,0,.15,0,mats.po_c&&new T.MeshStandardMaterial({color:0xb6402c,roughness:.7,vertexColors:true}),p);L.box(.43,.305,.06,0,.152,0,mats.brass,p);L.box(.06,.305,.35,0,.152,0,mats.brass,p);p.position.set(L.belt.x0+.5,L.belt.y,L.belt.z);scene.add(p);
  // names scratched into the wall above the corner bed
  {const c=document.createElement('canvas');c.width=512;c.height=256;const q=c.getContext('2d');q.strokeStyle='#f4e8c8';q.lineCap='round';for(const[w,o]of[[9,.45],[4,1]]){q.lineWidth=w;q.globalAlpha=o;const l=a=>{q.beginPath();a.forEach(([x,y],i)=>q[i?'lineTo':'moveTo'](x+Math.sin(y*3+w)*2,y));q.stroke()};l([[50,190],[66,70],[104,140],[140,64],[160,196]]);l([[230,130],[290,126]]);l([[260,98],[258,160]]);l([[330,74],[452,66]]);l([[392,72],[398,200]])}const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;const m=new T.Mesh(new T.PlaneGeometry(.8,.4),new T.MeshStandardMaterial({map:t,transparent:true,roughness:.9,depthWrite:false}));m.position.set(27.2-.2,1.55,.112);scene.add(m)}
  G.L.rebuild()}
const put=(k,x,y,z,o)=>{const g=k=='key'?mk.key(o.id):mk[k]();g.position.set(x,y,z);itemG.add(g);items.push({k,x,y,z,obj:g,...o})};
// rebuild the world from saved progress
function world(){const L=G.L;itemG.clear();items=[];if(!K.winder)put('winder',5.2,.945,27.1,{});TAPES.forEach((t,i)=>{if(!K.tapes.includes(i))put('tape',t[1],t[2],t[3],{i})});
  for(const d of L.doors){const o=(d.id=='gate'&&K.gate)||(d.id=='moon'&&K.door)||(!d.id&&[7,19].includes(d.l)&&d.o=='v'&&(d.l==19||d.a==17));d.lock=!!d.id&&!(d.id=='gate'&&K.gate)&&!(d.id=='moon'&&K.door);d.open=o?1:0;d.ang=d.open;d.v=0}L.rebuild();
  L.sockGate.led.material.color.set(K.gate?0x30ff50:0xff3018);L.sockBelt.led.material.color.set(K.belt>1?0x30ff50:0xff3018);L.sockChest.led.material.color.set(K.chest?0x30ff50:0xff3018);
  G.beltX=K.belt>1?1:0;G.parcel.position.x=lerp(L.belt.x0+.5,L.belt.x1-.5,G.beltX);if(K.belt>1&&!K.moon)put('key',G.parcel.position.x,L.belt.y+.38,L.belt.z,{id:'moon'});if(!K.star)put('key',L.starPed.x,L.starPed.y+.07,L.starPed.z,{id:'star'});L.starLid.visible=!K.lid;if(K.chest&&!K.cloud)put('key',L.chest.x,.85,L.chest.z,{id:'cloud'});
  L.moonLamps.forEach((m,i)=>m.material.emissiveIntensity=K[['moon','star','cloud'][i]]&&K.door?2.5:0);L.zlamp.forEach(m=>m.material.emissiveIntensity=0);G.zw=0;G.heart=0;G.order=[];G.end=null;G.exitOpen=false;deyes.visible=false;G.red=0;for(const t of L.toys)t.cool=0;for(const m of L.mboxes)m.on=0;for(const e of hush.eyes)e.material.color.set(0xffe9b0);hush.key.visible=true;
  E1.y=0;E1.mix.stopAllAction();E1.cur=null;if(!K.awake){E1.y=L.plinth.y;E1.place(L.plinth.x,L.plinth.z,-.6);E1.set('statue')}else far()}
function far(){const c=[[3,22.5],[37.5,16.5],[36,10.5],[3,10.5],[30.5,18],[18,22.5]].sort((a,b)=>Math.hypot(b[0]-P.x,b[1]-P.z)-Math.hypot(a[0]-P.x,a[1]-P.z))[Math.random()*2|0];E1.y=0;E1.place(...c,0);E1.set('patrol');E1.wait=1;E1.vis=0;E1.seen=0;E1.arr=0;E1.wake=0;E1.growlT=5}
const SAVE='hb_save';const save=()=>{localStorage.setItem(SAVE,JSON.stringify(K))},saved=()=>{try{return JSON.parse(localStorage.getItem(SAVE))}catch{return null}};
function spawn(){P.x=18;P.z=28.3;P.yaw=.25;if(K.door){P.x=10.6;P.z=10.8;P.yaw=PI/2}P.pitch=0;P.vx=P.vz=0;P.hp=100;P.stam=100;P.hidden=null;P.caughtHiding=false;if(P.crouch)crouch();P.light=true;G.dead=0;G.win=0;G.tension=0;pu.red.value=pu.white.value=pu.fear.value=0;G.reg=null}
function menuScene(){const L=G.L;E1.mix.stopAllAction();E1.cur=null;E1.y=L.plinth.y;E1.place(L.plinth.x,L.plinth.z,-.55);E1.state='menu';E1.play('idle',0,false,.25)}
const SCR=['menu','set','cred','pause','dead','win'];function show(n){for(const s of SCR)$(s).classList.toggle('on',s==n);$('hud').classList.toggle('on',n==null);if(n=='menu'){const s=saved();$('cont').style.display=s&&s.winder?'block':'none'}}
function goFull(){try{document.documentElement.requestFullscreen?.({navigationUI:'hide'})?.catch?.(()=>{})}catch{}}
let fv=0,ft=0,fr=1;function fade(a,b,t){fv=a;ft=b;fr=Math.abs(a-b)/t}
// ---- voices and subtitles: one line at a time, in game time
let tq=[],cur=null,note_=0;const once=(k,st=1)=>{if(K.seen[k])return false;K.seen[k]=1;return true};
function talk(...a){tq.push(...a)}
function hush_(){tq=[];if(cur){try{cur.s?.stop()}catch{}cur=null}$('sub').classList.remove('on')}
function speech(dt){if(cur){cur.t-=dt;if(cur.c?.length>1&&cur.T-cur.t>cur.c[0][1]){cur.c.shift();sub(cur.c[0][2],cur.c[0][0],0)}if(cur.t>0)return;cur=null;$('sub').classList.remove('on')}
  if(!tq.length){if(note_>0){note_-=dt;if(note_<=0)$('sub').classList.remove('on')}return}const k=tq.shift();if(typeof k=='function'){k();return speech(0)}if(typeof k=='number'){cur={t:k};return}
  const l=LINES[k],pos=l[1]=='near'||l[1]=='beast'?{x:E1.x,z:E1.z,y:1.2}:null;cur={t:l[3]+.35,k,r:l[1]=='radio',s:S.vox(k,pos,pos?1.5:l[1]=='pa'?.8:1,l[1]=='dry'||l[1]=='radio'||l[1]=='tape'?.06:.4)};note_=0;cur.T=cur.t;cur.c=chunks(l);sub(l[0],cur.c[0][0])}
// long speeches are shown a sentence or two at a time, in step with the voice
function chunks(l){const o=[''];for(const s of l[2].match(/[^.!?]+[.!?]+/g)||[l[2]]){const t=s.trim();if(o.at(-1)&&o.at(-1).length+t.length>78)o.push(t);else o[o.length-1]+=(o.at(-1)?' ':'')+t}let n=0;return o.map(t=>{n+=t.length;return[t,l[3]*n/l[2].length,l[0]]})}
function sub(who,t,f){const e=$('sub');e.textContent='';if(who){const b=document.createElement('b');b.textContent=who;b.className=who;e.append(b,' ')}e.append(t);e.classList.add('on')}
function say(t,s=2.6){if(cur)return;sub('',t);note_=s}
function incid(k){if(!cur&&!tq.length)talk(k)}
function goal(){if(!K.winder)return'Find the Winder in the gift shop';if(!K.gate)return K.n?'Wind the gate in the lobby':'Take a turn from the toy train';if(!K.moon)return K.belt>1?'Take the Moon key from the conveyor':'Wind the conveyor in the assembly hall, 2 turns';if(!K.star||!K.cloud)return[K.star?'':'Star key: mixing room',K.cloud?'':'Cloud key: nursery'].filter(Boolean).join('   ');if(!K.door)return'Open the moon door in the upper corridor';if(G.end=='good')return'Leave by the back door';if(G.heart)return'Take his wind, or wind the box';return`Wind the Great Music Box, ${G.zw}/3`}
function hud(){const g=goal();if(G.gl!=g){G.gl=g;$('fz').textContent=g;$('top').classList.remove('sh');void $('top').offsetWidth;$('top').classList.add('sh')}$('wd').style.display=K.winder?'flex':'none';[...$('wd').children].forEach((e,i)=>e.classList.toggle('a',i<K.n))}
const buzz=v=>{try{navigator.vibrate?.(v)}catch{}};
function start(cont){S.init();S.decode().then(()=>{if(!window.__noamb)S.hum({x:18.5,y:1,z:16})});goFull();hush_();K=cont&&saved()||NEW();K.seen??={};spawn();world();hud();show(null);G.mode='play';G.playing=true;last=performance.now();
  if(cont&&K.winder){fade(1,0,2);G.intro=0;return}
  G.intro=1;G.playing=false;$('skip').classList.add('on');fv=ft=1;talk(.8,'i1','i2','i3',.4,begin)}
function begin(){if(!G.intro)return;G.intro=0;G.playing=true;$('skip').classList.remove('on');hush_();fade(1,0,2.5);S.door({x:18,z:30},true);G.shake(.4);talk(1.6,'t1','m1','f1','f2')}
// ---- interaction
let target=null;
function findTarget(){target=null;if(P.hidden){target={t:'leave',s:'Leave'};return}let best=.5;const L=G.L,fx=-Math.sin(P.yaw),fz=-Math.cos(P.yaw);const chk=(x,z,r,o,b=0)=>{const dx=x-P.x,dz=z-P.z,d=Math.hypot(dx,dz);if(d>r)return;const k=(dx*fx+dz*fz)/(d||1)-d*.12+b;if(k>best){best=k;target=o}};
  for(const i of items){if(i.id=='star'&&!K.lid)continue;chk(i.x,i.z,1.9,{t:'item',i,s:{winder:'Take the Winder',key:'Take the key',tape:'Play the tape'}[i.k]},.4)}
  for(const d of L.doors){if(d.id=='gate'&&d.lock)continue;if(d.id=='exit'&&!K.door)continue;chk(d.x,d.z,1.9,{t:'door',d,s:d.id=='moon'&&d.lock?'Use the keys':d.id=='exit'&&G.exitOpen?'Go home':d.open?'Close':'Open'})}
  for(const l of L.lockers)chk(l.x,l.z,1.7,{t:'hide',l,s:'Hide'});
  if(K.winder){for(const y of L.toys)if(y.cool<=0)chk(y.x,y.z,2,{t:'toy',y,s:'Take a turn'},.25);
    for(const m of L.mboxes)if(!m.on)chk(m.x,m.z,1.9,{t:'mbox',m,s:'Play lullaby (1 turn)'},.2);
    if(!K.gate)chk(L.sockGate.x,24,2.3,{t:'gate',s:'Wind the gate (1 turn)'},.3);
    if(K.belt<2)chk(L.sockBelt.x,16.4,2.2,{t:'belt',s:`Wind the conveyor (${2-K.belt} ${K.belt?'turn':'turns'})`},.3);
    if(!K.chest)chk(L.chest.x,L.chest.z,1.9,{t:'chest',s:'Wind the chest (1 turn)'},.35);
    if(K.door&&!G.end)chk(L.gmb.x,L.gmb.z,2,{t:'gmb',s:G.heart?'Give the last turn':'Wind the music box'},.3);
    if(G.heart==2&&!G.end)chk(E1.x,E1.z,2.1,{t:'heart',s:'Take his wind'},.35)}
  if(!K.lid)L.vats.forEach((v,i)=>chk(v.x,v.z,1.6,{t:'vat',i,s:['Purple','White','Blue','Yellow'][i]},.2))}
function need(n=1){if(K.n>=n){K.n-=n;V.act=1;V.dir=-1;S.ratchet(8);buzz([15,40,15,40,15]);hud();return true}S.locked({x:P.x,z:P.z});if(once('x2'+(G.time/40|0)))incid('x2');else say('Out of turns. Find a wind-up toy.');return false}
function interact(){if(!G.playing||G.dead||G.win)return;const a=target,L=G.L;if(!a)return;buzz(12);
  if(a.t=='leave'){const l=P.hidden;P.hidden=null;P.caughtHiding=false;P.x=l.fx;P.z=l.fz;S.door({x:l.x,z:l.z});noise(3.5);return}
  if(a.t=='hide'){const l=a.l;P.caughtHiding=E1.state=='chase'&&E1.vis>.3&&E1.seen<.7&&E1.dist<9;P.hidden=l;P.hx=l.fx;P.hz=l.fz;P.x=l.x;P.z=l.z;P.yaw=l.r+PI;P.pitch=0;P.vx=P.vz=0;S.door({x:l.x,z:l.z});return}
  if(a.t=='toy'){if(K.n>=3){say('The Winder is full.');return}K.n++;a.y.cool=25;V.act=1;V.dir=1;S.ratchet(9);buzz([10,30,10,30,30]);noise(4);hud();save();return}
  if(a.t=='mbox'){if(need()){a.m.on=20;a.m.key=(a.m.key||0);S.lullaby({x:a.m.x,y:a.m.y+.2,z:a.m.z},.75,1.7);lure(a.m);save()}return}
  if(a.t=='gate'){if(need()){K.gate=1;const d=L.door('gate');d.lock=false;d.open=1;d.vel=.7;L.sockGate.led.material.color.set(0x30ff50);S.door({x:d.x,z:d.z});L.rebuild();save();hud();talk(.8,'f4')}return}
  if(a.t=='belt'){if(need()){K.belt++;save();hud();if(K.belt==2){L.sockBelt.led.material.color.set(0x30ff50);G.beltGo=1;S.power();G.shake(.25)}}return}
  if(a.t=='chest'){if(need()){K.chest=1;L.sockChest.led.material.color.set(0x30ff50);S.door({x:L.chest.x,z:L.chest.z},true);noise(12);put('key',L.chest.x,.85,L.chest.z,{id:'cloud',pop:1});save()}return}
  if(a.t=='vat'){const v=L.vats[a.i];v.p=1;S.click();S.pling([392,523,659,784][a.i],{x:v.x,y:1,z:v.z},.5);G.order.push(a.i);const w=[2,1,3,0];if(G.order.some((o,i)=>o!=w[i])){G.order=[];S.locked({x:v.x,z:v.z});noise(16);if(once('x3'+(G.time/60|0)))incid('x3');else say('Wrong order.')}else if(G.order.length==4){K.lid=1;S.power();S.pickup();save();say('The glass over the Star key is open.')}return}
  if(a.t=='gmb'){gmb();return}if(a.t=='heart'){good();return}
  if(a.t=='door'){const d=a.d;if(d.id=='front'){S.locked({x:d.x,z:d.z});say('It locked behind me.');return}
    if(d.id=='exit'){if(G.exitOpen)leave();else{S.locked({x:d.x,z:d.z});say('Locked from the other side.')}return}
    if(d.id=='moon'&&d.lock){const n=K.moon+K.star+K.cloud;if(n<3){S.locked({x:d.x,z:d.z});say(`Three locks. I have ${n||'no'} key${n==1?'':'s'}.`);return}
      K.door=1;d.lock=false;[0,1,2].forEach(i=>later(i*.6,()=>{L.moonLamps[i].material.emissiveIntensity=2.5;S.pickup();S.click()}));later(2,()=>{d.open=1;d.vel=.6;S.door({x:d.x,z:d.z});L.rebuild();E1.hear(G,d.x,11,60)});talk(1.5,'t4','f9');save();hud();return}
    if(G.heart&&d.id=='moon')return;d.open=d.open?0:1;d.vel=P.crouch?.6:1.6;const pos={x:d.x,z:d.z};if(P.run&&!d.open){d.vel=8;S.door(pos,true);noise(9)}else{S.door(pos);noise(P.crouch?2:5)}return}
  const i=a.i;itemG.remove(i.obj);items.splice(items.indexOf(i),1);S.pickup();
  if(i.k=='tape'){K.tapes.push(i.i);hush_();S.click();talk(.3,TAPES[i.i][0]);save();return}
  if(i.k=='winder'){K.winder=1;V.act=1;V.dir=1;S.ratchet(6);talk(.6,'f3');save();hud();return}
  K[i.id]=1;hud();save();talk({moon:'km',star:'ks',cloud:'kc'}[i.id]);if(i.id=='moon'&&!K.awake)wake();else E1.hear(G,P.x,P.z,26);if(K.moon&&K.star&&K.cloud)talk(.5,'f8')}
const timers=[];const later=(t,f)=>timers.push({t,f});
function noise(v){E1.hear(G,P.x,P.z,v)}
function lure(m){if(['statue','gone','plead','kill','menu','sleep'].includes(E1.state)||G.heart)return;const p=G.L.path(E1.x,E1.z,m.fx,m.fz);if(p&&p.len<34){E1.mb=m;E1.busy=0;E1.door=null;E1.set('lure');E1.arr=0}}
// the Moon key wakes him: lights out, and the lobby statue is standing at the end of the hall
function wake(){K.awake=1;save();later(1.2,()=>{G.blackout=3.2;S.power();S.bell({x:18,y:2,z:22},1);G.shake(.3);P.light=false;E1.set('gone')});
  later(4.2,()=>{let s=[18.75,19.9];if(Math.hypot(P.x-s[0],P.z-s[1])<4)s=[12.4,14.2];E1.y=0;E1.place(...s,Math.atan2(P.x-s[0],P.z-s[1]));E1.set('statue');E1.mix.stopAllAction();E1.cur=null;G.scare=1;G.scareT=0;G.blackout=0;P.light=true;S.stinger(.5);S.vox('h1',{x:s[0],y:2,z:s[1]},1.3);talk(.6,'m3')})}
function scareTick(dt){G.scareT+=dt;if(G.scare==1&&(G.scareT>7.5||E1.dist<3)){G.scare=2;G.blackout=2;P.light=false;S.bell({x:E1.x,y:2,z:E1.z},1);S.vox('g2',{x:E1.x,y:2,z:E1.z},1);E1.set('gone');later(1.6,()=>{G.scare=0;P.light=true;far()});talk(2.2,'t2','f5')}}
// ---- finale
function gmb(){if(G.heart){if(G.heart==2)bad();return}if(!need())return;const L=G.L;G.zw++;L.zlamp[G.zw-1].material.emissiveIntensity=3;noise(40);hud();S.lullaby({x:6.7,y:1.5,z:3.9},.6,2.2);
  if(G.zw==1)talk(.5,'t5');else if(G.zw==2){G.heart=1;talk(.3,'f11');later(1,()=>{G.blackout=3;P.light=false;S.power();G.shake(.4);E1.set('gone');const d=L.door('moon');d.open=0;d.vel=6;d.lock=true;S.door({x:d.x,z:d.z},true);if(P.z>8.6){P.x=6.75;P.z=8;}L.rebuild()});
    later(3.6,()=>{const c=[[9.7,6.9],[3.7,6.9]].sort((a,b)=>Math.hypot(b[0]-P.x,b[1]-P.z)-Math.hypot(a[0]-P.x,a[1]-P.z))[0];E1.y=0;E1.place(...c,Math.atan2(P.x-c[0],P.z-c[1]));E1.mix.stopAllAction();E1.cur=null;E1.set('plead');P.light=true;S.vox('h3',{x:c[0],y:1,z:c[1]},1.2);P.hp=100;talk(1.6,'t6','t7',()=>{G.heart=2;hud()},'f12')})}}
function good(){G.end='good';V.act=1;V.dir=1;S.ratchet(10);K.n=Math.min(3,K.n+1);hush.key.visible=false;hush_();hud();talk(.6,'m6',.2,'t8',()=>{for(const e of hush.eyes)e.material.color.set(0x0a0806);S.bell({x:E1.x,y:1,z:E1.z},.6)},.8,'f13',()=>{G.exitOpen=true;const d=G.L.door('exit');d.lock=false;d.open=1;d.vel=.5;S.door({x:d.x,z:d.z});G.L.rebuild();G.L.box(1.3,2.4,.02,6.75,1.2,-.5,new T.MeshBasicMaterial({color:0xf3ead2})).name='dawn'})}
function bad(){if(!need())return;G.end='bad';G.zw=3;G.L.zlamp[2].material.emissiveIntensity=3;hush_();hud();S.lullaby(null,.7,1);G.shake(.6);for(const e of hush.eyes)e.material.color.set(0xff3010);talk(1.2,'f14',()=>{G.blackout=3;P.light=false;S.power()},1.2,()=>{deyes.visible=true;S.vox('c2',{x:1,y:2,z:4},1.5);S.vox('c2',{x:13,y:2,z:5},1.5)},1.6,()=>{S.vox('c2',{x:6,y:2,z:8},1.5);S.vox('h4',null,1)},1.5,'p2',()=>{G.red=1;G.blackout=0;P.light=true;E1.set('chase');E1.state='chase';E1.runV=5;die(E1)})}
function leave(){G.win=.001;G.playing=false;S.step({g:.5});$('hud').classList.remove('on');talk(.8,'m7')}
G.hurt=e=>{if(G.dead||G.win||!G.playing||G.heart)return;if(P.caughtHiding&&P.hidden){die(e);return}P.hp-=55;S.hit();S.vox('o2',null,.8,.1);buzz([80,30,80]);G.shake(.9);pu.red.value=1;P.roll+=(Math.random()<.5?-1:1)*.22;const a=Math.atan2(P.x-e.x,P.z-e.z);P.vx+=Math.sin(a)*3.4;P.vz+=Math.cos(a)*3.4;if(P.hp<=0)die(e)};
function die(e){G.dead=.001;G.killer=e;hush_();S.stinger(1);S.vox('g3',null,1.5,.5);S.vox('o1',null,.7,.1);buzz([300,60,500]);P.light=true;$('hud').classList.remove('on');if(P.hidden){P.x=P.hx;P.z=P.hz;P.hidden=null}
  const fx=-Math.sin(P.yaw),fz=-Math.cos(P.yaw);let yaw=P.yaw;if(!G.L.free(P.x+fx*.9,P.z+fz*.9)){for(let i=1;i<9;i++){const a=P.yaw+i*PI/4;if(G.L.free(P.x-Math.sin(a)*.95,P.z-Math.cos(a)*.95)){yaw=a;break}}}
  P.yaw=yaw;e.y=0;e.place(P.x-Math.sin(yaw)*.95,P.z-Math.cos(yaw)*.95,yaw);e.state='kill';e.play('idle',.05,false,2.4)}
// ---- player
let sens=.0042;
function player(dt){let mx=stick.x+(keys.KeyD?1:0)-(keys.KeyA?1:0),my=stick.y+(keys.KeyS?1:0)-(keys.KeyW?1:0);let m=Math.hypot(mx,my);if(m>1){mx/=m;my/=m;m=1}
  P.yaw-=lookD.x*sens*cfg.sens;P.pitch=clamp(P.pitch-lookD.y*sens*.85*cfg.sens*(cfg.inv?-1:1),-1.25,1.25);const lx=lookD.x;lookD.x=lookD.y=0;
  if(P.hidden){const a=Math.atan2(Math.sin(P.yaw-P.hidden.r-PI),Math.cos(P.yaw-P.hidden.r-PI));P.yaw=P.hidden.r+PI+clamp(a,-.5,.5);P.pitch=clamp(P.pitch,-.35,.35);m=0;mx=my=0}
  const wantRun=(P.run||keys.ShiftLeft)&&m>.3&&my<.3&&!P.crouch;if(P.stam<=0)P.tired=true;if(P.stam>28)P.tired=false;const run=wantRun&&!P.tired;
  P.stam=clamp(P.stam+(run?-15:m<.1?16:10)*dt,0,100);const sp=(run?4.05:P.crouch?1.05:2.0)*(P.hp<50?.93:1)*(my>.3?.75:1);
  const s=Math.sin(P.yaw),c=Math.cos(P.yaw),tx=(mx*c+my*s)*sp,tz=(-mx*s+my*c)*sp;const k=1-Math.exp(-dt*(m>.05?(run?5:8):10));P.vx+=(tx-P.vx)*k;P.vz+=(tz-P.vz)*k;
  if(!P.hidden){const ox=P.x,oz=P.z;P.x+=P.vx*dt;P.z+=P.vz*dt;G.L.collide(P,.27);if(dt>0){P.sp=Math.hypot(P.x-ox,P.z-oz)/dt}}else P.sp=0;
  const v=P.sp,stride=run?1.35:P.crouch?.62:.82;P.amp=lerp(P.amp||0,Math.min(1,v/1.6),Math.min(1,dt*7));const pb=P.bob;P.bob+=v*dt/stride;
  if(Math.floor(P.bob)!=Math.floor(pb)&&v>.25){P.stepS*=-1;S.step({g:run?.75:P.crouch?.09:.34,p:run?1.15:1});noise(run?11:P.crouch?.8:3.4);P.land=run?1:.5}
  P.land=Math.max(0,(P.land||0)-dt*6);
  // camera: weight shift, heel-strike dip, lean into turns, breathing
  const ph=P.bob*PI,a=P.amp*(run?1.7:P.crouch?.7:1);const br=Math.sin(G.time*(1.5+(100-P.stam)*.03))*(.006+.012*(1-P.stam/100));
  const eye=P.hidden?1.55:P.crouch?.92:1.62;P.y=lerp(P.y,eye,1-Math.exp(-dt*7));const side=Math.sin(ph)*.026*a,up=-(Math.abs(Math.cos(ph))**1.6)*.045*a+br-P.land*.012;
  const lean=-(mx*.016+clamp(lx*.0009,-.03,.03))-Math.sin(ph)*.0085*a;P.roll=lerp(P.roll,lean,1-Math.exp(-dt*6));
  const sh=G.shakeV*G.shakeV,t=G.time*31;cam.position.set(P.x+c*side,P.y+up+Math.sin(t*1.3)*.02*sh,P.z-s*side);
  if(P.hidden){const r=P.hidden.r;cam.position.x+=Math.sin(r)*.33;cam.position.z+=Math.cos(r)*.33}
  cam.rotation.set(P.pitch+Math.sin(ph*2)*.0045*a+Math.sin(t)*.03*sh-P.land*.006+br*.4,P.yaw+Math.sin(ph)*.005*a+Math.cos(t*.9)*.03*sh,P.roll+Math.sin(t*.7)*.03*sh);
  const fov=72+(run?5:0)*P.amp;if(Math.abs(cam.fov-fov)>.05){cam.fov=lerp(cam.fov,fov,dt*4);cam.updateProjectionMatrix()}
  P.hp=Math.min(100,P.hp+dt*2.4);
  const rate=P.stam<45?1.05:E1.state=='chase'?1.3:3.6;G.br=(G.br||0)+dt;if(G.br>rate){G.br=0;G.inn=!G.inn;if(P.stam<30&&G.inn&&Math.random()<.5)S.vox('o3',null,.35,.1);else S.breath(G.inn,P.stam<45?.55:E1.state=='chase'?.4:.1)}
}
// ---- torch: lags behind the head like a hand-held light
const aim=new T.Quaternion(),tmp=new T.Vector3(),fwd=new T.Vector3(),right=new T.Vector3(),hand=new T.Vector3();let fI=0,fk=1;
function torch(dt){aim.slerp(cam.quaternion,1-Math.exp(-dt*11));fwd.set(0,0,-1).applyQuaternion(aim);right.set(1,0,0).applyQuaternion(cam.quaternion);const a=P.amp||0,ph=P.bob*PI;
  hand.copy(cam.position).addScaledVector(right,.2+Math.sin(ph)*.012*a).addScaledVector(fwd,.1);hand.y-=.2+Math.sin(ph*2)*.012*a;
  if(P.hidden){hand.copy(cam.position)}
  flash.position.copy(hand);tmp.copy(cam.position).addScaledVector(fwd,7);tmp.y+=Math.sin(ph*2+.6)*.05*a;tmp.x+=right.x*Math.sin(ph)*.06*a;tmp.z+=right.z*Math.sin(ph)*.06*a;flash.target.position.copy(tmp);flash.target.updateMatrixWorld();
  const near=E1.dist<6&&!['statue','gone','plead','sleep'].includes(E1.state);if(Math.random()<dt*(near?2.5:.06))fk=.15+Math.random()*.4;fk=Math.min(1,fk+dt*9);
  const on=P.light&&G.mode!='menu'?1:0;const hl=Math.hypot(fwd.x,fwd.z)||1e-3;let hd=G.L.ray(hand.x,hand.z,fwd.x/hl,fwd.z/hl,12)/hl;if(fwd.y<-.01)hd=Math.min(hd,hand.y/-fwd.y);if(fwd.y>.01)hd=Math.min(hd,(RH-hand.y)/fwd.y);
  for(const e of[E1])if(e.root.visible){const dx=e.x-hand.x,dz=e.z-hand.z,q=Math.hypot(dx,dz);if(q<hd&&(dx*fwd.x+dz*fwd.z)/(q*hl)>.86)hd=Math.max(.35,q-.2)}
  const want=on*lerp(11,120,clamp(hd/4.5,0,1))*fk;fI=on?lerp(fI,want,Math.min(1,dt*14)):lerp(fI,0,Math.min(1,dt*40));flash.intensity=G.dead?30*(Math.random()<.14?.2:1):fI;
  const k=Math.max(.35,hd-.45);bounce.position.copy(hand).addScaledVector(fwd,k);bounce.intensity=lerp(bounce.intensity,on*fk*clamp(2.6/(1+hd*.55),0,2)*1.25,Math.min(1,dt*10));
  const u=dust.material.uniforms;u.o.value.copy(cam.position);u.t.value=G.time;u.ld.value.copy(fwd);u.i.value=fI/60;u.s.value=rt.height}
// ---- lamps
function lamps(dt){const t=G.time;G.blackout=Math.max(0,(G.blackout||0)-dt);for(const l of G.L.lamps){let v=0;if(l.mode==2)v=.62+.05*Math.sin(t*9+l.seed);else if(l.mode==1){const a=Math.sin(t*1.1+l.seed)+Math.sin(t*2.7+l.seed*2);v=a>.35?(Math.sin(t*37+l.seed)+Math.sin(t*53)>-.3?1:.1):a>.1?(Math.random()<.25?.7:0):.12}
    if(G.blackout>0)v=0;if(G.mode=='menu'&&l.x==21.3)v=Math.sin(t*1.3)+Math.sin(t*3.1)>-1.3?(Math.random()<.03?.4:.9):.08;const near=Math.hypot(l.x-E1.x,l.z-E1.z)<3.2&&!['menu','statue','gone','sleep','plead'].includes(E1.state);if(near&&v)v*=Math.random()<.5?.12:.9;
    if(v>.6&&l.v<.2&&G.mode=='play'&&Math.hypot(l.x-P.x,l.z-P.z)<8&&Math.random()<.4)S.buzz({x:l.x,y:2.7,z:l.z});l.v=v;const c=G.red?[1,.12,.06]:l.c;l.m.color.setRGB(c[0]*v*1.9+.02,c[1]*v*1.9+.02,c[2]*v*1.9+.02);const rg=regionAt(cam.position.x,cam.position.z);l.d=Math.hypot(l.x-cam.position.x,l.z-cam.position.z)+(v<.03?50:0)+(regionAt(l.x,l.z)==rg?0:9)}
  const so=[...G.L.lamps].sort((a,b)=>a.d-b.d);pts.forEach((p,i)=>{const l=so[i];p.position.set(l.x,l.y-.1,l.z);p.color.setRGB(...(G.red?[1,.12,.06]:l.c));const f=regionAt(l.x,l.z)==regionAt(cam.position.x,cam.position.z)||G.L.los(l.x,l.z,cam.position.x,cam.position.z);p.intensity=f?l.v*13*clamp((17-l.d)/5,0,1):0});G.amb=pts[0].intensity/Math.max(1.5,pts[0].position.distanceTo(cam.position)**1.6)}
function doors(dt){for(const d of G.L.doors){{const diff=d.open-d.ang;if(Math.abs(diff)>.0005||Math.abs(d.v||0)>.001){const sp=d.vel||1.6;d.v=(d.v||0)+(diff*sp*9-(d.v||0)*(sp>4?4.5:5.5))*dt;d.ang+=d.v*dt;if(d.ang<0){d.ang=0;d.v*=-.25}if(d.ang>1.12){d.ang=1.12;d.v*=-.3}}}
  d.leaf.quaternion.copy(d.q0).multiply(Dq.setFromAxisAngle(d.axis,d.ang*1.62*d.dir))}}
const Dq=new T.Quaternion();
// ---- toys, belt, music boxes, hands
function gadgets(dt){const L=G.L,t=G.time;
  for(const y of L.toys){const r=y.cool>0;if(r)y.cool-=dt;y.k.visible=!r&&K.winder;y.k.rotation.y+=dt*1.6;const a=r&&y.cool>23.4?Math.sin(t*34)*.05:r?0:Math.sin(t*(y.n=='rocking'?2.4:5)+y.x)*(y.n=='rocking'?.06:.018);y.obj.rotation.set(y.rot.x+(y.n=='rocking'?a:0),y.rot.y,y.rot.z+(y.n=='rocking'?0:a));if(!r&&K.winder&&G.playing){y.tk=(y.tk||0)-dt;if(y.tk<0){y.tk=.5;if(Math.hypot(y.x-P.x,y.z-P.z)<6)S.burst&&S.ok&&S.burst(S.out({x:y.x,y:.5,z:y.z},.25,.2),'bandpass',2600,8,1,.001,.02)}}}
  for(const m of L.mboxes)if(m.on){m.on=Math.max(0,m.on-dt);m.obj.rotation.y=m.r+Math.sin(t*3)*.03}
  if(G.beltGo){G.beltX=Math.min(1,G.beltX+dt/5.5);const x=lerp(L.belt.x0+.5,L.belt.x1-.5,G.beltX);G.parcel.position.set(x,L.belt.y+Math.abs(Math.sin(t*17))*.006,L.belt.z);if(Math.random()<dt*9)S.step({g:.3,p:.7},{x,y:.8,z:L.belt.z});if(G.beltX>=1){G.beltGo=0;S.door({x,z:L.belt.z},true);put('key',x,L.belt.y+.38,L.belt.z,{id:'moon',pop:1})}}
  for(const i of items){if(i.k=='key'){i.pop=Math.max(0,(i.pop||0)-dt*1.5);i.obj.rotation.y+=dt*1.2;i.obj.position.y=i.y+Math.sin(t*2)*.012-(i.pop||0)**2*.35}}
  L.vats.forEach(v=>{v.p=Math.max(0,(v.p||0)-dt*3);v.btn.position.y=.98-.03*v.p});
  if(G.zw){L.disk.rotation.y+=dt*(.25+G.zw*.35);L.boxKey.rotation.z=lerp(L.boxKey.rotation.z,G.zw*PI,dt*3)}
  if(K.lid&&L.starLid.visible){L.starLid.position.y+=dt*.5;if(L.starLid.position.y>1.6){L.starLid.visible=false;L.starLid.position.y=.95}}}
function hands(dt){const a=P.amp||0,ph=P.bob*PI;V.sx=lerp(V.sx,clamp(-(P.yaw-(V.ly??P.yaw))/Math.max(dt,.004)*.012,-.05,.05),Math.min(1,dt*7));V.sy=lerp(V.sy,clamp((P.pitch-(V.lp??P.pitch))/Math.max(dt,.004)*.012,-.04,.04),Math.min(1,dt*7));V.ly=P.yaw;V.lp=P.pitch;
  const on=G.mode=='play'&&!G.dead&&!P.hidden&&!G.win&&!G.intro;V.lift=lerp(V.lift,on&&K.winder?1:0,Math.min(1,dt*5));V.act=Math.max(0,V.act-dt*1.15);const k=Math.sin(Math.min(1,V.act)*PI);V.spin+=dt*(V.act>0?14*(V.dir||1):0);V.key.rotation.y=V.spin;
  const run=(P.run&&P.sp>2.6)?1:0;V.r=lerp(V.r||0,run,Math.min(1,dt*6));const bx=Math.sin(ph)*.011*a*(1+V.r),by=-Math.abs(Math.cos(ph))*.011*a*(1+V.r)+Math.sin(G.time*1.6)*.0025;
  VR.position.set(.105+V.sx+bx-.05*k,-.135+by+V.sy-(1-V.lift)*.4+.03*k-.03*V.r,-.45-.07*k);VR.rotation.set(.34+V.sy*2+.15*k-.12*V.r,.07+V.sx*1.5+.1*V.r,-.16+bx*2+.25*k);
  V.lamps.forEach((m,i)=>{m.material.emissiveIntensity=lerp(m.material.emissiveIntensity,i<K.n?3.5:.02,Math.min(1,dt*8))});V.le.material.color.setScalar(P.light?1:.08);
  const ta=cur?.r&&on?1:0;V.walk=lerp(V.walk,ta,Math.min(1,dt*(ta?5:3.5)));VL.position.set(-.155+V.sx*.8-bx,-.13+by+V.sy-(1-V.walk)*.4,-.35);VL.rotation.set(.62+V.sy*2,-.42+V.sx,.5);V.led.material.color.setRGB(cur?.r&&Math.sin(G.time*22)>-.4?3:.3,.05,.03);VL.visible=V.walk>.02;VR.visible=V.lift>.02;
  const l=.1+(P.light?.62:0)+clamp(G.amb||0,0,1.2)*.9;vk.intensity=lerp(vk.intensity,l*1.5,Math.min(1,dt*8));vh.intensity=vk.intensity*.35;vs.environmentIntensity=.15+vk.intensity*.35;if(G.red)vk.color.set(0xff5030);else vk.color.set(0xfff0dc)}
// only draw the contents of rooms that can be seen from here
let cullT=0;const vis_=new Set();function cull(dt){cullT-=dt;if(cullT>0)return;cullT=.15;const L=G.L;if(!L.cells){L.cells=[];for(const o of L.group.children){if(o==L.starLid||o.matrixAutoUpdate===false||o.isInstancedMesh||L.doors.some(d=>d.obj==o))continue;L.cells.push([o,regionAt(o.position.x,o.position.z)])}}
  const here=regionAt(cam.position.x,cam.position.z);vis_.clear();vis_.add(here);for(let k=0;k<2;k++)for(const d of L.doors){const a=d.o=='h'?regionAt(d.x,d.z-.7):regionAt(d.x-.7,d.z),b=d.o=='h'?regionAt(d.x,d.z+.7):regionAt(d.x+.7,d.z);const q=Math.hypot(d.x-cam.position.x,d.z-cam.position.z);if(d.ang>.03||(k==0&&q<5&&d.id!='moon')){if(vis_.has(a))vis_.add(b);else if(vis_.has(b))vis_.add(a)}d.obj.visible=q<24&&(vis_.has(a)||vis_.has(b))}
  for(const[o,g]of L.cells)o.visible=vis_.has(g);G.shopDolls.visible=vis_.has('G');G.heartDolls.visible=vis_.has('Z')}
// ---- story beats triggered by place
function beats(r){const s=K.seen;if(r=='G'&&!K.winder&&once('p1'))talk(.4,'p1','m2');if(!K.gate&&r=='L'&&K.winder&&K.n&&once('x1'))talk('x1');if(r=='P'&&!K.star&&once('f6'))talk(.4,'f6');if(r=='N'&&!K.cloud&&once('f7'))talk(.4,'f7');if(r=='D'&&once('c1'))later(2,()=>S.vox('c1',{x:37,y:1,z:2},1.1,.8));
  if(r=='Z'&&once('z'))later(3,()=>{if(['patrol','search'].includes(E1.state)){E1.last={x:6.7,z:8};E1.arr=0;E1.set('hunt')}})}
// ---- loop
let last=0,acc=0,fc=0,hudT=0,evT=6,hb=0;
function loop(now){requestAnimationFrame(loop);const raw=(now-last)/1000;last=now;if(raw>1||G.mode=='pause'){if(G.mode!='menu'&&raw<=1)render();return}step(Math.min(raw,.05));render();
  acc+=raw;if(++fc>=45){const ms=acc/fc*1000;if(G.mode=='play'&&!G.noAdapt){if(ms>36){if(scale>.6){scale-=.1;resize()}else if(!G.lowFur){G.lowFur=1;hush.setShells(4)}}else if(ms<18&&scale<1){scale=Math.min(1,scale+.05);resize()}}acc=fc=0;G.ms=ms}}
function step(dt){G.time+=dt;const t=G.time;pu.time.value=t;
  if(G.mode=='menu'){E1.pose(G,dt,false);hush.tick(dt);cam.position.set(18.75+Math.sin(t*.13)*.12,1.25+Math.sin(t*.4)*.012,29.1);cam.rotation.set(.13+Math.sin(t*.21)*.006,-.36+Math.sin(t*.17)*.02,Math.sin(t*.3)*.006);lamps(dt);torch(dt);doors(dt);cull(dt);pu.dark.value=1;VR.visible=VL.visible=false;return}
  if(G.mode!='play'&&G.mode!='dead'&&G.mode!='win')return;
  if(G.mode=='play')speech(dt);
  if(G.intro){pu.dark.value=0;player(0);VR.visible=VL.visible=false;return}
  for(let i=timers.length-1;i>=0;i--){timers[i].t-=dt}for(const x of timers.filter(x=>x.t<=0)){timers.splice(timers.indexOf(x),1);if(!G.dead)x.f()}
  if(G.dead){G.dead+=dt;const e=E1,q=G.dead;e.root.visible=true;e.pose(G,dt,false);hush.tick(dt);const fx=-Math.sin(P.yaw),fz=-Math.cos(P.yaw),h=hush.face,near=lerp(1.5,.62,clamp(q*q*8,0,1))-.14*clamp(q-.5,0,1),cy=1.62;
    e.root.position.x+=P.x+fx*near-h.x;e.root.position.z+=P.z+fz*near-h.z;e.root.position.y+=(cy-.02-h.y)*clamp(q*7,0,1);e.root.updateMatrixWorld(true);
    const s=.05*Math.max(0,1.8-q);cam.position.set(P.x,lerp(P.y,cy,clamp(q*7,0,1)),P.z);cam.rotation.set(lerp(P.pitch,0,clamp(q*9,0,1))+(Math.random()-.5)*s,P.yaw+(Math.random()-.5)*s,(Math.random()-.5)*s*2);
    aim.copy(cam.quaternion);torch(dt);flash.position.set(cam.position.x-fz*.12,cam.position.y+.18,cam.position.z+fx*.12);flash.target.position.set(P.x+fx*.7,1.6,P.z+fz*.7);flash.target.updateMatrixWorld();bounce.position.copy(cam.position).y-=.4;bounce.intensity=.12;flash.intensity=Math.random()<.16?1:7.5;lamps(dt);VR.visible=VL.visible=false;pu.red.value=clamp(G.dead-.6,0,.8);pu.fear.value=1;pu.dark.value=G.dead>1.7?0:1;
    if(G.dead>2.9&&G.mode=='play'){G.playing=false;S.tension(0);if(G.end=='bad')finish('bad');else{G.mode='dead';show('dead')}}return}
  if(G.win){G.win+=dt;P.yaw=lerpA(P.yaw,0,dt*3);cam.position.x=lerp(cam.position.x,6.75,dt*2);cam.position.z=Math.max(.3,cam.position.z-dt*.8);cam.rotation.set(0,P.yaw,0);doors(dt);lamps(dt);torch(dt);VR.visible=VL.visible=false;pu.white.value=clamp((G.win-1)/2.4,0,1);S.tension(0);if(G.win>7.5&&G.mode=='play')finish('good');return}
  if(G.mode!='play')return;
  player(dt);doors(dt);gadgets(dt);
  {const dx=E1.x-P.x,dz=E1.z-P.z,d=Math.hypot(dx,dz),sees=(dx*-Math.sin(P.yaw)+dz*-Math.cos(P.yaw))/(d||1)>.55&&G.L.los(P.x,P.z,E1.x,E1.z);G.statLook=sees?'hold':true}
  if(G.playing)E1.update(G,dt);if(E1.root.visible)hush.tick(dt);if(G.scare)scareTick(dt);torch(dt);lamps(dt);hands(dt);findTarget();cull(dt);
  const b=$('act');if(target){if(b.textContent!=target.s)b.textContent=target.s;b.classList.add('on')}else b.classList.remove('on');$('slats').classList.toggle('on',!!P.hidden);
  const ch=E1.state=='chase'||E1.state=='attack',calm=['statue','gone','sleep','plead'].includes(E1.state),pr=clamp(1-(E1.dist-2)/11,0,1);const th=ch?.6+.4*pr:['hunt','search'].includes(E1.state)?.25+.25*pr:calm?(G.scare?.5:E1.state=='plead'?.12:0):pr*.35;G.tension=lerp(G.tension||0,th,Math.min(1,dt*1.5));S.tension(G.tension);
  hb-=dt;if(hb<0){const f=Math.max(G.tension,P.hp<60?.6:0);hb=f>.12?lerp(1.05,.46,f):.5;if(f>.12)S.heart(.15+f*.75)}
  pu.fear.value=lerp(pu.fear.value,clamp(G.tension*.9-.15+(P.hp<50?.25:0),0,1),Math.min(1,dt*3));pu.red.value=Math.max(P.hp<50?.28+.08*Math.sin(t*6):0,pu.red.value-dt*.9);G.shakeV=Math.max(0,G.shakeV-dt*1.5);
  S.lp=P;S.listener(cam.position.x,cam.position.y,cam.position.z,-Math.sin(P.yaw),-Math.cos(P.yaw));S.monster(E1.x,E1.z,E1.phase,E1.state=='gone'||(E1.state=='statue'&&!G.scare)?0:ch?.9:.45);
  evT-=dt;if(evT<0){evT=10+Math.random()*16;if(K.awake&&Math.random()<.3)S.vox('c2',{x:P.x+(Math.random()-.5)*16,y:1,z:P.z+(Math.random()-.5)*16},.7,1);else S.clank()}if(Math.random()<dt*.15)S.drip();
  if(!K.seen.t3&&K.awake&&Math.hypot(P.x-27.2,P.z-1.6)<2.6&&!cur&&!tq.length&&once('t3'))talk('t3','m4');
  hudT-=dt;if(hudT<0){hudT=.25;hud();$('stam').style.width=P.stam+'%';$('stam').parentNode.style.opacity=P.stam<99?1:0;const r=regionAt(P.x,P.z);if(r!=G.reg){G.reg=r;$('loc').textContent=NAMES[r]||'';$('loc').classList.remove('sh');void $('loc').offsetWidth;$('loc').classList.add('sh');beats(r)}}
  if(fv!=ft){fv=fv>ft?Math.max(ft,fv-fr*dt):Math.min(ft,fv+fr*dt)}pu.dark.value=1-fv}
function finish(k){G.mode='win';G.playing=false;hush_();localStorage.removeItem(SAVE);const w=$('win');w.className='scr c on '+k;$('wt').textContent=k=='good'?'Good night, Toby':'Good morning, sleepyheads';$('wp').textContent=k=='good'?'Ending one of two. Hushabye never moved again. Somewhere behind you, Finch is still shouting at a door that will not open.':'Ending two of two. Three thousand toys opened their eyes at once. Toby had been keeping them asleep.';$('wn').textContent=`Tapes found: ${K.tapes.length} of 4`;show('win');if(k=='good'){w.style.background='#efe6d0';w.style.color='#2a2418'}else{w.style.background='#0b0403';w.style.color='#e8d8c0';S.vox('c1',null,.8,1)}}
const lerpA=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*Math.min(1,t);
function render(){R.info.reset();R.setRenderTarget(rt);R.autoClear=true;R.render(scene,cam);if(VR.visible||VL.visible){R.autoClear=false;R.clearDepth();R.render(vs,vcam);R.autoClear=true}R.setRenderTarget(null);R.render(pScene,pCam)}
Object.assign(G,{step,render,R,cam,talk,finish,die,hush,items:()=>items,interact:()=>{findTarget();interact()},target:()=>{findTarget();return target},start,begin,world,spawn,wake,bad,good,gmb,V,far,quiet:hush_,cur:()=>cur,tq:()=>tq,E:()=>E1,hands});
Object.defineProperty(G,'K',{get:()=>K,set:v=>{K=v}});
// ---- input
const nub=$('nub'),base=$('base');let lookId=null,lp=null;const RAD=58;
canvas.addEventListener('pointerdown',e=>{if(G.mode!='play')return;if(e.pointerType=='mouse'){if(!document.pointerLockElement)canvas.requestPointerLock?.();return}
  if(e.clientX<innerWidth*.42&&stick.id==null){stick.id=e.pointerId;stick.ox=e.clientX;stick.oy=e.clientY;base.style.left=e.clientX+'px';base.style.top=e.clientY+'px';base.classList.add('on')}else if(lookId==null){lookId=e.pointerId;lp=[e.clientX,e.clientY]}});
addEventListener('pointermove',e=>{if(e.pointerId===stick.id){let x=(e.clientX-stick.ox)/RAD,y=(e.clientY-stick.oy)/RAD;const l=Math.hypot(x,y);if(l>1){x/=l;y/=l}const d=l<.12?0:1;stick.x=x*d;stick.y=y*d;nub.style.transform=`translate(${x*RAD}px,${y*RAD}px)`}else if(e.pointerId===lookId){const k=900/Math.max(600,innerWidth);lookD.x+=(e.clientX-lp[0])*k;lookD.y+=(e.clientY-lp[1])*k;lp=[e.clientX,e.clientY]}else if(document.pointerLockElement){lookD.x+=e.movementX*.5;lookD.y+=e.movementY*.5}});
const up=e=>{if(e.pointerId===stick.id){stick.id=null;stick.x=stick.y=0;nub.style.transform='';base.classList.remove('on')}if(e.pointerId===lookId)lookId=null};addEventListener('pointerup',up);addEventListener('pointercancel',up);
const tap=(id,f)=>$(id).addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();f(e)});
const light=()=>{P.light=!P.light;S.click()};const crouch=()=>{P.crouch=!P.crouch;$('bc').classList.toggle('a',P.crouch);if(P.crouch){P.run=false;$('br').classList.remove('a')}};const run=()=>{P.run=!P.run;if(P.run&&P.crouch)crouch();$('br').classList.toggle('a',P.run)};
tap('act',()=>interact());tap('bl',light);tap('bc',crouch);tap('br',run);tap('bp',()=>pause());tap('skip',begin);
addEventListener('keydown',e=>{if(e.repeat)return;keys[e.code]=1;if(G.mode=='play'){if(G.intro&&(e.code=='Space'||e.code=='Enter')){begin();return}if(e.code=='KeyE')interact();if(e.code=='KeyF')light();if(e.code=='KeyC')crouch();if(e.code=='Escape')pause()}});addEventListener('keyup',e=>{keys[e.code]=0});
function pause(){if(G.mode!='play'||G.dead||G.win)return;G.mode='pause';G.was=G.playing;G.playing=false;stick.id=null;stick.x=stick.y=0;lookId=null;base.classList.remove('on');show('pause');S.ok&&S.c.suspend()}
function resume(){S.ok&&S.c.resume();last=performance.now();G.mode='play';G.playing=G.was;show(null)}
window.onAppPause=()=>{if(G.mode=='play')pause();S.ok&&S.c.suspend()};window.onAppResume=()=>{if(G.mode!='pause'&&S.ok)S.c.resume()};
window.onBack=()=>{if(G.mode=='play'){pause();return 1}if($('set').classList.contains('on')||$('cred').classList.contains('on')){back();return 1}if(G.mode=='pause'){resume();return 1}return G.mode=='menu'?0:1};
document.addEventListener('visibilitychange',()=>document.hidden?window.onAppPause():window.onAppResume());
const back=()=>show(G.mode=='pause'?'pause':'menu');
const on=(id,f)=>$(id).addEventListener('click',()=>{S.init();if(G.mode!='pause')S.ui();f()});
on('play',()=>start(false));on('cont',()=>start(true));on('mset',()=>show('set'));on('mcred',()=>show('cred'));on('sb',()=>{S.ok&&G.mode=='pause'&&S.c.suspend();back()});on('cb',back);
$('pr').addEventListener('click',resume);on('ps',()=>{S.ok&&S.c.suspend();show('set')});
const toMenu=()=>{S.ok&&S.c.resume();G.mode='menu';G.playing=false;G.dead=G.win=0;timers.length=0;hush_();G.scare=0;G.intro=0;$('skip').classList.remove('on');fv=ft=0;G.blackout=0;world();pu.red.value=pu.white.value=pu.fear.value=0;S.tension(0);menuScene();show('menu');last=performance.now()};$('pq').addEventListener('click',toMenu);$('dq').addEventListener('click',toMenu);$('wq').addEventListener('click',()=>{K=NEW();toMenu()});
function retry(){timers.length=0;G.scare=0;G.blackout=0;spawn();world();hud();show(null);G.mode='play';G.playing=true;fade(1,0,1.5);last=performance.now()}$('dr').addEventListener('click',retry);
const sq=()=>{document.querySelectorAll('#q button').forEach((b,i)=>b.classList.toggle('a',i==cfg.q))};document.querySelectorAll('#q button').forEach((b,i)=>b.addEventListener('click',()=>{cfg.q=i;scale=1;G.lowFur=0;saveCfg();sq();resize();hush.setShells(Q[i].fur);render()}));sq();
$('sens').value=cfg.sens;$('sens').addEventListener('input',e=>{cfg.sens=+e.target.value;saveCfg()});$('vol').value=cfg.vol;$('vol').addEventListener('input',e=>{cfg.vol=S.vol=+e.target.value;if(S.ok)S.master.gain.value=S.vol;saveCfg()});pu.ex.value=1.45*cfg.br;$('brt').value=cfg.br;$('brt').addEventListener('input',e=>{cfg.br=+e.target.value;pu.ex.value=1.45*cfg.br;saveCfg();render()});$('inv').checked=!!cfg.inv;$('inv').addEventListener('change',e=>{cfg.inv=e.target.checked?1:0;saveCfg()});
addEventListener('contextmenu',e=>e.preventDefault());
load().catch(e=>{console.error(e);$('ltxt').textContent='Could not load: '+e.message});
