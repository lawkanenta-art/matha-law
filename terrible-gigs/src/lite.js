// The phone renderer: one switch, cheap materials, and merging so that a whole room is a few draw calls.
import * as T from 'three';
const c=JSON.parse(localStorage.getItem('tg')||'{}');export const LITE=c.v!=2||!c.q;
const made=new WeakMap(),white=new T.Color(1,1,1);
// same look without normal, roughness and metalness maps
export function toLite(m){if(!LITE||!m.isMeshStandardMaterial||m.userData.L)return m;let o=made.get(m);if(!o){o=new T.MeshLambertMaterial({map:m.map,color:m.color,vertexColors:m.vertexColors,side:m.side,emissive:m.emissive,emissiveMap:m.emissiveMap,emissiveIntensity:m.emissiveIntensity,transparent:m.transparent,opacity:m.opacity});if(m.metalnessMap||m.metalness>.5)o.color=m.color.clone().multiplyScalar(m.map?.4:.75);made.set(m,o)}return o}
export const liteTree=g=>{if(LITE)g.traverse(o=>{if(o.material)o.material=toLite(o.material)});return g};
const flat=new T.MeshLambertMaterial({vertexColors:true}),byMap=new WeakMap();
const mapped=m=>{let o=byMap.get(m.map);if(!o)byMap.set(m.map,o=new T.MeshLambertMaterial({map:m.map,vertexColors:true,side:m.side}));return o};
/** Merge everything under `root` that never moves on its own. `skip(o)` leaves a subtree alone; `key(child)` splits the result (by room). Returns [mesh,key]. */
export function flatten(root,skip=()=>false,key=()=>0){root.updateMatrixWorld(true);const inv=new T.Matrix4().copy(root.matrixWorld).invert(),B=new Map(),M=new T.Matrix4(),v=new T.Vector3(),N=new T.Matrix3(),gone=[];
  const take=(o,k)=>{if(skip(o))return;if(o.isMesh&&!o.isInstancedMesh&&!o.isSkinnedMesh){const m=o.material,plain=LITE&&m.isMeshStandardMaterial&&!m.transparent&&!m.emissiveMap&&m.emissive.getHex()==0,to=plain?(m.map?mapped(m):m.side==T.DoubleSide?toLite(m):flat):toLite(m),bake=to===flat||(plain&&to.map);
      const id=k+to.uuid;let b=B.get(id);if(!b)B.set(id,b={k,to,bake,l:[],n:0,i:0,cast:false,rec:false});const g=o.geometry;M.multiplyMatrices(inv,o.matrixWorld);b.l.push([g,M.clone(),m]);b.n+=g.attributes.position.count;b.i+=g.index?g.index.count:g.attributes.position.count;b.cast||=o.castShadow;b.rec||=o.receiveShadow;gone.push(o)}
    for(const c of o.children)take(c,k)};
  for(const c of root.children)take(c,key(c));
  const out=[];for(const b of B.values()){const P=new Float32Array(b.n*3),Q=new Float32Array(b.n*3),U=b.to.map?new Float32Array(b.n*2):null,C=b.to.vertexColors?new Float32Array(b.n*3):null,I=b.n>65535?new Uint32Array(b.i):new Uint16Array(b.i);let p=0,q=0;
    for(const[g,m,mt]of b.l){const a=g.attributes,n=a.position.count,co=b.bake?toLite(mt).color:white,vc=mt.vertexColors&&a.color;N.getNormalMatrix(m);for(let i=0;i<n;i++){v.fromBufferAttribute(a.position,i).applyMatrix4(m).toArray(P,(p+i)*3);if(a.normal)v.fromBufferAttribute(a.normal,i).applyMatrix3(N).normalize().toArray(Q,(p+i)*3);if(U&&a.uv){v.set(a.uv.getX(i),a.uv.getY(i),0);if(mt.map?.matrixAutoUpdate===false||mt.map?.repeat.x!=1);U[(p+i)*2]=v.x;U[(p+i)*2+1]=v.y}if(C){const j=(p+i)*3;C[j]=co.r*(vc?a.color.getX(i):1);C[j+1]=co.g*(vc?a.color.getY(i):1);C[j+2]=co.b*(vc?a.color.getZ(i):1)}}
      const x=g.index,c=x?x.count:n,f=m.determinant()<0;for(let i=0;i<c;i+=3){const[s,t]=f?[2,1]:[1,2];I[q++]=p+(x?x.getX(i):i);I[q++]=p+(x?x.getX(i+s):i+s);I[q++]=p+(x?x.getX(i+t):i+t)}p+=n}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(P,3));g.setAttribute('normal',new T.BufferAttribute(Q,3));if(U)g.setAttribute('uv',new T.BufferAttribute(U,2));if(C)g.setAttribute('color',new T.BufferAttribute(C,3));g.setIndex(new T.BufferAttribute(I,1));const o=new T.Mesh(g,b.to);o.castShadow=b.cast;o.receiveShadow=b.rec;o.matrixAutoUpdate=false;out.push([o,b.k])}
  for(const o of gone)if(o.children.length){const g=new T.Group();g.position.copy(o.position);g.quaternion.copy(o.quaternion);g.scale.copy(o.scale);g.add(...o.children);o.parent.add(g);o.removeFromParent()}else o.removeFromParent();
  const prune=o=>{for(const c of[...o.children])if(!skip(c)){prune(c);if(c.isGroup&&!c.children.length&&!c.userData.keep)c.removeFromParent()}};prune(root);
  for(const[o]of out)root.add(o);return out}
