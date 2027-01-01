// Voices are recorded samples (www/v); effects, ambience and music are synthesised at run time.
export class Sound{
  constructor(){this.ok=false;this.vol=.9}
  init(){if(this.ok){this.c.resume();return}const c=this.c=new (window.AudioContext||window.webkitAudioContext)();this.ok=true;
    this.master=c.createGain();this.master.gain.value=this.vol;const cp=c.createDynamicsCompressor();cp.threshold.value=-14;cp.ratio.value=6;this.master.connect(cp).connect(c.destination);
    const n=this.n=c.createBuffer(1,c.sampleRate*3,c.sampleRate),d=n.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
    const ir=c.createBuffer(2,c.sampleRate*2.6,c.sampleRate);for(let k=0;k<2;k++){const q=ir.getChannelData(k);let lp=0;for(let i=0;i<q.length;i++){const t=i/c.sampleRate;const a=Math.min(.9,.25+t*.5);lp=lp*a+(Math.random()*2-1)*(1-a);q[i]=lp*Math.exp(-t*2.7)*(t<.012?0:1)}for(const e of[.017,.031,.047,.068])q[(e+k*.004)*c.sampleRate|0]+=.5}
    this.rev=c.createConvolver();this.rev.buffer=ir;const rg=c.createGain();rg.gain.value=.9;this.rev.connect(rg).connect(this.master);
    const ws=c.createWaveShaper(),cv=new Float32Array(1024);for(let i=0;i<1024;i++)cv[i]=Math.tanh((i/512-1)*5);ws.curve=cv;this.curve=cv;
    this.ambient()}
  noise(loop){const s=this.c.createBufferSource();s.buffer=this.n;s.loop=!!loop;s.playbackRate.value=.9+Math.random()*.2;return s}
  out(pos,g=1,wet=.35,dist=1.6){const c=this.c,G=c.createGain();G.gain.value=g;let e=G;if(pos){const p=c.createPanner();p.panningModel='HRTF';p.distanceModel='inverse';p.refDistance=dist;p.rolloffFactor=1.25;p.positionX.value=pos.x;p.positionY.value=pos.y??1.4;p.positionZ.value=pos.z;G.connect(p);e=p;G.pan=p}e.connect(this.master);const w=c.createGain();w.gain.value=wet;e.connect(w).connect(this.rev);return G}
  env(p,t,pts){p.cancelScheduledValues(t);p.setValueAtTime(pts[0][1],t+pts[0][0]);for(const[a,v]of pts.slice(1))p.linearRampToValueAtTime(v,t+a)}
  filt(type,f,q=1){const b=this.c.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;return b}
  burst(o,type,f,q,g,a,d,delay=0){const t=this.c.currentTime+delay,s=this.noise(),b=this.filt(type,f,q),G=this.c.createGain();G.gain.setValueAtTime(0,t);G.gain.linearRampToValueAtTime(g,t+a);G.gain.exponentialRampToValueAtTime(.0001,t+a+d);s.connect(b).connect(G).connect(o);s.start(t,Math.random()*2);s.stop(t+a+d+.05);return b}
  tone(o,type,f0,f1,g,a,d,delay=0){const t=this.c.currentTime+delay,s=this.c.createOscillator(),G=this.c.createGain();s.type=type;s.frequency.setValueAtTime(f0,t);s.frequency.exponentialRampToValueAtTime(f1,t+a+d);G.gain.setValueAtTime(0,t);G.gain.linearRampToValueAtTime(g,t+a);G.gain.exponentialRampToValueAtTime(.0001,t+a+d);s.connect(G).connect(o);s.start(t);s.stop(t+a+d+.05);return s}
  ambient(){const c=this.c,o=c.createGain();o.gain.value=.5;o.connect(this.master);o.connect(this.rev);
    const lfo=(p,f,a)=>{const l=c.createOscillator(),g=c.createGain();l.frequency.value=f;g.gain.value=a;l.connect(g).connect(p);l.start()};
    for(const[f,g]of[[36.7,.2],[38.9,.14],[55.3,.08],[73.1,.035]]){const s=c.createOscillator(),G=c.createGain();s.type='triangle';s.frequency.value=f;G.gain.value=g;lfo(G.gain,.03+Math.random()*.08,g*.7);s.connect(G).connect(o);s.start()}
    const w=this.noise(1),b=this.filt('bandpass',240,3),G=c.createGain();G.gain.value=.07;lfo(b.frequency,.06,110);lfo(G.gain,.09,.045);w.connect(b).connect(G).connect(o);w.start();
    const h=this.noise(1),hb=this.filt('highpass',5200),hg=c.createGain();hg.gain.value=.004;h.connect(hb).connect(hg).connect(o);h.start();
    // tension layer: dissonant cluster, driven by threat
    this.tens=c.createGain();this.tens.gain.value=0;this.tens.connect(this.master);this.tens.connect(this.rev);this.tf=this.filt('lowpass',500,2);this.tf.connect(this.tens);
    for(const f of[98,103.8,146.8,155.6,207,220.5]){const s=c.createOscillator();s.type='sawtooth';s.frequency.value=f;lfo(s.frequency,4+Math.random()*3,1.6);const g2=c.createGain();g2.gain.value=.035;s.connect(g2).connect(this.tf);s.start()}
    // monster breathing, always on and positioned in 3D
    this.mOut=this.out({x:0,y:1.8,z:0},0,.3,1.2);const mn=this.noise(1),f1=this.filt('bandpass',420,4),f2=this.filt('bandpass',1150,5),mg=this.mBreath=c.createGain();mg.gain.value=0;mn.connect(f1).connect(mg);mn.connect(f2).connect(mg);mg.connect(this.mOut);mn.start();this.mOut.gain.value=1}
  tension(v){if(!this.ok)return;const t=this.c.currentTime;this.tens.gain.setTargetAtTime(v*.55,t,.5);this.tf.frequency.setTargetAtTime(260+v*1900,t,.6)}
  listener(x,y,z,fx,fz){if(!this.ok)return;const l=this.c.listener;if(l.positionX){l.positionX.value=x;l.positionY.value=y;l.positionZ.value=z;l.forwardX.value=fx;l.forwardY.value=0;l.forwardZ.value=fz;l.upX.value=0;l.upY.value=1;l.upZ.value=0}else{l.setPosition(x,y,z);l.setOrientation(fx,0,fz,0,1,0)}}
  monster(x,z,ph,act){if(!this.ok)return;const p=this.mOut.pan;p.positionX.value=x;p.positionZ.value=z;this.mBreath.gain.setTargetAtTime((Math.max(0,Math.sin(ph))**2*.9+.04)*act,this.c.currentTime,.05)}
  step(k,pos){if(!this.ok)return;const o=this.out(pos,k.g,pos?.45:.22);const wob=.85+Math.random()*.3;this.burst(o,'lowpass',150*wob*(k.p||1),1.5,1.5,.004,.11);this.burst(o,'bandpass',900*wob,1.2,.24,.002,.05,.012);if(Math.random()<.45)this.burst(o,'highpass',3200,1,.07,.002,.07,.03)}
  bare(pos,g){if(!this.ok)return;const o=this.out(pos,g,.5,2);this.burst(o,'lowpass',110,2,2.4,.004,.16);this.burst(o,'bandpass',520,1.5,.5,.003,.07);this.burst(o,'bandpass',2600,3,.14,.01,.05,.05)}
  click(){if(!this.ok)return;const o=this.out(null,.5,.15);this.burst(o,'bandpass',3200,4,1.2,.001,.018);this.burst(o,'bandpass',2100,5,.8,.001,.022,.05)}
  ui(){if(!this.ok)return;this.tone(this.out(null,.15,.3),'sine',240,120,.6,.005,.12)}
  pickup(){if(!this.ok)return;const o=this.out(null,.35,.5);for(const[f,d]of[[1870,0],[2790,.02],[3920,.07]])this.tone(o,'sine',f,f*.995,.22,.002,.5,d);this.burst(o,'highpass',4000,1,.2,.002,.05)}
  paper(){if(!this.ok)return;const o=this.out(null,.3,.15);for(let i=0;i<7;i++)this.burst(o,'highpass',2400+Math.random()*2500,1,.4*Math.random()+.15,.01,.05,i*.045)}
  door(pos,slam){if(!this.ok)return;const c=this.c,o=this.out(pos,1,.6,2);if(!slam){const t=c.currentTime,s=c.createOscillator(),b=this.filt('bandpass',1100,7),G=c.createGain();s.type='sawtooth';s.frequency.setValueAtTime(70,t);for(let i=1;i<14;i++)s.frequency.linearRampToValueAtTime(55+Math.random()*75+i*4,t+i*.09);this.env(G.gain,t,[[0,0],[.1,.22],[.6,.1],[.9,.2],[1.25,0]]);b.frequency.setValueAtTime(700,t);b.frequency.linearRampToValueAtTime(1700,t+1.2);s.connect(b).connect(G).connect(o);s.start(t);s.stop(t+1.3);this.burst(o,'bandpass',1800,3,.5,.002,.05)}else{this.burst(o,'lowpass',210,1,4,.002,.35);this.burst(o,'bandpass',700,1,1.5,.002,.18);this.tone(o,'triangle',95,48,1.4,.002,.5);this.burst(o,'bandpass',2600,6,.5,.002,.3,.02)}}
  locked(pos){if(!this.ok)return;const o=this.out(pos,.9,.4);for(const d of[0,.11,.2]){this.burst(o,'bandpass',950,3,1.1,.002,.06,d);this.tone(o,'triangle',180,120,.3,.002,.07,d)}}
  voice(pos,o){ // layered throat: detuned saws through moving formants + breath noise + distortion
    if(!this.ok)return;const c=this.c,t=c.currentTime,{f0,f1,f2,dur,g,rough=1,dist=3,wet=.8}=o;const O=this.out(pos,g,wet,dist);const ws=c.createWaveShaper();ws.curve=this.curve;const G=c.createGain();this.env(G.gain,t,[[0,0],[dur*.1,1],[dur*.6,.75],[dur,0]]);ws.connect(G).connect(O);
    const mix=c.createGain();mix.gain.value=.5;const F=[[650,1500,520],[1250,2600,900],[2900,3700,2100]].map(([a,b,d],i)=>{const q=this.filt('bandpass',a,5);q.frequency.setValueAtTime(a,t);q.frequency.linearRampToValueAtTime(b,t+dur*.35);q.frequency.linearRampToValueAtTime(d,t+dur);const gg=c.createGain();gg.gain.value=[1.6,1.2,.8][i];mix.connect(q).connect(gg).connect(ws);return q});
    for(const k of[1,1.013,.503,1.498,2.03]){const s=c.createOscillator();s.type='sawtooth';s.frequency.setValueAtTime(f0*k,t);s.frequency.linearRampToValueAtTime(f1*k,t+dur*.3);s.frequency.linearRampToValueAtTime(f2*k,t+dur);const m=c.createOscillator(),mg=c.createGain();m.type='square';m.frequency.value=27+Math.random()*22;mg.gain.value=f0*.16*rough*k;m.connect(mg).connect(s.frequency);m.start(t);m.stop(t+dur);s.connect(mix);s.start(t);s.stop(t+dur)}
    const n=this.noise(1),ng=c.createGain();ng.gain.value=1.3;n.connect(ng).connect(mix);n.start(t,Math.random());n.stop(t+dur)}
  growl(p,g=.5){this.voice(p,{f0:52,f1:68,f2:44,dur:1.1+Math.random()*.6,g,rough:1.4,dist:2})}
  scream(p,g=1){this.voice(p,{f0:260,f1:690,f2:190,dur:1.9,g,rough:.8,dist:5,wet:1.1})}
  moan(p,g=.6){this.voice(p,{f0:110,f1:150,f2:82,dur:2.4,g,rough:.5,dist:3,wet:1.2})}
  jump(){if(!this.ok)return;this.scream(null,1);this.stinger(1);const o=this.out(null,1,.4);this.burst(o,'lowpass',90,1,4,.002,.8);this.tone(o,'sine',90,28,1.6,.003,1.1)}
  stinger(g=.7){if(!this.ok)return;const o=this.out(null,g*.5,1);for(const f of[466,494,523,740,784,1108,1175]){const s=this.tone(o,'sawtooth',f*.97,f*1.03,.12,.015,1.5);s.detune.value=Math.random()*40}this.tone(o,'sine',70,30,1.3,.005,1.2)}
  swipe(pos){if(!this.ok)return;const b=this.burst(this.out(pos,1,.2),'bandpass',500,1.2,1.6,.06,.16);b.frequency.linearRampToValueAtTime(2400,this.c.currentTime+.15)}
  hit(){if(!this.ok)return;const o=this.out(null,1,.25);this.burst(o,'lowpass',320,1,3,.002,.2);this.burst(o,'bandpass',1500,2,.9,.004,.12);this.tone(o,'sine',120,40,1.4,.002,.3);this.gasp(1)}
  heart(g){if(!this.ok)return;const o=this.out(null,g,.05);this.tone(o,'sine',62,36,1.6,.008,.13);this.tone(o,'sine',54,32,1.1,.008,.15,.2)}
  breath(inn,g){if(!this.ok)return;const o=this.out(null,g,.06);const b=this.burst(o,'bandpass',inn?1500:850,1.3,.5,inn?.28:.12,inn?.22:.5);this.burst(o,'bandpass',inn?2900:1900,2,.16,.2,.3)}
  gasp(g){this.breath(1,g)}
  clank(){if(!this.ok)return;const a=Math.random()*6.28,l=this.lp||{x:0,z:0},o=this.out({x:l.x+Math.cos(a)*14,y:2,z:l.z+Math.sin(a)*14},.9,1.6,4);const r=Math.random();if(r<.4){const f=180+Math.random()*260;for(const k of[1,2.76,5.4,8.9])this.tone(o,'sine',f*k,f*k*.998,.5/k,.002,1.6/Math.sqrt(k));this.burst(o,'bandpass',1200,2,.8,.002,.06)}else if(r<.7){for(let i=0;i<4;i++)this.burst(o,'lowpass',160,2,2.4,.004,.18,i*(.42+Math.random()*.1))}else this.voice({x:l.x+Math.cos(a)*18,y:2,z:l.z+Math.sin(a)*18},{f0:190,f1:240,f2:120,dur:2.6,g:.22,rough:.2,dist:4,wet:2})}
  drip(){if(!this.ok)return;const a=Math.random()*6.28,l=this.lp||{x:0,z:0},o=this.out({x:l.x+Math.cos(a)*6,y:.2,z:l.z+Math.sin(a)*6},.35,1.2,2);this.tone(o,'sine',900+Math.random()*500,1900+Math.random()*600,.5,.002,.06)}
  buzz(pos){if(!this.ok)return;const o=this.out(pos,.25,.2,1);this.tone(o,'sawtooth',120,120,.3,.002,.08);this.burst(o,'highpass',3000,1,.5,.001,.04)}
  power(){if(!this.ok)return;const o=this.out(null,.9,.8);this.door(null,1);this.tone(o,'sawtooth',28,100,.3,1.2,1.6);this.tone(o,'sawtooth',56,200,.12,1.4,1.5);this.burst(o,'lowpass',900,1,.6,1,1.4)}

  async load(ids,cb){this.raw={};this.b={};await Promise.all(ids.map(async k=>{this.raw[k]=await(await fetch('v/'+k+'.mp3')).arrayBuffer();cb&&cb()}))}
  async decode(){if(this.dec)return;this.dec=1;for(const k in this.raw){try{this.b[k]=await this.c.decodeAudioData(this.raw[k])}catch(e){console.error('audio',k,e)}}this.raw={}}
  vox(k,pos,g=1,wet=.45,dist=3.2){if(!this.ok||!this.b[k])return;const s=this.c.createBufferSource();s.buffer=this.b[k];if(pos)s.playbackRate.value=.94+Math.random()*.1;s.connect(this.out(pos,g,wet,dist));s.start();return s}
  bell(pos,g){if(!this.ok)return;const o=this.out(pos,g*.5,.6,3);for(let i=0;i<3;i++){const d=i*.045+Math.random()*.03,f=2350+Math.random()*420;for(const[k,a]of[[1,.3],[1.47,.18],[2.09,.1],[2.56,.06]])this.tone(o,'sine',f*k,f*k*.999,a,.001,.16,d)}}
  ratchet(n=7){if(!this.ok)return;const o=this.out(null,.55,.2);for(let i=0;i<n;i++){this.burst(o,'bandpass',2100+i*130,5,1.3,.001,.022,i*.075);this.burst(o,'lowpass',420,2,.9,.001,.03,i*.075+.01)}}
  pling(f,pos,g,d=0){const o=this.out(pos,g,.9,4);for(const[k,a,t]of[[1,.32,1.5],[2.01,.1,.9],[4.1,.09,.35],[6.3,.04,.14]])this.tone(o,'sine',f*k,f*k,a,.002,t,d)}
  lullaby(pos,g=.5,slow=1){if(!this.ok)return 0;const n=[[4,1],[4,1],[7,4],[4,1],[4,1],[7,4],[4,1],[7,1],[12,2],[11,2],[9,2],[9,2],[7,2],[2,1],[4,1],[5,2],[2,2],[2,1],[4,1],[5,4],[2,1],[5,1],[11,1],[9,1],[7,2],[11,2],[12,4]];let t=.05;for(const[p,l]of n){this.pling(523.25*2**(p/12),pos,g,t);if(l>1)this.pling(261.6*2**((p%12)/12),pos,g*.5,t);t+=l*.235*slow}return t}
  hum(pos){const c=this.c,o=this.out(pos,.35,.3,3);const s=c.createOscillator(),n=this.noise(1),f=this.filt('bandpass',330,1.2),G=c.createGain(),g2=c.createGain();s.type='sawtooth';s.frequency.value=49;G.gain.value=.16;g2.gain.value=.5;s.connect(G).connect(o);n.connect(f).connect(g2).connect(o);s.start();n.start();return o}
}
