import * as T from 'three';import {regionAt} from './level.js';
const V=new T.Vector3(),Q=new T.Quaternion(),Q2=new T.Quaternion(),UP=new T.Vector3(0,1,0);
export class Enemy{
  constructor(model,clips,cfg){Object.assign(this,cfg);this.root=new T.Group();this.root.add(model);this.model=model;this.mix=new T.AnimationMixer(model);this.act={};
    for(const c of clips){const n=c.name;if(c.name==this.names.walk&&this.hips){for(const t of c.tracks)if(t.name.includes('Hips')&&t.name.endsWith('position')){const z0=t.values[2];for(let i=2;i<t.values.length;i+=3)t.values[i]=z0}}this.act[n]=this.mix.clipAction(c)}
    this.head=model.getObjectByName(this.headName);this.x=this.z=0;this.yaw=0;this.vel=0;this.state='dormant';this.t=0;this.path=null;this.pi=0;this.look=0;this.lookP=0;this.cur=null;this.stepT=0;this.seen=0;this.last={x:0,z:0};this.alert=0;this.phase=0;this.door=null;this.busy=0;this.repath=0;this.vis=0;this.twitch=0;
    }
  play(k,fade=.25,once=false,sp=1){const a=this.act[this.names[k]];if(!a)return;if(this.cur===a&&!once)return a;a.reset();a.setLoop(once?T.LoopOnce:T.LoopRepeat);a.clampWhenFinished=once;a.timeScale=sp;a.enabled=true;a.fadeIn(fade).play();if(this.cur&&this.cur!==a)this.cur.fadeOut(fade);this.cur=a;this.curK=k;return a}
  place(x,z,yaw){this.x=x;this.z=z;this.yaw=yaw;this.path=null;this.vel=0}
  slip(G){this.sv=Math.max(1.2,this.vel);this.busy=0;this.door=null;this.vel=0;this.up=0;this.set('slip');this.play('fall',.12,true,1.15);G.onSlip()}
  set(s){if(this.state!=s){this.state=s;this.t=0;this.repath=0;this.path=null}}
  go(G,x,z){const p=G.L.path(this.x,this.z,x,z);this.path=p;this.pi=1;return p}
  hear(G,x,z,vol){if(!['patrol','hunt','search'].includes(this.state))return;const p=G.L.path(this.x,this.z,x,z);if(!p)return;if(p.len<vol*this.hearing){if(this.state=='dormant'&&p.len>vol*.5)return;this.last={x,z};if(this.state!='hunt')G.S.vox('g2',{x:this.x,z:this.z,y:2},.7);this.set('hunt')}}
  sees(G){const P=G.P;if(P.hidden)return false;const dx=P.x-this.x,dz=P.z-this.z,d=Math.hypot(dx,dz);if(d<1.4&&G.L.los(this.x,this.z,P.x,P.z))return true;const R=(P.light?15:8)*(P.crouch?.65:1)*this.sight;if(d>R)return false;let a=Math.atan2(dx,dz)-this.yaw;a=Math.atan2(Math.sin(a),Math.cos(a));if(Math.abs(a)>(this.state=='chase'?2:1.05))return false;return G.L.los(this.x,this.z,P.x,P.z)}
  update(G,dt){if(this.state=='off'||this.state=='gone'){this.root.visible=false;return}this.root.visible=true;this.t+=dt;const P=G.P,d=Math.hypot(P.x-this.x,P.z-this.z);this.dist=d;let want=0,face=null;
    const s=G.playing&&this.sees(G);this.vis=s?Math.min(1,this.vis+dt*(d<5?5:1.9)):Math.max(0,this.vis-dt*.8);if(s)this.last={x:P.x,z:P.z};
    const spotted=this.vis>=.9||(s&&d<2.2);
    const startChase=()=>{this.set(this.screamed>0?'chase':'scream');if(this.state=='scream'){this.screamed=18;G.S.vox('g3',{x:this.x,z:this.z,y:2},1);this.play('scream',.15,true,this.main?.55:1.5);G.onSpotted(this)}};
    this.screamed=Math.max(0,(this.screamed||0)-dt);
    if(this.busy>0){this.busy-=dt;if(this.door){const D=this.door;if(this.busy<=.25&&!D.open){D.open=1;D.vel=7;G.S.door({x:D.x,z:D.z},true);G.shake(.5/(1+d*.3))}if(this.busy<=0)this.door=null}}
    else switch(this.state){
      case'statue':this.play('idle',0,false,.05);break;
      case'plead':if(this.curK!='feed')this.play('feed',1.2,false,.35);face=[P.x,P.z];break;
      case'gone':break;
      case'lure':if(!this.path&&!this.arr){this.go(G,this.mb.fx,this.mb.fz);this.arr=1;if(!this.path)this.set('patrol')}else if(!this.path){this.arr=0;this.set('dance')}else want=this.huntV*1.15;if(this.mb&&!this.mb.on){this.arr=0;this.set('search');this.n=0}break;
      case'dance':{const b=Math.floor(this.t*1.87/4)%4;this.play(['dance','idle','dance','scream'][b],.25,false,[.9,2.4,1.5,2.2][b]);if(!G.end&&(!this.mb||!this.mb.on)){this.last={x:P.x,z:P.z};this.n=0;this.arr=0;this.set('hunt')}break}
      case'sit':this.play('idle',.4,false,.8);face=[P.x,P.z];break;
      case'slip':if(this.t<.5){const k=this.sv*(1-this.t);this.x+=Math.sin(this.yaw)*k*dt;this.z+=Math.cos(this.yaw)*k*dt;const p={x:this.x,z:this.z};G.L.collide(p,.35);this.x=p.x;this.z=p.z}if(this.t>3.7&&!this.up){this.up=1;this.play('idle',.7,false,1)}if(this.t>4.5){this.last={x:P.x,z:P.z};this.n=0;this.arr=0;this.set('hunt')}break;
      case'scream':face=[P.x,P.z];if(this.t>(this.main?1.1:2.2))this.set('chase');break;
      case'patrol':if(spotted)startChase();else{if(!this.path){if(this.t>this.wait){let b;for(let i=0;i<12;i++){const w=G.L.wps[Math.random()*G.L.wps.length|0];const q=Math.hypot(w[0]-P.x,w[1]-P.z);if(!b||Math.abs(q-(i%3?7:16))<Math.abs(b.q-7))b={w,q}}this.go(G,...b.w);this.wait=1+Math.random()*3.5}}else want=this.walkV}break;
      case'hunt':if(spotted)startChase();else{if(!this.path){if(!this.arr){this.go(G,this.last.x,this.last.z);this.arr=1;if(!this.path){this.set('search')}}else{this.arr=0;this.set('search');this.n=0}}else want=this.huntV}break;
      case'search':if(spotted)startChase();else if(!this.path){if(this.t>1.2){if(this.n++>4){this.set('patrol');this.wait=.5;break}this.t=0;for(let i=0;i<8;i++){const a=Math.random()*6.28,r=1.5+Math.random()*4,x=this.last.x+Math.cos(a)*r,z=this.last.z+Math.sin(a)*r;if(G.L.free(x,z)&&x>0&&z>0&&x<G.L.wx&&z<G.L.wz){const p=this.go(G,x,z);if(p&&p.len<9)break;this.path=null}}}}else want=this.huntV*.8;break;
      case'chase':{if(P.hidden&&!P.caughtHiding){this.set('hunt');this.arr=0;break}
        if(!s)this.seen+=dt;else this.seen=0;if(P.caughtHiding)this.last={x:P.hx,z:P.hz};else if(this.seen<1.1)this.last={x:P.x,z:P.z};
        if(this.seen>3.5&&!this.path||this.seen>9){this.seen=0;this.n=0;this.set('search');G.S.vox('g2',{x:this.x,z:this.z,y:2},.8);break}
        this.repath-=dt;if(this.repath<=0){this.repath=.3;this.go(G,this.last.x,this.last.z)}
        want=this.runV;const reach=P.caughtHiding?1.5:1.35;const tx=P.caughtHiding?P.hx:P.x,tz=P.caughtHiding?P.hz:P.z;
        if(Math.hypot(tx-this.x,tz-this.z)<reach&&(P.caughtHiding||G.L.los(this.x,this.z,P.x,P.z))){this.set('attack');this.hitDone=false;this.play('attack',.1,true,this.main?.85:1.6);G.S.swipe({x:this.x,z:this.z});G.S.vox('g1',{x:this.x,z:this.z,y:2},1)}break}
      case'attack':face=[P.x,P.z];if(!this.hitDone&&this.t>this.hitT){this.hitDone=true;if(d<1.9||P.caughtHiding)G.hurt(this)}if(this.t>this.hitT+.75)this.set('chase');break;
    }
    if(!['hunt','lure'].includes(this.state))this.arr=0;
    // follow the path, steering with a limited turn rate
    let des=this.yaw;if(this.path&&this.busy<=0){let n=this.path[this.pi];while(n&&Math.hypot(n[0]-this.x,n[1]-this.z)<(this.pi<this.path.length-1?.28:.2)){n=this.path[++this.pi]}
      if(!n){this.path=null;this.t=0;want=0}else{des=Math.atan2(n[0]-this.x,n[1]-this.z);
        for(const D of G.L.doors)if(!D.lock&&D.ang<.6&&Math.hypot(D.x-this.x,D.z-this.z)<1.15){const a=Math.atan2(D.x-this.x,D.z-this.z)-des;if(Math.cos(a)>.35){if(this.state=='chase'||this.state=='hunt'){if(!D.open){this.door=D;this.busy=this.state=='chase'?1.05:.9;this.play('attack',.12,true,.8);G.S.locked({x:D.x,z:D.z});want=0;this.vel=0}}else if(!D.open){D.open=1;D.vel=.4;G.S.door({x:D.x,z:D.z});this.busy=.9;want=0}else want=Math.min(want,.3)}}}}
    else want=0;
    if(face)des=Math.atan2(face[0]-this.x,face[1]-this.z);
    let dy=Math.atan2(Math.sin(des-this.yaw),Math.cos(des-this.yaw));const tr=(this.state=='chase'||this.state=='attack'?7.5:3.2)*dt;this.yaw+=T.MathUtils.clamp(dy*Math.min(1,dt*9),-tr,tr);
    want*=Math.max(.12,Math.cos(T.MathUtils.clamp(dy,-1.4,1.4)));this.vel+=(want-this.vel)*Math.min(1,dt*(want>this.vel?4:8));
    if(this.path&&this.vel>.01){const n=this.path[this.pi]||[this.x,this.z],l=Math.hypot(n[0]-this.x,n[1]-this.z)||1;const mx=(n[0]-this.x)/l,mz=(n[1]-this.z)/l;this.x+=mx*this.vel*dt;this.z+=mz*this.vel*dt}
    // keep the feet locked to ground speed
    if(!['attack','scream','statue','dance','sit','slip','plead','gone'].includes(this.state)&&this.busy<=0){if(this.vel<.12)this.play('idle',.35,false,.8);else if(this.vel>this.runAt&&this.act[this.names.run]){const a=this.play('run',.22);a.timeScale=this.vel/this.runSp}else{const a=this.play('walk',.3);a.timeScale=Math.max(.25,this.vel/this.walkSp)}}
    this.phase+=dt*(this.state=='chase'?5.5:2);
    this.stepT+=this.vel*dt;const sl=this.state=='chase'?1.75:1.1;if(this.stepT>sl){this.stepT-=sl;G.S.cue(G.job,{x:this.x,z:this.z,y:1},this.state=='chase'?.8:.5);G.S.bare({x:this.x,z:this.z,y:.1},this.main?(this.state=='chase'?1.1:.55):.4);if(this.state=='chase'&&d<7)G.shake(.05*(1-d/7)*2)}
    this.growlT=(this.growlT??4)-dt;if(this.growlT<0){this.growlT=this.state=='chase'?4+Math.random()*3:7+Math.random()*9;G.bark(this.state,d)}
    if(this.state!='gone')this.pose(G,dt,this.state=='statue'?G.statLook:s||this.state=='attack'||this.state=='scream')}
  pose(G,dt,lookAt){this.mix.update(dt);this.root.position.set(this.x,this.y||0,this.z);this.root.rotation.set(0,this.yaw,0);
    if(this.state=='dance'||this.state=='menu'){const b=this.t*1.87;this.root.position.y+=Math.abs(Math.sin(b*Math.PI))*.11;this.root.rotation.z=Math.sin(b*Math.PI)*.11;this.root.rotation.y=(this.mb&&!G.end?this.mb.r:this.yaw)+Math.sin(b*Math.PI/2)*.5+(b%16>14?(b%16-14)*Math.PI:0)}
    if(this.state=='slip'&&this.t<.5)this.root.position.y+=Math.sin(this.t/.5*Math.PI)*.5;this.root.updateMatrixWorld(true);if(!this.head)return;
    // procedural head tracking + unsettling twitches on top of the clip
    let ty=0,tp=0;if(lookAt==='hold')ty=this.look;else if(lookAt){ty=Math.atan2(G.P.x-this.x,G.P.z-this.z)-this.yaw;ty=T.MathUtils.clamp(Math.atan2(Math.sin(ty),Math.cos(ty)),-1,1)}else if(this.state=='search'||(this.state=='patrol'&&!this.path))ty=Math.sin(G.time*.9+this.x)*.85;
    this.twitch=Math.max(0,this.twitch-dt*7);if(Math.random()<dt*.35&&this.state!='chase')this.twitch=1;
    this.look+=(ty-this.look)*Math.min(1,dt*6);const roll=Math.sin(this.twitch*26)*.28*this.twitch;
    if(['dance','sit','slip','plead'].includes(this.state))return;
    this.head.parent.getWorldQuaternion(Q);Q2.setFromAxisAngle(UP,this.look*.8);const fw=V.set(Math.sin(this.yaw),0,Math.cos(this.yaw));Q2.multiply(new T.Quaternion().setFromAxisAngle(fw,roll));
    this.head.quaternion.premultiply(Q.clone().invert().multiply(Q2).multiply(Q))}
}
