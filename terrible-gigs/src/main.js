import * as T from 'three';import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {buildLevel,regionAt,NAMES,RH,JOBS} from './level.js';import {Sound} from './audio.js';import {Enemy} from './enemy.js';import {LITE,toLite,liteTree,flatten} from './lite.js';import {makeHush,dress} from './hush.js';import LINES from './lines.json';
const $=i=>document.getElementById(i),clamp=T.MathUtils.clamp,lerp=T.MathUtils.lerp,PI=Math.PI;
const cfg=Object.assign({q:0,sc:0,sens:1,vol:.9,inv:0,br:1,done:{}},JSON.parse(localStorage.getItem('tg')||'{}'));if(cfg.v!=2){cfg.v=2;cfg.q=0}const saveCfg=()=>localStorage.setItem('tg',JSON.stringify(cfg));
const S=new Sound();S.vol=cfg.vol;S.lite=LITE;
const keys={},stick={x:0,y:0,id:null},lookD={x:0,y:0};
const P={x:18,z:28.3,y:1.62,yaw:0,pitch:0,vx:0,vz:0,light:true,crouch:false,run:false,stam:100,hp:100,hidden:null,caughtHiding:false,hx:0,hz:0,bob:0,roll:0,stepS:1,sp:0};
let K={got:{},del:0,ban:0,seen:{}};
const G={P,S,L:null,playing:false,time:0,mode:'load',shakeV:0,job:0};window.__g=G;
G.shake=v=>{G.shakeV=Math.min(1.2,G.shakeV+v)};
const canvas=$('c');let R;
try{R=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',stencil:false})}catch(e){$('ltxt').textContent='This device does not support WebGL 2. Please update "Android System WebView" in the Play Store.';throw e}
R.outputColorSpace=T.LinearSRGBColorSpace;R.toneMapping=T.NoToneMapping;R.shadowMap.enabled=!LITE;R.shadowMap.type=T.PCFShadowMap;R.info.autoReset=false;
const scene=new T.Scene();scene.background=new T.Color(0x010203);scene.fog=new T.FogExp2(0x030405,.045);
const cam=new T.PerspectiveCamera(72,2,.05,45);cam.rotation.order='YXZ';scene.add(cam);
// ---- lights
const hemi=new T.HemisphereLight(0x8fa6c0,0x3a3228,LITE?.5:.34);scene.add(hemi);
const flash=new T.SpotLight(0xfff0d8,0,28,.66,.6,2);flash.castShadow=!LITE;flash.shadow.camera.near=.12;flash.shadow.camera.far=22;flash.shadow.bias=-.0006;flash.shadow.normalBias=.02;scene.add(flash,flash.target);
{const c=document.createElement('canvas');c.width=c.height=256;const q=c.getContext('2d');const g=q.createRadialGradient(128,128,0,128,128,128);for(const[a,b]of[[0,255],[.18,250],[.3,175],[.36,205],[.5,135],[.72,92],[.9,50],[1,0]])g.addColorStop(a,`rgb(${b},${b},${b})`);q.fillStyle=g;q.fillRect(0,0,256,256);q.globalAlpha=.07;q.strokeStyle='#000';for(let i=0;i<7;i++){q.lineWidth=2+i%3*3;q.beginPath();q.arc(128+Math.sin(i*2)*5,128+Math.cos(i*3)*5,16+i*15,0,7);q.stroke()}const t=new T.CanvasTexture(c);flash.map=t}
const bounce=new T.PointLight(0xffe6c8,0,6,2);if(!LITE)scene.add(bounce);
const pts=[0,1].map(()=>{const l=new T.PointLight(0xffd9a8,0,8.5,1.7);scene.add(l);return l});

// ---- first-person hands: drawn in their own pass so they never clip into walls
const vs=new T.Scene(),vcam=new T.PerspectiveCamera(50,2,.02,4),vk=new T.DirectionalLight(0xfff0dc,1),vh=new T.HemisphereLight(0x9fb4c8,0x3a2c20,.5);vk.position.set(-.6,1.1,.5);vs.add(vk,vh);
const VR=new T.Group(),VL=new T.Group(),VP=new T.Group();vs.add(VR,VL,VP);const V={act:0,walk:0,sx:0,sy:0,lift:0,pz:0};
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
const pScene=new T.Scene();pScene.add(quad);const pCam=new T.Camera(),pu=quad.material.uniforms;let rt,scale=LITE&&cfg.sc||1;
const Q=[{s:.5,sh:512,ms:0,fur:4},{s:.85,sh:1024,ms:2,fur:8},{s:1.15,sh:2048,ms:4,fur:12}];
// phone mode: the whole picture, final pass included, is drawn at a fixed small height and stretched by the browser
const LH=460;
function resize(){const w=innerWidth,h=innerHeight,q=Q[cfg.q];const dpr=Math.min(devicePixelRatio||1,2)*.75;const k=LITE?Math.min(LH*scale,h*(devicePixelRatio||1))/h:dpr*q.s*scale,W=Math.max(320,w*k|0),H=Math.max(160,h*k|0);if(LITE){R.setPixelRatio(1);R.setSize(W,H,false)}else{R.setPixelRatio(Math.min(devicePixelRatio||1,1.5));R.setSize(w,h,false)}rt?.dispose();rt=new T.WebGLRenderTarget(W,H,{type:R.extensions.has('EXT_color_buffer_float')||R.extensions.has('EXT_color_buffer_half_float')?T.HalfFloatType:T.UnsignedByteType,samples:q.ms});pu.t.value=rt.texture;pu.px.value.set(1/W,1/H);cam.aspect=vcam.aspect=w/h;cam.updateProjectionMatrix();vcam.updateProjectionMatrix();if(flash.shadow.mapSize.x!=q.sh){flash.shadow.mapSize.set(q.sh,q.sh);flash.shadow.map?.dispose();flash.shadow.map=null}}
addEventListener('resize',resize);
// ---- dust in the beam
const dustN=LITE?140:420,dg=new T.BufferGeometry();{const a=new Float32Array(dustN*3);for(let i=0;i<a.length;i++)a[i]=Math.random()*7;dg.setAttribute('position',new T.BufferAttribute(a,3))}
const dust=new T.Points(dg,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{o:{value:new T.Vector3()},t:{value:0},lp:{value:flash.position},ld:{value:new T.Vector3()},i:{value:1},s:{value:400}},
 vertexShader:`uniform vec3 o,lp,ld;uniform float t,i,s;varying float a;void main(){vec3 p=position+vec3(sin(t*.11+position.y*3.)*.5,t*-.03+sin(t*.2+position.x*5.)*.1,cos(t*.09+position.x*2.)*.5);p=mod(p-o+3.5,7.)-3.5+o;vec3 d=p-lp;float l=length(d);float c=dot(d/l,ld);a=i*smoothstep(.87,.99,c)*min(1.,.9/(l*l+.35))*(.35+.65*fract(position.x*37.));vec4 m=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=max(1.,s*.0032*(.6+fract(position.z*19.))/-m.z);}`,
 fragmentShader:'varying float a;void main(){vec2 d=gl_PointCoord-.5;float k=smoothstep(.5,.1,length(d));gl_FragColor=vec4(vec3(1.,.93,.8)*a*k*.55,1.);}'}));dust.frustumCulled=false;scene.add(dust);
// ---- loading
let done=0,total=1;const prog=()=>{done++;$('bar').style.width=(100*done/total)+'%'};
const tl=new T.TextureLoader(),gl=new GLTFLoader();
const tex=async(n,srgb)=>{const t=await tl.loadAsync('t/'+n+'.webp');t.wrapS=t.wrapT=T.RepeatWrapping;if(srgb)t.colorSpace=T.SRGBColorSpace;t.anisotropy=Math.min(8,R.capabilities.getMaxAnisotropy());prog();return t};
const bin=async n=>{const b=await(await fetch('m/'+n+'.bin')).arrayBuffer();prog();return b};
function norm(o,{h,w,ry=0}){const g=new T.Group(),i=new T.Group();i.add(o);i.rotation.y=ry;i.updateMatrixWorld(true);let b=new T.Box3().setFromObject(i),z=b.getSize(new T.Vector3());const k=h?h/z.y:w/Math.max(z.x,z.z);i.scale.setScalar(k);i.updateMatrixWorld(true);b=new T.Box3().setFromObject(i);const c=b.getCenter(new T.Vector3());i.position.set(-c.x,-b.min.y,-c.z);g.add(i);return g}
let mats,models={},E1,hush;
async function load(){
  const sets=['wall','night','paper1','paper2','paper3','brick','plaster','wood','conc','check','tile','metal','rust'],ms=['rig','boxes','cabinet','crate','door','jack','robot','rocking','teddy','train'],bs=['hush','handL'],vids=Object.keys(LINES);total=sets.length*3+ms.length+bs.length+vids.length+2;mats={};
  const jobs=[document.fonts.load('700 40px Tj'),document.fonts.load('400 40px Tj')];
  for(const n of sets)jobs.push((LITE?tex(n+'_d',1).then(d=>{prog();prog();return[d,null,null]}):Promise.all([tex(n+'_d',1),tex(n+'_n'),tex(n+'_a')])).then(([map,normalMap,a])=>{const me=n=='metal'||n=='rust';mats[n]=new T.MeshStandardMaterial({map,normalMap,roughnessMap:a,metalnessMap:me?a:null,metalness:me?.75:0,roughness:1,vertexColors:true,envMapIntensity:['wood','conc','check','tile'].includes(n)?.5:.25})}));
  jobs.push(tex('paper',1).then(map=>{mats.paper=new T.MeshStandardMaterial({map,roughness:.95,side:T.DoubleSide})}));
  const raw={},bn={};for(const n of ms)jobs.push(gl.loadAsync('m/'+(LITE&&['jack','rocking','train'].includes(n)?'lo/':'')+(LITE&&n=='robot'?'teddy':n)+'.glb').then(g=>{raw[n]=g;prog()}));for(const n of bs)jobs.push(bin(LITE&&n=='hush'?'lo/hush':n).then(b=>{bn[n]=b}));
  jobs.push(S.load(vids,prog));await Promise.all(jobs);
  mats.ceil=mats.plaster.clone();mats.ceil.color.set(0xa8a090);mats.trim=mats.wood.clone();mats.trim.color.set(0xa08468);mats.wood.color.set(0xe0b088);mats.brick.color.set(0xe8d0b8);mats.conc.color.set(0xd8d4cc);
  const N=(n,o)=>{models[n]=norm(raw[n].scene,o)};N('boxes',{w:1.35});N('cabinet',{h:2});N('crate',{w:1.3});N('jack',{h:.5});N('robot',{h:.5});N('rocking',{w:1.15});N('teddy',{h:.42});N('train',{w:.58});
  {const d=raw.door.scene,g=new T.Group();d.scale.set(1.5/2.1,2.53/3.46,1.35);g.add(d);models.door=g;d.traverse(m=>{if(m.isMesh)m.material.color.set(0xc8b090)})}
  const es=new T.Scene();es.background=new T.Color(0x14120f);const em=new T.Mesh(new T.BoxGeometry(6,.1,1),new T.MeshBasicMaterial({color:0xc8ae88}));em.position.y=4;es.add(em);const e2=em.clone();e2.position.set(5,1,3);es.add(e2);const pm=new T.PMREMGenerator(R);scene.environment=vs.environment=pm.fromScene(es,.05).texture;scene.environmentIntensity=.35;vs.environmentIntensity=.35;
  hush=makeHush(raw.rig,bn.hush,LITE?4:12);hush.setShells(Q[cfg.q].fur);G.hush=hush;
  E1=G.E1=new Enemy(hush.root,raw.rig.animations,{main:true,names:{walk:'step',run:'run',idle:'STATIK',attack:'ATACK2',scream:'STATIK2',feed:'FTAC4',fall:'DEAD1',dance:'ATACK1'},headName:'Bone006_2',walkSp:2.35,runSp:6.9,walkV:1.0,huntV:1.75,runV:3.45,runAt:2.6,hearing:.9,sight:.8,hitT:.34});
  scene.add(E1.root);loadJob(0);buildHands(bn);resize();world();menuScene();
  if(R.compileAsync){await R.compileAsync(scene,cam);await R.compileAsync(vs,vcam)}prog();
  $('load').classList.add('off');show('menu');G.mode='menu';last=performance.now();requestAnimationFrame(loop)}
function loadJob(j){const o=G.L;if(o){scene.remove(o.group);for(const t of o.tex)t.dispose();o.group.traverse(m=>{if(m.isMesh&&!m.userData.keep){let shared=false;for(const k in models)0;if(m.geometry&&!SH.has(m.geometry))m.geometry.dispose()}})}else for(const k in models)models[k].traverse(m=>m.geometry&&SH.add(m.geometry));
  G.job=j;let sd=11+j*7;const rng=()=>{sd=(sd*16807)%2147483647;return sd/2147483647};G.L=buildLevel(scene,mats,models,rng,j);G.L.pack();dress(hush,j);cullT=0}
const SH=new Set();
function meshBin(b,m){const n=new Uint32Array(b,0,1)[0],h=JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n)));let o=4+n;const F=()=>{const a=new Float32Array(b,o,h.n*3);o+=h.n*12;return new T.BufferAttribute(a,3)};const g=new T.BufferGeometry();g.setAttribute('position',F());g.setAttribute('normal',F());g.setAttribute('color',F());g.setIndex(new T.BufferAttribute(new Uint32Array(b,o,h.t*3),1));return new T.Mesh(g,m)}
function buildHands(bn){const gm=new T.MeshStandardMaterial({vertexColors:true,roughness:.62,color:0x9a8478,side:T.DoubleSide});const r=meshBin(bn.handL,gm),l=new T.Mesh(r.geometry,gm);l.scale.x=-1;VR.add(r);VL.add(l);
  const st=(c,r=.5,m=0)=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:m}),cy=(p,a,b,h,x,y,z,m)=>{const o=new T.Mesh(new T.CylinderGeometry(a,b,h,22),m);o.rotation.x=PI/2;o.position.set(x,y,z);p.add(o);return o};
  const t=new T.Group();t.position.set(0,-.047,-.07);VR.add(t);cy(t,.016,.016,.17,0,0,.01,st(0x1a1b1e,.4,.4));cy(t,.018,.029,.05,0,0,-.1,st(0xc8a030,.35,.3)).rotation.x=-PI/2;V.le=cy(t,.026,.026,.004,0,0,-.126,new T.MeshBasicMaterial({color:0xfff2d0}));
  const w=new T.Group();w.position.set(.004,-.04,-.1);w.rotation.set(.15,0,0);VL.add(w);const b=new T.Mesh(new T.BoxGeometry(.078,.012,.155),st(0x141518,.3));w.add(b);const c=document.createElement('canvas');c.width=256;c.height=512;const q=c.getContext('2d');q.fillStyle='#2a8a62';q.fillRect(0,0,256,512);q.fillStyle='#f4ecd4';q.textAlign='center';q.font='700 46px Tj,sans-serif';q.fillText('GigGhoul',128,80);q.beginPath();q.arc(128,210,72,PI,0);q.lineTo(200,300);for(let i=0;i<4;i++)q.quadraticCurveTo(182-i*36,270,164-i*36,300);q.fill();q.fillStyle='#2a8a62';for(const x of[102,154]){q.beginPath();q.arc(x,205,13,0,7);q.fill()}q.fillStyle='#f4ecd4';q.font='700 30px Tj,sans-serif';q.fillText('On call',128,370);q.font='400 26px Tj,sans-serif';q.fillText('Tips: none',128,410);const tx=new T.CanvasTexture(c);tx.colorSpace=T.SRGBColorSpace;V.scr=new T.Mesh(new T.PlaneGeometry(.07,.145),new T.MeshBasicMaterial({map:tx}));V.scr.rotation.x=-PI/2;V.scr.position.y=.0068;w.add(V.scr);
  VP.add(mk.pizza());VP.children[0].scale.setScalar(.62);for(const g of[VR,VL,VP])liteTree(g)}
// ---- things to find, all modelled in code
const mk={};{const st=(c,r=.5,m=0,o={})=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:m,envMapIntensity:m?2:.6,...o}),me=(g,geo,m,x=0,y=0,z=0,rx=0,ry=0,rz=0)=>{const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.rotation.set(rx,ry,rz);o.castShadow=true;g.add(o);return o},G_=()=>new T.Group(),cyl=(a,b,h,n=20)=>new T.CylinderGeometry(a,b,h,n),box=(a,b,c)=>new T.BoxGeometry(a,b,c);
  const lab=(t,w,h,bg,fg,f=60)=>{const c=document.createElement('canvas');c.width=256;c.height=256*h/w|0;const q=c.getContext('2d');q.fillStyle=bg;q.fillRect(0,0,256,c.height);q.fillStyle=fg;q.textAlign='center';q.font=`700 ${f}px Tj,sans-serif`;t.split('\n').forEach((l,i,a)=>q.fillText(l,128,c.height/2+f*.34+(i-(a.length-1)/2)*f));const x=new T.CanvasTexture(c);x.colorSpace=T.SRGBColorSpace;return st(0xffffff,.7,0,{map:x})};
  mk.milk=()=>{const g=G_();me(g,cyl(.05,.05,.17),st(0xf6f2e6,.15),0,.085);me(g,cyl(.022,.05,.06),st(0xf6f2e6,.15),0,.2);me(g,cyl(.026,.026,.025),st(0xb6402c,.4),0,.24);return g};
  mk.teddy=()=>{const o=models.teddy.clone(true);return o};
  mk.book=()=>{const g=G_(),c=lab('GOODNIGHT,\nCRUNCHY\nBABYSITTER',.24,.32,'#7c2f3c','#f3dfa6',40);me(g,box(.24,.045,.32),st(0xe8e0cc,.9),0,.03);const t=me(g,new T.PlaneGeometry(.25,.33),c,0,.056,0,-PI/2);me(g,box(.25,.006,.33),st(0x7c2f3c),0,.004);me(g,box(.25,.006,.33),st(0x7c2f3c),0,.052);g.rotation.y=.3;return g};
  mk.form1=mk.form2=mk.form3=()=>{const g=G_(),m=lab('FORM 13\nI GIVE UP\n_______',.22,.3,'#f4f1e4','#b6402c',46);for(let i=0;i<4;i++)me(g,box(.22,.003,.3),st(0xf0ece0,.9),0,.003+i*.004,0,0,i*.05);me(g,new T.PlaneGeometry(.22,.3),m,0,.0185,0,-PI/2,0,.15);return g};
  mk.dip=()=>{const g=G_();me(g,cyl(.07,.055,.06),st(0xe8e4d4,.3),0,.03);me(g,cyl(.073,.073,.008),lab('DIP',.1,.1,'#4f8a4a','#fff',90),0,.064);return g};
  mk.napkins=()=>{const g=G_();for(let i=0;i<7;i++)me(g,box(.17,.008,.17),st(i%2?0xffffff:0xf0d8d8,1),0,.006+i*.009,0,0,i*.06);return g};
  mk.drink=()=>{const g=G_();me(g,cyl(.034,.034,.12),lab('FIZZ\nFIZZ',.2,.12,'#c0392b','#fff',58),0,.06);me(g,cyl(.034,.03,.008),st(0xc0c4c8,.3,.8),0,.124);return g};
  mk.pizza=()=>{const g=G_();me(g,box(.42,.05,.42),st(0xd8c6a0,.9),0,.025);me(g,new T.PlaneGeometry(.41,.41),lab('PIZZA\nOF DREAD',.4,.4,'#c9b48a','#a8281e',52),0,.0505,0,-PI/2);return g};
  mk.stand=()=>{const g=G_();me(g,cyl(.34,.34,.04,28),st(0x7a4a2a,.6),0,.78);me(g,cyl(.04,.05,.76,12),st(0x4a2c1a,.6),0,.39);me(g,cyl(.2,.22,.04,22),st(0x4a2c1a,.6),0,.02);return g};
  mk.slices=()=>{const g=G_();me(g,cyl(.2,.2,.02,28),st(0xd09a50,.8),0,.02);me(g,cyl(.18,.18,.022,28),st(0xe8b84a,.5),0,.024);for(let i=0;i<9;i++)me(g,cyl(.027,.027,.008,12),st(0xa03020,.5),Math.sin(i*2.4)*.14*(.3+i/11),.037,Math.cos(i*2.4)*.14*(.3+i/11));return g};
  mk.cake=()=>{const g=G_();me(g,cyl(.24,.24,.16,28),st(0x6a3a24,.8),0,.08);me(g,cyl(.25,.25,.05,28),st(0xf0a8b8,.5),0,.18);for(let i=0;i<8;i++)me(g,new T.SphereGeometry(.03,10,8),st(0xf6efe6,.5),Math.sin(i*.785)*.2,.215,Math.cos(i*.785)*.2);const e=me(g,new T.SphereGeometry(.045,14,10),st(0xf8f6f0,.15),.03,.23,.03);me(g,new T.SphereGeometry(.02,10,8),st(0x204a30,.1),.035,.245,.065);me(g,cyl(.01,.01,.12,8),st(0x2f6fb3),-.08,.27,-.03);const f=me(g,new T.ConeGeometry(.014,.045,8),new T.MeshBasicMaterial({color:0xffc050}),-.08,.355,-.03);f.castShadow=false;return g};
  const yel=st(0xf0c020,.55),brn=st(0x4a3410,.8),inn=st(0xf4eac0,.8);
  const arc=(r,a)=>new T.TorusGeometry(r,.022,8,14,a);
  mk.bunch=()=>{const g=G_();for(let i=0;i<3;i++){const b=me(g,arc(.12,2.1),yel,0,.1,-.045+i*.045,0,(i-1)*.22,PI+.52);b.scale.set(1,1,1);}me(g,cyl(.016,.02,.05,8),brn,-.115,.13,0,0,0,.5);return g};
  mk.peel=()=>{const g=G_();for(let i=0;i<4;i++){const s=new T.Group();s.rotation.y=i*PI/2+.3;const c=new T.CatmullRomCurve3([[0,.075,0],[.05,.07,0],[.11,.03,0],[.19,.008,0]].map(a=>new T.Vector3(...a)));const t=new T.TubeGeometry(c,10,.024,6);t.scale(1,1,1);const m=me(s,t,i%2?yel:yel);m.scale.z=1.25;me(s,new T.BoxGeometry(.1,.004,.03),inn,.12,.045,0,0,0,-.5);g.add(s)}me(g,cyl(.012,.018,.05,8),brn,0,.1,0);return g};
  const sh=new T.Shape();for(let i=0;i<10;i++){const r=i%2?.028:.065,a=i*PI/5+PI/2;sh[i?'lineTo':'moveTo'](Math.cos(a)*r,Math.sin(a)*r)}const sg=new T.ExtrudeGeometry(sh,{depth:.012,bevelEnabled:false}),sm=new T.MeshBasicMaterial({color:0xffd050});mk.star=()=>new T.Mesh(sg,sm)}
const WHAT={milk:['warm milk','kitchen'],teddy:['Teddy','bathroom'],book:['storybook','library'],form1:['form 13','archive'],form2:['form 13','copy room'],form3:['form 13','meeting room'],dip:['garlic dip','kitchen'],napkins:['napkins','laundry'],drink:['fizzy drink','room 1']};
let items=[],peels=[];const itemG=new T.Group();scene.add(itemG);const stars=new T.Group();for(let i=0;i<5;i++)stars.add(mk.star());stars.visible=false;scene.add(stars);
const put=(k,x,y,z,o={})=>{const g=liteTree(mk[k]());g.position.set(x,y,z);itemG.add(g);const it={k,x,y,z,obj:g,...o};if(o.mark){it.star=mk.star();it.star.position.set(x,y+.42,z);itemG.add(it.star)}items.push(it);return it};
function world(){const L=G.L,J=L.J;K={got:{},ban:1,seen:{}};G.st={slips:0,songs:0,caught:0,t:0,used:0};itemG.clear();items=[];peels=[];for(const k of J.need)put(k,...J.items[k],{mark:1,goal:1});for(const[x,z]of J.bananas)put('bunch',x,.02,z);
  for(const d of L.doors){d.open=0;d.ang=0;d.v=0}for(const r of L.radios){r.on=0;r.cool=0}G.awake=0;G.end=0;G.disco=0;G.time_=0;L.rebuild();placeMonster(0)}
function placeMonster(re){const L=G.L,J=L.J,ez=Math.min(4,G.st.caught);E1.runV=3.45-ez*.16;E1.sight=.8-ez*.07;E1.y=0;E1.mix.stopAllAction();E1.cur=null;E1.vis=0;E1.seen=0;E1.arr=0;E1.mb=null;if(!re||!G.awake){E1.place(...J.mon);E1.set('statue');return}
  const c=[...J.wps].sort((a,b)=>Math.hypot(b[0]-P.x,b[1]-P.z)-Math.hypot(a[0]-P.x,a[1]-P.z))[Math.random()*3|0];E1.place(...c,0);E1.state='';E1.set('patrol');E1.wait=1;E1.growlT=6;E1.graceT=0}
function spawn(){const s=G.L.J.start;P.x=s[0];P.z=s[1];P.yaw=s[2];P.pitch=0;P.vx=P.vz=0;P.hp=100;P.stam=100;P.hidden=null;P.caughtHiding=false;if(P.crouch)crouch();P.light=true;G.dead=0;G.tension=0;pu.red.value=pu.white.value=pu.fear.value=0;G.reg=null}
function menuScene(){const m=G.L.J.menu;E1.mix.stopAllAction();E1.cur=null;E1.y=0;E1.place(m[0]+1,m[1],0);E1.mb=null;E1.state='menu';E1.t=0;E1.play('dance',0,false,.9);for(const d of G.L.doors)d.open=0}
const SCR=['menu','set','cred','pause','dead','win'];function show(n){for(const s of SCR)$(s).classList.toggle('on',s==n);$('hud').classList.toggle('on',n==null);if(n=='menu')[0,1,2].forEach(j=>$('j'+j).classList.toggle('dn',!!cfg.done[j]));if(n=='dead'){const a=DEAD[G.job];$('dh').textContent=a[0];$('dp').textContent=a[1+(G.st.caught-1)%(a.length-1)]}}
const DEAD=[['Hugged to bits','Gerald is very sorry. He will make you a card.','Technically, that counts as bedtime.','Gerald has kept your shoes.'],['Fired','Please hand in your badge, your pass, and your skeleton.','Kevin would like feedback on how that went.','Your complaint has been filed under "lunch".'],['Extra crunchy','Brenda says you needed more salt.','On the bright side, she tipped. Over.','Nigel has saved you a seat at reception.']];
function goFull(){try{document.documentElement.requestFullscreen?.({navigationUI:'hide'})?.catch?.(()=>{})}catch{}}
let fv=0,ft=0,fr=1;function fade(a,b,t){fv=a;ft=b;fr=Math.abs(a-b)/t}
// ---- voices and subtitles: one line at a time, in game time
let tq=[],cur=null,note_=0;const once=(k,st=1)=>{if(K.seen[k])return false;K.seen[k]=1;return true};
function talk(...a){tq.push(...a)}
// something just happened: say it now and drop older chatter (anything the queue still had to do is done at once)
function react(...a){const todo=tq.filter(f=>typeof f=='function');hush_();for(const f of todo)f();tq.unshift(...a)}
function hush_(){tq=[];if(cur){try{cur.s?.stop()}catch{}cur=null}$('sub').classList.remove('on')}
function speech(dt){if(cur){cur.t-=dt;if(cur.c?.length>1&&cur.T-cur.t>cur.c[0][1]){cur.c.shift();sub(nm(cur.c[0][2]),cur.c[0][0],0)}if(cur.t>0)return;cur=null;$('sub').classList.remove('on')}
  if(!tq.length){if(note_>0){note_-=dt;if(note_<=0)$('sub').classList.remove('on')}return}const k=tq.shift();if(typeof k=='function'){k();return speech(0)}if(typeof k=='number'){cur={t:k};return}
  const l=LINES[k],pos=l[1]=='big'?{x:E1.x,z:E1.z,y:1.2}:null;cur={t:l[3]+.18,k,r:l[1]=='phone'||l[1]=='app',s:S.vox(k,pos,pos?1.5:1,l[1]=='big'||l[1]=='ghost'?.35:.06,5)};note_=0;cur.T=cur.t;cur.c=chunks(l);sub(nm(l[0]),cur.c[0][0])}
// long speeches are shown a sentence or two at a time, in step with the voice
function chunks(l){const o=[''];for(const s of l[2].match(/[^.!?]+[.!?]+/g)||[l[2]]){const t=s.trim();if(o.at(-1)&&o.at(-1).length+t.length>78)o.push(t);else o[o.length-1]+=(o.at(-1)?' ':'')+t}let n=0;return o.map(t=>{n+=t.length;return[t,l[3]*n/l[2].length,l[0]]})}
const nm=w=>w=='Monster'?['Gerald','Kevin','Brenda'][G.job]:w;
function sub(who,t,f){const e=$('sub');e.textContent='';if(who){const b=document.createElement('b');b.textContent=who;b.className=who;e.append(b,' ')}e.append(t);e.classList.add('on')}
function say(t,s=2.6){if(cur)return;sub('',t);note_=s}
function incid(k){if(!cur&&!tq.length)talk(k)}
const left=()=>G.L.J.need.filter(k=>!K.got[k]);
function goal(){if(G.end)return'';const l=left(),J=G.L.J;if(!l.length)return J.goal[2]+': '+['Gerald\'s bedroom','lobby','room 4'][G.job];return'Find: '+l.map(k=>`${WHAT[k][0]} (${WHAT[k][1]})`).join(', ')}
function hud(){const g=goal();if(G.gl!=g){G.gl=g;$('fz').textContent=g;$('top').classList.remove('sh');void $('top').offsetWidth;$('top').classList.add('sh')}$('bn').textContent=K.ban;$('bb').style.opacity=K.ban?1:.4}
const buzz=v=>{try{navigator.vibrate?.(v)}catch{}};
const INTRO=[['a1','a2','a3','a4'],['b1','b2','b3','b4'],['c1','c2']],GREET=[['a5','a6','a7','a8'],['b5','b6'],['c6','c7']],TIP=['a12','b10','c11'],GOT={milk:'a9',teddy:'a10',book:'a11',form1:'b7',form2:'b8',form3:'b9',dip:'c8',napkins:'c9',drink:'c10'},SHOUT=[['aa','ab','ac'],['ba','bb','bc'],['ca','cb','cc']];
function start(j){S.init();S.music?.disconnect?.();goFull();hush_();timers.length=0;if(G.job!=j)loadJob(j);world();spawn();hud();show(null);G.mode='play';last=performance.now();G.intro=1;G.playing=false;$('skip').classList.add('on');fv=ft=1;talk(.6,...INTRO[j].slice(0,2),.3,begin)}
function begin(){if(!G.intro)return;G.intro=0;G.playing=true;$('skip').classList.remove('on');hush_();fade(1,0,2);S.door({x:P.x,z:P.z+1.5},true);const r=INTRO[G.job].slice(2);talk(1,...(r.length?r:['c3','c4','c5']))}
// ---- the monster notices you
function wake(){if(G.awake||G.end)return;G.awake=1;if(cur&&tq.length)tq=tq.filter(k=>typeof k=='string'&&INTRO[G.job].includes(k)||['c4','c5'].includes(k));S.boing({x:E1.x,y:1.5,z:E1.z});
  talk(...GREET[G.job],()=>{if(E1.state=='statue'&&!G.end){E1.last={x:P.x,z:P.z};E1.arr=0;E1.screamed=9;E1.set('hunt')}},4,()=>{if(once('tip'))talk(TIP[G.job])})}
G.onSpotted=()=>{S.stinger(.3);S.boing({x:E1.x,y:1.5,z:E1.z},.5)};
let shoutI=0;G.bark=(s,d)=>{if(s=='chase'){const k=SHOUT[G.job][shoutI++%3];if(!cur&&!tq.length)talk(k);else S.vox('g2',{x:E1.x,z:E1.z,y:2},.7)}else if(['patrol','search','hunt'].includes(s)&&d<18){if(Math.random()<.4&&!cur&&!tq.length)talk(SHOUT[G.job][shoutI++%3]);else S.vox(Math.random()<.5?'g2':'g1',{x:E1.x,z:E1.z,y:2},.55)}};
G.onSlip=()=>{G.st.slips++;const p={x:E1.x,z:E1.z,y:1};S.whistle(0,p);later(.45,()=>{S.thud(p);G.shake(.5);buzz([40,30,90])});stars.visible=true;later(.55,()=>{if(!G.end&&!G.dead){react('e2',G.st.slips==1?'d5':G.st.slips%2?'d1':'e3')}});later(3.8,()=>{stars.visible=false})};
function drop(){if(!G.playing||G.dead||P.hidden||G.end)return;if(!K.ban){say('No bananas. Look for a bunch on the floor.');return}K.ban--;G.st.used++;V.act=1;const g=liteTree(mk.peel());const fx=Math.sin(P.yaw),fz=Math.cos(P.yaw),q={x:P.x+fx*.35,z:P.z+fz*.35};G.L.collide(q,.2);g.position.set(q.x,0,q.z);g.scale.setScalar(1.25);itemG.add(g);peels.push({x:q.x,z:q.z,obj:g,t:.15});S.whistle(1,null);hud()}
// ---- interaction
let target=null;
function findTarget(){target=null;if(G.end)return;if(P.hidden){target={t:'leave',s:'Leave'};return}let best=.5;const L=G.L,J=L.J,fx=-Math.sin(P.yaw),fz=-Math.cos(P.yaw);const chk=(x,z,r,o,b=0)=>{const dx=x-P.x,dz=z-P.z,d=Math.hypot(dx,dz);if(d>r)return;const k=(dx*fx+dz*fz)/(d||1)-d*.12+b;if(k>best){best=k;target=o}};
  for(const i of items)chk(i.x,i.z,2,{t:'item',i,s:i.goal?'Take the '+WHAT[i.k][0]:'Take bananas'},i.goal?.4:.15);
  for(const d of L.doors)chk(d.x,d.z,1.9,{t:'door',d,s:d.id=='exit'?'Leave':d.open?'Close':'Open'});
  for(const l of L.lockers)chk(l.x,l.z,1.7,{t:'hide',l,s:'Hide'});
  for(const m of L.radios)if(!m.on&&m.cool<=0)chk(m.x,m.z,2,{t:'radio',m,s:'Play party music'},.2);
  if(!left().length)chk(J.goal[0],J.goal[1],2.4,{t:'goal',s:J.goal[2]},.45)}
function interact(){if(!G.playing||G.dead)return;const a=target,L=G.L;if(!a)return;buzz(12);
  if(a.t=='leave'){const l=P.hidden;P.hidden=null;P.caughtHiding=false;P.x=l.fx;P.z=l.fz;S.door({x:l.x,z:l.z});noise(3.5);return}
  if(a.t=='hide'){const l=a.l;P.caughtHiding=E1.state=='chase'&&E1.vis>.3&&E1.seen<.7&&E1.dist<7;P.hidden=l;P.hx=l.fx;P.hz=l.fz;P.x=l.x;P.z=l.z;P.yaw=l.r+PI;P.pitch=0;P.vx=P.vz=0;S.door({x:l.x,z:l.z});if(E1.state=='chase'||!K.seen.coat){K.seen.coat=1;later(1,()=>incid('d2'))}return}
  if(a.t=='radio'){const m=a.m;m.on=24;G.st.songs++;S.click();S.music=S.disco({x:m.x,y:1,z:m.z},24);V.act=1;lure(m);return}
  if(a.t=='door'){const d=a.d,pos={x:d.x,z:d.z};if(d.id=='exit'){S.locked(pos);say(['Locked. And you have not been paid.','Locked until your resignation is processed.','Locked. Company policy: no pizza, no exit.'][G.job]);return}d.open=d.open?0:1;d.vel=P.crouch?.6:1.6;if(P.run&&!d.open){d.vel=8;S.door(pos,true);noise(8)}else{S.door(pos);noise(P.crouch?2:4.5)}return}
  if(a.t=='goal'){ending();return}
  const i=a.i;itemG.remove(i.obj);if(i.star)itemG.remove(i.star);items.splice(items.indexOf(i),1);S.pickup();V.act=1;
  if(i.k=='bunch'){K.ban+=2;S.squeak(null,.4);say('2 bananas. Drop one and run over it. No wait, the other way round.',3);hud();return}
  K.got[i.k]=1;hud();if(i.k=='teddy')S.squeak(null);react(GOT[i.k]);if(!G.awake)wake();else noise(20)}
const timers=[];const later=(t,f)=>timers.push({t,f});
function noise(v){if(G.awake)E1.hear(G,P.x,P.z,v)}
function lure(m){if(['statue','gone','kill','menu','sit','slip'].includes(E1.state)||G.end)return;const p=G.L.path(E1.x,E1.z,m.fx,m.fz);if(p&&p.len<40){E1.mb=m;E1.busy=0;E1.door=null;E1.state='';E1.set('lure');E1.arr=0;hush_();talk('e1')}}
// ---- endings: lights flicker, the monster sits down for a proper chat
function ending(){const L=G.L,J=L.J,j=G.job;G.end=1;hush_();hud();P.hidden=null;G.awake=1;for(const r of L.radios)r.on=0;S.music?.disconnect?.();G.blackout=1;S.power();stars.visible=false;
  later(.9,()=>{const[x,z]=J.end;E1.y=0;E1.place(x,z,Math.atan2(P.x-x,P.z-z));E1.mix.stopAllAction();E1.cur=null;E1.state='';E1.set('sit');G.look=1;S.boing({x,y:1,z},.5);if(j==1){const m=liteTree(mk.cake());const s=mk.stand();s.position.set(x+(P.x-x)*.45,0,z+(P.z-z)*.45);m.position.y=.8;s.add(m);itemG.add(s)}if(j==2){const m=liteTree(mk.slices());m.position.set(26.3,.77,2.3);itemG.add(m)}});
  const E=[['a13',.8,'a14',.6,'a15','a16'],['b11',.4,'b12','b13','b14',.5,'b15'],['c12',.4,'c13','c14','c15',.4,'c16','c17']][j];talk(1.5,...E.slice(0,-1),()=>{S.tada();party()},E.at(-1),4.5,()=>finish())}
// everybody dances, whatever just happened
function party(){G.end=2;E1.state='';E1.set('dance');later(1.3,()=>{if(G.end==2)S.music=S.disco(null,20)})}
G.hurt=e=>{if(G.dead||!G.playing||G.end)return;if(P.caughtHiding&&P.hidden){die(e);return}P.hp-=55;S.hit();S.boing(null,.5);S.vox('o2',null,.7,.1);buzz([80,30,80]);G.shake(.9);pu.red.value=.6;P.roll+=(Math.random()<.5?-1:1)*.22;const a=Math.atan2(P.x-e.x,P.z-e.z);P.vx+=Math.sin(a)*3.6;P.vz+=Math.cos(a)*3.6;if(P.hp<=0)die(e);else later(.8,()=>{if(once('degree'))incid('d6')})};
function die(e){G.dead=.001;G.killer=e;G.st.caught++;hush_();S.stinger(.7);S.vox(['ad','bd','cd'][G.job],null,1.5,.3);S.vox('o1',null,.5,.1);buzz([300,60,500]);P.light=true;$('hud').classList.remove('on');if(P.hidden){P.x=P.hx;P.z=P.hz;P.hidden=null}
  const fx=-Math.sin(P.yaw),fz=-Math.cos(P.yaw);let yaw=P.yaw;if(!G.L.free(P.x+fx*.9,P.z+fz*.9)){for(let i=1;i<9;i++){const a=P.yaw+i*PI/4;if(G.L.free(P.x-Math.sin(a)*.95,P.z-Math.cos(a)*.95)){yaw=a;break}}}
  P.yaw=yaw;e.y=0;e.place(P.x-Math.sin(yaw)*.95,P.z-Math.cos(yaw)*.95,yaw);e.state='kill';e.play('idle',.05,false,2.4);sub(['Gerald','Kevin','Brenda'][G.job],LINES[['ad','bd','cd'][G.job]][2])}
// the payslip
function finish(){S.music?.disconnect?.();G.mode='win';G.playing=false;G.disco=0;hush_();S.tension(0);cfg.done[G.job]=1;saveCfg();const s=G.st,m=n=>(n<0?'-':'')+'£'+Math.abs(n).toFixed(2),rows=[[['Babysitting, one night','Night guard, one shift','Pizza delivery, one'][G.job],40],['GigGhoul "existing" fee',-31.5],['Screaming during work hours',-6]];
  if(s.used)rows.push([`Bananas dropped, ${s.used}`,-.3*s.used]);if(s.slips)rows.push([`Slapstick bonus, ${s.slips}`,1.5*s.slips]);if(s.songs)rows.push([`Dancing with a customer, ${s.songs}`,-.75*s.songs]);if(s.caught)rows.push([`Being eaten on company time, ${s.caught}`,-2*s.caught]);
  const tot=rows.reduce((a,r)=>a+r[1],0),b=$('slip');b.textContent='';for(const[a,v]of[...rows,['You earned',tot]]){const d=document.createElement('div'),x=document.createElement('span'),y=document.createElement('span');x.textContent=a;y.textContent=m(v);d.append(x,y);b.append(d)}
  $('wp').textContent=tot<0?'You owe us money. Please bring it to the next job.':'Paid in vouchers. Vouchers not accepted anywhere.';$('wn').textContent=['Next: the night guard','Next: the pizza delivery','Next: the babysitter'][G.job];show('win')}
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
  if(Math.floor(P.bob)!=Math.floor(pb)&&v>.25){P.stepS*=-1;P.crouch?S.pizz(G.pz=(G.pz||0)+1):S.step({g:run?.75:.34,p:run?1.15:1});noise(run?11:P.crouch?.8:3.4);P.land=run?1:.5}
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
  const near=E1.dist<6&&!['statue','gone','dance','sit','slip'].includes(E1.state);if(Math.random()<dt*(near?2.5:.06))fk=.15+Math.random()*.4;fk=Math.min(1,fk+dt*9);
  const on=P.light&&G.mode!='menu'?1:0;const hl=Math.hypot(fwd.x,fwd.z)||1e-3;let hd=G.L.ray(hand.x,hand.z,fwd.x/hl,fwd.z/hl,12)/hl;if(fwd.y<-.01)hd=Math.min(hd,hand.y/-fwd.y);if(fwd.y>.01)hd=Math.min(hd,(RH-hand.y)/fwd.y);
  for(const e of[E1])if(e.root.visible){const dx=e.x-hand.x,dz=e.z-hand.z,q=Math.hypot(dx,dz);if(q<hd&&(dx*fwd.x+dz*fwd.z)/(q*hl)>.86)hd=Math.max(.35,q-.2)}
  const want=on*lerp(11,120,clamp(hd/4.5,0,1))*fk;fI=on?lerp(fI,want,Math.min(1,dt*14)):lerp(fI,0,Math.min(1,dt*40));flash.intensity=G.dead?30*(Math.random()<.14?.2:1):fI;
  const k=Math.max(.35,hd-.45);bounce.position.copy(hand).addScaledVector(fwd,k);bounce.intensity=lerp(bounce.intensity,on*fk*clamp(2.6/(1+hd*.55),0,2)*1.25,Math.min(1,dt*10));
  const u=dust.material.uniforms;u.o.value.copy(cam.position);u.t.value=G.time;u.ld.value.copy(fwd);u.i.value=fI/60;u.s.value=rt.height}
// ---- lamps
// party lighting while a boombox plays nearby
const DC=(t,s)=>{const c=new T.Color().setHSL((Math.floor(t*1.87)*.29+s*.13)%1,.95,.5);return[c.r*1.6,c.g*1.6,c.b*1.6]};
function lamps(dt){const t=G.time;G.blackout=Math.max(0,(G.blackout||0)-dt);for(const l of G.L.lamps){let v=0;if(l.mode==2)v=.74+.05*Math.sin(t*9+l.seed);else if(l.mode==1){const a=Math.sin(t*1.1+l.seed)+Math.sin(t*2.7+l.seed*2);v=a>.35?(Math.sin(t*37+l.seed)+Math.sin(t*53)>-.3?1:.1):a>.1?(Math.random()<.25?.7:0):.12}
    if(G.blackout>0)v=0;const near=Math.hypot(l.x-E1.x,l.z-E1.z)<3.2&&!['menu','statue','gone','dance','sit','slip'].includes(E1.state);if(near&&v)v*=Math.random()<.5?.12:.9;
    if(v>.6&&l.v<.2&&G.mode=='play'&&Math.hypot(l.x-P.x,l.z-P.z)<8&&Math.random()<.4)S.buzz({x:l.x,y:2.7,z:l.z});l.v=v;const c=G.disco?DC(t,l.seed):l.c;l.m.color.setRGB(c[0]*v*1.9+.02,c[1]*v*1.9+.02,c[2]*v*1.9+.02);const rg=regionAt(cam.position.x,cam.position.z);l.d=Math.hypot(l.x-cam.position.x,l.z-cam.position.z)+(v<.03?50:0)+(regionAt(l.x,l.z)==rg?0:9)}
  const so=[...G.L.lamps].sort((a,b)=>a.d-b.d);pts.forEach((p,i)=>{const l=so[i];p.position.set(l.x,l.y-.1,l.z);p.color.setRGB(...(G.disco?DC(G.time,i*2):l.c));const f=regionAt(l.x,l.z)==regionAt(cam.position.x,cam.position.z)||G.L.los(l.x,l.z,cam.position.x,cam.position.z);p.intensity=f?l.v*15*clamp((17-l.d)/5,0,1):0});G.amb=pts[0].intensity/Math.max(1.5,pts[0].position.distanceTo(cam.position)**1.6)}
function doors(dt){for(const d of G.L.doors){{const diff=d.open-d.ang;if(Math.abs(diff)>.0005||Math.abs(d.v||0)>.001){const sp=d.vel||1.6;d.v=(d.v||0)+(diff*sp*9-(d.v||0)*(sp>4?4.5:5.5))*dt;d.ang+=d.v*dt;if(d.ang<0){d.ang=0;d.v*=-.25}if(d.ang>1.12){d.ang=1.12;d.v*=-.3}}}
  d.leaf.quaternion.copy(d.q0).multiply(Dq.setFromAxisAngle(d.axis,d.ang*1.62*d.dir))}}
const Dq=new T.Quaternion();
// ---- peels, boomboxes, hands
function gadgets(dt){const L=G.L,t=G.time;G.st.t+=dt;G.disco=G.end==2?1:0;
  for(const m of L.radios){if(m.on){m.on=Math.max(0,m.on-dt);if(!m.on)m.cool=12;const k=Math.abs(Math.sin(t*1.87*PI));m.obj.scale.set(1+k*.05,1-k*.06,1);m.sp.forEach(s=>s.scale.setScalar(1+k*.25));if(Math.hypot(m.x-P.x,m.z-P.z)<11)G.disco=1;if(E1.state=='dance'&&!G.saw&&E1.dist<8&&L.los(P.x,P.z,E1.x,E1.z)){G.saw=1;later(1.5,()=>{if(!cur)talk('d3',1.5,'d4')})}}else m.cool=Math.max(0,m.cool-dt);m.led.material.color.set(m.on?0xff40c0:m.cool>0?0x401010:0x40ff70)}
  for(const i of items)if(i.star){i.star.rotation.y+=dt*2.4;i.star.position.y=i.y+(i.k=='teddy'?.62:.42)+Math.sin(t*3)*.03}
  for(let i=peels.length-1;i>=0;i--){const p=peels[i];if(p.gone){p.gone+=dt;p.obj.position.y=Math.max(0,p.gone*3-p.gone*p.gone*5);p.obj.position.x+=p.vx*dt;p.obj.position.z+=p.vz*dt;p.obj.rotation.x+=dt*14;if(p.gone>.62){itemG.remove(p.obj);peels.splice(i,1)}continue}
    if(['chase','attack','hunt','patrol','search','lure'].includes(E1.state)&&(E1.busy<=0||E1.state=='attack')&&Math.hypot(p.x-E1.x,p.z-E1.z)<(E1.state=='chase'||E1.state=='attack'?.78:.55)){p.gone=.001;p.vx=-Math.sin(E1.yaw)*2;p.vz=-Math.cos(E1.yaw)*2;E1.slip(G)}}
  if(stars.visible){const f=hush.face;stars.children.forEach((s,i)=>{const a=t*3.4+i*1.257;s.position.set(f.x+Math.sin(a)*.42,f.y+.42+Math.sin(a*2)*.04,f.z+Math.cos(a)*.42);s.rotation.y=a*2})}
  if(G.end&&G.look){const dx=E1.x-P.x,dz=E1.z-P.z;P.yaw=lerpA(P.yaw,Math.atan2(-dx,-dz),dt*3);P.pitch=lerp(P.pitch,-.03,dt*2);P.vx*=.8;P.vz*=.8}}
function hands(dt){const a=P.amp||0,ph=P.bob*PI;V.sx=lerp(V.sx,clamp(-(P.yaw-(V.ly??P.yaw))/Math.max(dt,.004)*.012,-.05,.05),Math.min(1,dt*7));V.sy=lerp(V.sy,clamp((P.pitch-(V.lp??P.pitch))/Math.max(dt,.004)*.012,-.04,.04),Math.min(1,dt*7));V.ly=P.yaw;V.lp=P.pitch;
  const on=G.mode=='play'&&!G.dead&&!P.hidden&&!G.intro;V.lift=lerp(V.lift,on?1:0,Math.min(1,dt*5));V.act=Math.max(0,V.act-dt*2.4);const k=Math.sin(Math.min(1,V.act)*PI),run=(P.run&&P.sp>2.6)?1:0;V.r=lerp(V.r||0,run,Math.min(1,dt*6));const bx=Math.sin(ph)*.013*a*(1+V.r),by=-Math.abs(Math.cos(ph))*.012*a*(1+V.r)+Math.sin(G.time*1.6)*.0025;
  VR.position.set(.135+V.sx+bx-.04*k,-.115+by+V.sy-(1-V.lift)*.4+.02*k,-.4-.08*k);VR.rotation.set(.16+V.sy*2-.3*k,.14+V.sx*1.5,-.1+bx*2);V.le.material.color.setScalar(P.light?1:.08);
  const ta=cur?.r&&on?1:0;V.walk=lerp(V.walk,ta,Math.min(1,dt*(ta?5:3.5)));VL.position.set(-.15+V.sx*.8-bx,-.11+by+V.sy-(1-V.walk)*.4,-.37);VL.rotation.set(1.02+V.sy*2,-.35+V.sx,.3);VL.visible=V.walk>.02;VR.visible=V.lift>.02;
  const pz=G.job==2&&on&&!ta&&!G.end?1:0;V.pz=lerp(V.pz,pz,Math.min(1,dt*4));VP.visible=V.pz>.02;VP.position.set(-.2+V.sx-bx,-.17+by*1.5+V.sy-(1-V.pz)*.3,-.56);VP.rotation.set(.3+V.sy*2,.3+V.sx,bx*3-.05);
  const l=.14+(P.light?.62:0)+clamp(G.amb||0,0,1.2)*.9;vk.intensity=lerp(vk.intensity,l*1.5,Math.min(1,dt*8));vh.intensity=vk.intensity*.35;vs.environmentIntensity=.15+vk.intensity*.35}
// only draw the contents of rooms that can be seen from here
let cullT=0;const vis_=new Set();function cull(dt){cullT-=dt;if(cullT>0)return;cullT=.15;const L=G.L;
  const here=regionAt(cam.position.x,cam.position.z);vis_.clear();vis_.add(here);for(let k=0;k<2;k++)for(const d of L.doors){const a=d.o=='h'?regionAt(d.x,d.z-.7):regionAt(d.x-.7,d.z),b=d.o=='h'?regionAt(d.x,d.z+.7):regionAt(d.x+.7,d.z);const q=Math.hypot(d.x-cam.position.x,d.z-cam.position.z);if(d.ang>.03||(k==0&&q<5)){if(vis_.has(a))vis_.add(b);else if(vis_.has(b))vis_.add(a)}d.obj.visible=q<24&&(vis_.has(a)||vis_.has(b))}
  for(const[o,g]of L.cells)o.visible=vis_.has(g);hush.see(vis_.has(regionAt(E1.x,E1.z))||E1.dist<4||!!G.dead||G.mode=='menu');for(const i of items)i.obj.visible=vis_.has(regionAt(i.x,i.z));if(LITE)hemi.intensity=.5+Math.min(.9,bounce.intensity*.45);}
// ---- loop
let last=0,acc=0,fc=0,hudT=0,evT=6,hb=0;
let slow=0,good=0,cap=1.25,warm=4;
function loop(now){requestAnimationFrame(loop);if(LITE&&now-last<10)return;const raw=(now-last)/1000;last=now;if(raw>1||G.mode=='pause'){if(G.mode!='menu'&&raw<=1&&!G.pdrawn){render();G.pdrawn=1}return}G.pdrawn=0;G.real=Math.min(raw,.5);step(Math.min(raw,.05));G.real=0;render();
  acc+=raw;if(++fc>=(LITE?30:45)){const ms=acc/fc*1000;acc=fc=0;G.ms=ms;if(G.mode!='play'||G.noAdapt||warm-->0)return;if(LITE)pace(ms);else if(ms>24){if(scale>.6){scale-=.1;resize()}else if(!G.lowFur){G.lowFur=1;hush.setShells(4)}}}}
// keep close to 60 frames a second: two slow half-seconds in a row lower the resolution, a long smooth stretch raises it again, never past a size that was already too much
function pace(ms){if(ms>19.5){good=0;if(++slow<2&&ms<30)return;slow=0;if(scale>.6){cap=Math.min(cap,scale-.05);scale=Math.max(.55,scale-(ms>30?.2:.1))}else if(!G.lowFur){G.lowFur=1;hush.setShells(2);return}else return}else{slow=0;if(ms>17.6||++good<12||scale+.1>cap)return;good=0;scale+=.1}cfg.sc=scale;saveCfg();resize();warm=1}
function step(dt){G.time+=dt;const t=G.time;pu.time.value=t;
  if(G.mode=='menu'){E1.pose(G,dt,false);hush.tick(dt);E1.t+=dt;G.disco=1;const m=G.L.J.menu;cam.position.set(m[0]-.9+Math.sin(t*.13)*.1,1.35+Math.sin(t*.4)*.012,m[1]+3.1);cam.rotation.set(.0+Math.sin(t*.21)*.006,.0+Math.sin(t*.17)*.02,Math.sin(t*.3)*.006);lamps(dt);torch(dt);doors(dt);cull(dt);pu.dark.value=1;VR.visible=VL.visible=VP.visible=false;return}
  if(G.mode!='play'&&G.mode!='dead'&&G.mode!='win')return;
  if(G.mode=='play')speech(G.real||dt);
  if(G.intro){pu.dark.value=0;player(0);VR.visible=VL.visible=false;return}
  for(let i=timers.length-1;i>=0;i--){timers[i].t-=Math.min(.2,G.real||dt)}for(const x of timers.filter(x=>x.t<=0)){timers.splice(timers.indexOf(x),1);if(!G.dead)x.f()}
  if(G.dead){G.dead+=dt;const e=E1,q=G.dead;e.root.visible=true;e.pose(G,dt,false);hush.tick(dt);const fx=-Math.sin(P.yaw),fz=-Math.cos(P.yaw),h=hush.face,near=lerp(1.5,.62,clamp(q*q*8,0,1))-.14*clamp(q-.5,0,1),cy=1.62;
    e.root.position.x+=P.x+fx*near-h.x;e.root.position.z+=P.z+fz*near-h.z;e.root.position.y+=(cy-.02-h.y)*clamp(q*7,0,1);e.root.updateMatrixWorld(true);
    const s=.05*Math.max(0,1.8-q);cam.position.set(P.x,lerp(P.y,cy,clamp(q*7,0,1)),P.z);cam.rotation.set(lerp(P.pitch,0,clamp(q*9,0,1))+(Math.random()-.5)*s,P.yaw+(Math.random()-.5)*s,(Math.random()-.5)*s*2);
    aim.copy(cam.quaternion);torch(dt);flash.position.set(cam.position.x-fz*.12,cam.position.y+.18,cam.position.z+fx*.12);flash.target.position.set(P.x+fx*.7,1.6,P.z+fz*.7);flash.target.updateMatrixWorld();bounce.position.copy(cam.position).y-=.4;bounce.intensity=.12;flash.intensity=Math.random()<.16?1:7.5;lamps(dt);VR.visible=VL.visible=false;pu.red.value=clamp(G.dead-.6,0,.8);pu.fear.value=1;pu.dark.value=G.dead>1.7?0:1;
    if(G.dead>2.9&&G.mode=='play'){G.playing=false;S.tension(0);G.mode='dead';G.disco=0;show('dead');S.trombone()}return}
  if(G.mode!='play')return;
  player(dt);doors(dt);gadgets(dt);
  {const dx=E1.x-P.x,dz=E1.z-P.z,d=Math.hypot(dx,dz),sees=(dx*-Math.sin(P.yaw)+dz*-Math.cos(P.yaw))/(d||1)>.55&&G.L.los(P.x,P.z,E1.x,E1.z);G.statLook=sees?'hold':true}
  if(G.playing)E1.update(G,dt);if(E1.root.visible)hush.tick(dt);torch(dt);lamps(dt);hands(dt);findTarget();cull(dt);
  const b=$('act');if(target){if(b.textContent!=target.s)b.textContent=target.s;b.classList.add('on')}else b.classList.remove('on');$('slats').classList.toggle('on',!!P.hidden);
  const ch=E1.state=='chase'||E1.state=='attack',calm=['statue','gone','dance','sit','slip'].includes(E1.state),pr=clamp(1-(E1.dist-2)/11,0,1);const th=ch?.6+.4*pr:['hunt','search'].includes(E1.state)?.25+.25*pr:calm?0:pr*.35;G.tension=lerp(G.tension||0,th,Math.min(1,dt*1.5));S.tension(G.tension);
  hb-=dt;if(hb<0){const f=Math.max(G.tension,P.hp<60?.6:0);hb=f>.12?lerp(1.05,.46,f):.5;if(f>.12)S.heart(.15+f*.75)}
  pu.fear.value=lerp(pu.fear.value,clamp(G.tension*.9-.15+(P.hp<50?.25:0),0,1),Math.min(1,dt*3));pu.red.value=Math.max(P.hp<50?.28+.08*Math.sin(t*6):0,pu.red.value-dt*.9);G.shakeV=Math.max(0,G.shakeV-dt*1.5);
  S.lp=P;S.listener(cam.position.x,cam.position.y,cam.position.z,-Math.sin(P.yaw),-Math.cos(P.yaw));S.monster(E1.x,E1.z,E1.phase,['gone','statue','dance','sit','slip'].includes(E1.state)?0:ch?.7:.3);
  evT-=dt;if(evT<0){evT=14+Math.random()*18;S.clank()}if(!G.awake&&!G.intro&&E1.dist<6.5&&G.L.los(P.x,P.z,E1.x,E1.z))wake();
  hudT-=dt;if(hudT<0){hudT=.25;hud();$('stam').style.width=P.stam+'%';$('stam').parentNode.style.opacity=P.stam<99?1:0;const r=regionAt(P.x,P.z);if(r!=G.reg){G.reg=r;$('loc').textContent=NAMES[r]||'';$('loc').classList.remove('sh');void $('loc').offsetWidth;$('loc').classList.add('sh');0}}
  if(fv!=ft){fv=fv>ft?Math.max(ft,fv-fr*dt):Math.min(ft,fv+fr*dt)}pu.dark.value=1-fv}
const lerpA=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*Math.min(1,t);
function render(){R.info.reset();R.setRenderTarget(rt);R.autoClear=true;R.render(scene,cam);if(VR.visible||VL.visible){R.autoClear=false;R.clearDepth();R.render(vs,vcam);R.autoClear=true}R.setRenderTarget(null);R.render(pScene,pCam)}
Object.assign(G,{step,render,R,cam,talk,finish,die,drop,ending,interact:()=>{findTarget();interact()},target:()=>{findTarget();return target},start,begin,world,spawn,wake,loadJob,quiet:hush_,items:()=>items,cur:()=>cur,tq:()=>tq,left,menuScene,stars});Object.defineProperty(G,'K',{get:()=>K});
// ---- input
const nub=$('nub'),base=$('base');let lookId=null,lp=null;const RAD=58;
canvas.addEventListener('pointerdown',e=>{if(G.mode!='play')return;if(e.pointerType=='mouse'){if(!document.pointerLockElement)canvas.requestPointerLock?.();return}
  if(e.clientX<innerWidth*.42&&stick.id==null){stick.id=e.pointerId;stick.ox=e.clientX;stick.oy=e.clientY;base.style.left=e.clientX+'px';base.style.top=e.clientY+'px';base.classList.add('on')}else if(lookId==null){lookId=e.pointerId;lp=[e.clientX,e.clientY]}});
addEventListener('pointermove',e=>{if(e.pointerId===stick.id){let x=(e.clientX-stick.ox)/RAD,y=(e.clientY-stick.oy)/RAD;const l=Math.hypot(x,y);if(l>1){x/=l;y/=l}const d=l<.12?0:1;stick.x=x*d;stick.y=y*d;nub.style.transform=`translate(${x*RAD}px,${y*RAD}px)`}else if(e.pointerId===lookId){const k=900/Math.max(600,innerWidth);lookD.x+=(e.clientX-lp[0])*k;lookD.y+=(e.clientY-lp[1])*k;lp=[e.clientX,e.clientY]}else if(document.pointerLockElement){lookD.x+=e.movementX*.5;lookD.y+=e.movementY*.5}});
const up=e=>{if(e.pointerId===stick.id){stick.id=null;stick.x=stick.y=0;nub.style.transform='';base.classList.remove('on')}if(e.pointerId===lookId)lookId=null};addEventListener('pointerup',up);addEventListener('pointercancel',up);
const tap=(id,f)=>$(id).addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();f(e)});
const light=()=>{P.light=!P.light;S.click()};const crouch=()=>{P.crouch=!P.crouch;$('bc').classList.toggle('a',P.crouch);if(P.crouch){P.run=false;$('br').classList.remove('a')}};const run=()=>{P.run=!P.run;if(P.run&&P.crouch)crouch();$('br').classList.toggle('a',P.run)};
tap('act',()=>interact());tap('bl',light);tap('bc',crouch);tap('br',run);tap('bp',()=>pause());tap('skip',begin);tap('bb',()=>drop());
addEventListener('keydown',e=>{if(e.repeat)return;keys[e.code]=1;if(G.mode=='play'){if(G.intro&&(e.code=='Space'||e.code=='Enter')){begin();return}if(e.code=='KeyE')interact();if(e.code=='KeyF')light();if(e.code=='KeyC')crouch();if(e.code=='KeyQ')drop();if(e.code=='Escape')pause()}});addEventListener('keyup',e=>{keys[e.code]=0});
function pause(){if(G.mode!='play'||G.dead)return;G.mode='pause';G.was=G.playing;G.playing=false;stick.id=null;stick.x=stick.y=0;lookId=null;base.classList.remove('on');show('pause');S.ok&&S.c.suspend()}
function resume(){S.ok&&S.c.resume();last=performance.now();G.mode='play';G.playing=G.was;show(null)}
window.onAppPause=()=>{if(G.mode=='play')pause();S.ok&&S.c.suspend()};window.onAppResume=()=>{if(G.mode!='pause'&&S.ok)S.c.resume()};
window.onBack=()=>{if(G.mode=='play'){pause();return 1}if($('set').classList.contains('on')||$('cred').classList.contains('on')){back();return 1}if(G.mode=='pause'){resume();return 1}return G.mode=='menu'?0:1};
document.addEventListener('visibilitychange',()=>document.hidden?window.onAppPause():window.onAppResume());
const back=()=>show(G.mode=='pause'?'pause':'menu');
const on=(id,f)=>$(id).addEventListener('click',()=>{S.init();if(G.mode!='pause')S.ui();f()});
[0,1,2].forEach(j=>on('j'+j,()=>start(j)));on('mset',()=>show('set'));on('mcred',()=>show('cred'));on('sb',()=>{S.ok&&G.mode=='pause'&&S.c.suspend();back()});on('cb',back);
$('pr').addEventListener('click',resume);on('ps',()=>{S.ok&&S.c.suspend();show('set')});
const toMenu=()=>{S.ok&&S.c.resume();G.mode='menu';G.playing=false;G.dead=0;timers.length=0;hush_();G.intro=0;S.music?.disconnect?.();$('skip').classList.remove('on');fv=ft=0;G.blackout=0;if(G.job)loadJob(0);world();pu.red.value=pu.white.value=pu.fear.value=0;S.tension(0);menuScene();show('menu');last=performance.now()};$('pq').addEventListener('click',toMenu);$('dq').addEventListener('click',toMenu);$('wq').addEventListener('click',toMenu);$('wn').addEventListener('click',()=>start((G.job+1)%3));
function retry(){timers.length=0;spawn();K.ban=Math.max(K.ban,2);placeMonster(1);hud();show(null);G.mode='play';G.playing=true;fade(1,0,1.2);last=performance.now();if(K.seen.tip!=1){K.seen.tip=1;talk(.8,['a12','b10','c11'][G.job])}}$('dr').addEventListener('click',retry);
const sq=()=>{document.querySelectorAll('#q button').forEach((b,i)=>b.classList.toggle('a',i==cfg.q))};document.querySelectorAll('#q button').forEach((b,i)=>b.addEventListener('click',()=>{if(cfg.q==i)return;cfg.q=i;if((i==0)!=LITE){saveCfg();location.reload();return}scale=1;G.lowFur=0;saveCfg();sq();resize();hush.setShells(Q[i].fur);render()}));sq();
$('sens').value=cfg.sens;$('sens').addEventListener('input',e=>{cfg.sens=+e.target.value;saveCfg()});$('vol').value=cfg.vol;$('vol').addEventListener('input',e=>{cfg.vol=S.vol=+e.target.value;if(S.ok)S.master.gain.value=S.vol;saveCfg()});pu.ex.value=1.45*cfg.br;$('brt').value=cfg.br;$('brt').addEventListener('input',e=>{cfg.br=+e.target.value;pu.ex.value=1.45*cfg.br;saveCfg();render()});$('inv').checked=!!cfg.inv;$('inv').addEventListener('change',e=>{cfg.inv=e.target.checked?1:0;saveCfg()});
addEventListener('contextmenu',e=>e.preventDefault());
load().catch(e=>{console.error(e);$('ltxt').textContent='Could not load: '+e.message});
