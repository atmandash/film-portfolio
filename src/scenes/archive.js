// Scene 4: lost property. Endless shelves in the dark, one torch, one key.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SIMPLE } from '../film/stuff.js';
import { TORCHLIGHT, target } from '../film/camera.js';
import { word, measure } from '../film/letters.js';

export const AISLE = { half: 1.45, deep: 0.85, long: 46, bay: 2.3, levels: [0.16, 1.02, 1.88, 2.74, 3.6, 4.46], top: 7.5, start: 5 };
const DOOR = { z: -34, w: 0.56, h: 2.35 };

let seed = 7; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }, pick = (a) => a[Math.floor(rnd() * a.length)];

/* ---------- small modelling kit: every part carries its colour, roughness and metalness ---------- */
const part = (g, color, rough = 0.8, metal = 0) => {
  g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, c = new THREE.Color(color), t = new Float32Array(n * 3), s = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { t.set([c.r, c.g, c.b], i * 3); s.set([rough, metal], i * 2); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', g.attributes.position); o.setAttribute('normal', g.attributes.normal); o.setAttribute('tint', new THREE.BufferAttribute(t, 3)); o.setAttribute('skin', new THREE.BufferAttribute(s, 2)); return o;
};
const box = (w, h, d, x = 0, y = 0, z = 0, r = 0.006) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)).translate(x, y + h / 2, z);
const rod = (r, h, x = 0, y = 0, z = 0, r2 = r, n = 14) => new THREE.CylinderGeometry(r2, r, h, n).translate(x, y + h / 2, z);
const curve = (pts, r, n = 24, m = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n, r, m);
const turn = (pts, n = 24) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);

const THINGS = {
  carton: () => mergeGeometries([part(box(0.5, 0.36, 0.42), '#8a6238', 0.9), part(box(0.07, 0.364, 0.424, 0, 0, 0, 0.002), '#b0894f', 0.35), part(box(0.15, 0.1, 0.004, -0.13, 0.12, 0.211, 0.001), '#cfc8b8', 0.8)]),
  file: () => mergeGeometries([part(box(0.3, 0.3, 0.4), '#43484d', 0.85), part(box(0.31, 0.07, 0.41, 0, 0.235), '#4e5459', 0.8), part(box(0.12, 0.08, 0.004, 0, 0.08, 0.202, 0.001), '#d8d2c2', 0.8), part(new THREE.TorusGeometry(0.018, 0.004, 8, 18).translate(0, 0.05, 0.204), '#b9b9b0', 0.3, 1)]),
  case: () => mergeGeometries([part(box(0.62, 0.42, 0.2, 0, 0, 0, 0.035), '#5b2a18', 0.45), part(box(0.05, 0.426, 0.206, -0.17, 0, 0, 0.004), '#2b150c', 0.5), part(box(0.05, 0.426, 0.206, 0.17, 0, 0, 0.004), '#2b150c', 0.5), part(curve([[-0.08, 0.42, 0], [-0.07, 0.475, 0], [0.07, 0.475, 0], [0.08, 0.42, 0]], 0.011), '#2b150c', 0.5), ...[-0.17, 0.17].map((x) => part(box(0.045, 0.05, 0.012, x, 0.3, 0.104, 0.003), '#c39a4a', 0.28, 1))]),
  umbrella: () => mergeGeometries([part(rod(0.035, 0.6, 0, 0.12, 0, 0.012, 10), '#11151f', 0.6), part(rod(0.006, 0.9, 0, 0, 0), '#9a9a9a', 0.3, 1), part(curve([[0, 0.88, 0], [0, 0.98, 0], [0.03, 1.03, 0], [0.07, 1.0, 0], [0.075, 0.95, 0]], 0.012), '#6a4322', 0.4)]).rotateZ(0.32).translate(0, 0.02, 0),
  books: () => { let y = 0; return mergeGeometries(['#5d1f1f', '#1f3a4d', '#7a6a3a', '#2d4030', '#6b5b4b'].map((c, i) => { const h = 0.028 + rnd() * 0.03, w = 0.2 + rnd() * 0.05, g = part(box(w, h, 0.28, (rnd() - 0.5) * 0.03, y, (rnd() - 0.5) * 0.02, 0.003).rotateY((rnd() - 0.5) * 0.3), c, 0.7); y += h; return g; })); },
  lamp: () => mergeGeometries([part(rod(0.09, 0.02), '#1d3a34', 0.35), part(rod(0.007, 0.34), '#b08a45', 0.3, 1), part(turn([[0.02, 0.44], [0.05, 0.43], [0.12, 0.33], [0.125, 0.325]]), '#1f5a48', 0.25), part(turn([[0.0, 0.43], [0.045, 0.42], [0.115, 0.33]].reverse()), '#d8d0b8', 0.6)]),
  phones: () => mergeGeometries([part(new THREE.TorusGeometry(0.085, 0.009, 10, 30, Math.PI).translate(0, 0.09, 0), '#16181c', 0.4), ...[-1, 1].map((s) => part(new THREE.CylinderGeometry(0.045, 0.045, 0.035, 22).rotateZ(Math.PI / 2).translate(s * 0.085, 0.06, 0), '#24272d', 0.45)), ...[-1, 1].map((s) => part(new THREE.TorusGeometry(0.035, 0.013, 10, 22).rotateY(Math.PI / 2).translate(s * 0.063, 0.06, 0), '#0c0d10', 0.8))]).scale(1.2, 1.2, 1.2),
  ball: () => mergeGeometries([part(new THREE.IcosahedronGeometry(0.12, 5).translate(0, 0.12, 0), '#c2551f', 0.62), ...[[0, 0, 0], [Math.PI / 2, 0, 0], [0, Math.PI / 2, 0]].map(([x, y, z]) => part(new THREE.TorusGeometry(0.1195, 0.0022, 6, 48).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z))).translate(0, 0.12, 0), '#1a0d07', 0.8)), ...[-1, 1].map((k) => part(new THREE.TorusGeometry(0.098, 0.0022, 6, 40).translate(0, 0, k * 0.0685).rotateX(0.12 * k).translate(0, 0.12, 0), '#1a0d07', 0.8))]).rotateY(0.6),
  bottle: () => mergeGeometries([part(turn([[0, 0], [0.036, 0], [0.038, 0.01], [0.038, 0.2], [0.02, 0.245], [0.016, 0.26]]), '#2a5f86', 0.22), part(rod(0.018, 0.035, 0, 0.258), '#d9d9d9', 0.35)]),
  // a backpack: soft body, lid with a zip, front pocket, straps
  bag: () => { const body = new RoundedBoxGeometry(0.33, 0.45, 0.19, 7, 0.085), q = body.attributes.position; for (let i = 0; i < q.count; i++) { const y = q.getY(i) / 0.225, k = 1 - 0.13 * Math.max(0, y) ** 2 - 0.03 * Math.max(0, -y); q.setX(i, q.getX(i) * k); q.setZ(i, q.getZ(i) * (k - 0.04 * y)); } body.computeVertexNormals();
    const arch = (r, y, z, t, w = 1) => curve([[-r * w, y, z], [-r * w, y + r * 0.72, z + 0.004], [-r * 0.55 * w, y + r * 1.12, z + 0.002], [0, y + r * 1.2, z], [r * 0.55 * w, y + r * 1.12, z + 0.002], [r * w, y + r * 0.72, z + 0.004], [r * w, y, z]], t, 40, 6);
    return mergeGeometries([part(body.translate(0, 0.225, 0), '#33527f', 0.82), part(new RoundedBoxGeometry(0.25, 0.19, 0.07, 5, 0.032).translate(0, 0.125, 0.095), '#2b466e', 0.82), part(arch(0.128, 0.235, 0.0965, 0.0035), '#c9ccd2', 0.35, 1), part(arch(0.108, 0.105, 0.1305, 0.003, 1), '#c9ccd2', 0.35, 1), part(curve([[-0.045, 0.44, -0.01], [-0.04, 0.495, -0.01], [0.04, 0.495, -0.01], [0.045, 0.44, -0.01]], 0.009), '#15233a', 0.8), ...[-1, 1].map((k) => part(curve([[k * 0.1, 0.42, -0.085], [k * 0.15, 0.36, -0.13], [k * 0.155, 0.2, -0.13], [k * 0.13, 0.05, -0.09]], 0.014), '#1b2d49', 0.85)), part(box(0.055, 0.03, 0.004, 0.06, 0.17, 0.131, 0.001), '#d9cdb0', 0.7)]); },
  clock: () => mergeGeometries([part(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 36).rotateX(Math.PI / 2).translate(0, 0.13, 0), '#8f7440', 0.3, 1), part(new THREE.CylinderGeometry(0.115, 0.115, 0.052, 36).rotateX(Math.PI / 2).translate(0, 0.13, 0.001), '#e6e0cf', 0.5), part(box(0.007, 0.08, 0.004, 0, 0.13, 0.029, 0.001), '#111', 0.4), part(box(0.055, 0.007, 0.004, 0.026, 0.127, 0.029, 0.001), '#111', 0.4)]),
  helmet: () => mergeGeometries([part(new THREE.SphereGeometry(0.15, 30, 18, 0, Math.PI * 2, 0, Math.PI * 0.6).scale(1, 1, 1.12).translate(0, 0.07, 0), '#b9bec4', 0.22), part(new THREE.SphereGeometry(0.152, 24, 8, Math.PI * 0.2, Math.PI * 0.6, Math.PI * 0.32, Math.PI * 0.2).scale(1, 1, 1.12).translate(0, 0.07, 0), '#0b0d10', 0.12)]),
};
const TONES = { carton: ['#fff', '#e8d8c0', '#d6bfa0', '#c9b9a5'], file: ['#fff', '#c8d2d8', '#d8c8b8', '#9fb0a6'], case: ['#fff', '#8fa8b8', '#c8c0a0', '#a8604a', '#6a7a8a'], bag: ['#fff', '#ffb09a', '#a8d8b0', '#c8c8d8'], bottle: ['#fff', '#ff9a7a', '#a0ffb0'], helmet: ['#fff', '#ff8a70', '#8ab0ff'], ball: ['#fff', '#d8e0ff', '#ffe08a'] };

export function buildArchive(film, A) {
  const scene = new THREE.Scene(), { half, deep, long, bay, levels, start } = AISLE;
  const u = {
    uTorchPos: { value: new THREE.Vector3() }, uTorchDir: { value: new THREE.Vector3(0, 0, -1) }, uTorchCol: { value: new THREE.Vector3(30, 27, 22) }, uTorchCone: { value: new THREE.Vector2(0.9, 0.95) }, tShadow: { value: null }, uShadowMat: { value: new THREE.Matrix4() },
    uGlowPos: { value: new THREE.Vector3() }, uGlowCol: { value: new THREE.Vector3() }, uDim: { value: new THREE.Vector3(0.0012, 0.0017, 0.0026) }, uDoor: { value: new THREE.Vector4(0, 1.1, DOOR.z, 0) }, uDoorCol: { value: new THREE.Vector3(1, 0.96, 0.9) }, uGate: { value: new THREE.Vector4(0, 0, 0, 0) }, uGateDir: { value: new THREE.Vector3(0.13, -0.19, 1).normalize() }, uGateCol: { value: new THREE.Vector3() }, uGateZ: { value: DOOR.z }, tDetail: { value: A.concrete },
  };
  const material = (extra = '', opts = {}) => SIMPLE(`in vec3 tint; in vec2 skin; out vec3 vP; out vec3 vN; out vec3 vC; out vec2 vS; out vec3 vQ;
void main(){ vec4 p=vec4(position,1.); vec3 n=normal; vC=tint;
#ifdef USE_INSTANCING
 p=instanceMatrix*p; n=mat3(instanceMatrix)*n;
#endif
#ifdef USE_INSTANCING_COLOR
 vC*=instanceColor;
#endif
 vQ=position; vec4 w=modelMatrix*p; vP=w.xyz; vN=normalize(mat3(modelMatrix)*n); vS=skin; gl_Position=projectionMatrix*viewMatrix*w; }`, `
in vec3 vP; in vec3 vN; in vec3 vC; in vec2 vS; in vec3 vQ; uniform vec3 uGlowPos,uGlowCol,uDim,uDoorCol; uniform vec4 uDoor; uniform sampler2D tDetail; ${TORCHLIGHT}
float ggx(vec3 n,vec3 v,vec3 l,float r){ vec3 h=normalize(v+l); float a=r*r,a2=a*a,nh=max(dot(n,h),0.),d=nh*nh*(a2-1.)+1.,k=(r+1.)*(r+1.)/8.,nv=max(dot(n,v),.02),nl=max(dot(n,l),0.); return a2/(3.1416*d*d)*(nv/(nv*(1.-k)+k))*(nl/(nl*(1.-k)+k))/max(4.*nv,.08); }
void main(){
  vec3 n=normalize(vN), V=normalize(cameraPosition-vP), c=vC; float rough=vS.x, metal=vS.y; vec3 a=abs(n); vec2 t=a.x>.6?vP.zy:a.y>.6?vP.xz:vP.xy; vec3 d=texture(tDetail,t*.9).rgb; c*=.72+d.r*.5;
  ${extra}
  vec3 F0=mix(vec3(.04),c,metal), base=c*(1.-metal);
  vec3 q=vP-uTorchPos; float r2=dot(q,q); vec3 L=-q*inversesqrt(r2); float k=cone(-L);
  if(k>0.){ vec4 s=uShadowMat*vec4(vP+n*.012,1.); vec3 m=s.xyz/s.w*.5+.5; float v=0.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) v+=step(m.z-.00035,texture(tShadow,m.xy+vec2(x,y)*.0012).r); k*=v/9.; }
  vec3 E=uTorchCol*k/(r2+.35), col=base*E*max(dot(n,L),0.)*.3183*3.14+E*ggx(n,V,L,rough)*mix(vec3(1.),F0,metal)*mix(.5,1.6,metal);
  // Light bouncing off whatever the torch is pointed at
  vec3 g=uGlowPos-vP; float g2=dot(g,g); g*=inversesqrt(g2); col+=base*uGlowCol*(max(dot(n,g),0.)*.8+.2)/(g2+.7);
  // Daylight from the door once it opens
  vec3 w=uDoor.xyz-vP; float w2=dot(w,w); w*=inversesqrt(w2); float back=1., inside=smoothstep(uDoor.z+.002,uDoor.z+.03,vP.z);
#ifdef LEAF
  back=step(vQ.z,0.); // our side of the door stays in its own shadow
#endif
#ifdef PAINT
  back=0.;
#endif
  vec3 D=uDoorCol*uDoor.w*(max(dot(n,w),0.)*back+.006)/(w2+2.)*inside; col+=(base+F0*pow(1.-max(dot(n,V),0.),3.)*2.)*D;
  // The thickness of the doorway faces the sky outside
  col+=base*uDoorCol*uDoor.w*.09*smoothstep(.004,.12,uDoor.z-vP.z)*back;
  vec3 S=-uGateDir; float gk=gate(vP)*inside*back; if(gk>0.) col+=uGateCol*gk*(base*max(dot(n,S),0.)+ggx(n,V,S,rough)*mix(vec3(1.),F0,metal)*max(dot(n,S),0.)*.6);
  // Metal mirrors the room: a broad glow from the lit side, a thinner one from the other, darkness below
  vec3 M=reflect(-V,n); float near=1./(r2+.35), room=smoothstep(.15,.98,dot(M,normalize(vec3(-.45,.62,.65))))*1.15+smoothstep(.45,.97,dot(M,normalize(vec3(.9,.15,.4))))*.4+.05+.07*smoothstep(-.3,.6,M.y);
  float lit=smoothstep(uTorchCone.x-.09,uTorchCone.y,dot(-L,uTorchDir)); col+=F0*metal*uTorchCol*near*room*.55*lit*lit;
  vec3 R=reflect(-V,n); col+=F0*metal*(uGlowCol*.1*smoothstep(-.2,1.,R.y)+uDim*4.)+base*uDim*(.6+.4*n.y);
  o=vec4(col,1.);
}`, u, opts);
  const plain = material(), add = (g, m = plain) => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; scene.add(x); return x; };

  /* the room */
  const floor = material('c=vec3(.16,.155,.15)*(.6+d.r*.7); vec3 e=texture(tDetail,t/5.3+.2).rgb; c*=.6+e.r*.8; rough=mix(.28,.62,smoothstep(.45,.62,e.r)); n=normalize(n+vec3(d.g*2.-1.,0.,d.b*2.-1.)*.12);');
  const wallish = material('c=vec3(.34,.34,.33)*(.6+texture(tDetail,t/4.8).r*.8);');
  const slab = (w, h, d2, x, y, z, m, color = '#777', rough = 0.7) => add(part(new THREE.BoxGeometry(w, h, d2).translate(x, y, z), color, rough), m);
  slab(14, 0.1, long + 14, 0, -0.05, -long / 2 + 6, floor); slab(14, 0.1, long + 14, 0, AISLE.top, -long / 2 + 6, wallish);

  /* racks: instanced posts and boards */
  const posts = [], boards = []; const bays = Math.floor((start - DOOR.z) / bay);
  for (const s of [-1, 1]) for (let i = 0; i <= bays; i++) { const z = start - i * bay; for (const x of [half, half + deep]) posts.push([s * x, z]); if (i < bays) for (const y of levels) boards.push([s * (half + deep / 2), y, z - bay / 2]); }
  const parts = [], SECTION = bay * 2;
  const many = (g, list, set, m = plain) => {
    const groups = new Map(), M = new THREE.Object3D(); list.forEach((q, i) => { M.position.set(0, 0, 0); M.rotation.set(0, 0, 0); M.scale.set(1, 1, 1); const c = set(M, q, i); M.updateMatrix(); const k = Math.floor((start - M.position.z) / SECTION); if (!groups.has(k)) groups.set(k, []); groups.get(k).push([M.matrix.clone(), c]); });
    for (const [k, items] of groups) { const x = new THREE.InstancedMesh(g, m, items.length); items.forEach(([t, c], i) => { x.setMatrixAt(i, t); if (c) x.setColorAt(i, c); }); x.frustumCulled = false; x.near = start - k * SECTION; scene.add(x); parts.push(x); }
  };
  many(part(new THREE.BoxGeometry(0.05, 5.6, 0.05).translate(0, 2.8, 0), '#2c3a3c', 0.45, 0.2), posts, (M, [x, z]) => { M.position.set(x, 0, z); });
  many(mergeGeometries([part(new THREE.BoxGeometry(deep, 0.03, bay), '#4a4038', 0.75), part(new THREE.BoxGeometry(0.03, 0.06, bay).translate(deep / 2, -0.01, 0), '#2c3a3c', 0.45, 0.2), part(new THREE.BoxGeometry(0.03, 0.06, bay).translate(-deep / 2, -0.01, 0), '#2c3a3c', 0.45, 0.2)]), boards, (M, [x, y, z]) => { M.position.set(x, y - 0.015, z); });

  /* everything people have lost */
  const kinds = Object.keys(THINGS), put = Object.fromEntries(kinds.map((k) => [k, []])), WIDE = { carton: 0.54, file: 0.33, case: 0.66, umbrella: 0.4, books: 0.28, lamp: 0.27, phones: 0.27, ball: 0.27, bottle: 0.12, bag: 0.42, clock: 0.29, helmet: 0.34 };
  const bagOf = ['carton', 'carton', 'carton', 'carton', 'file', 'file', 'file', 'case', 'case', 'umbrella', 'books', 'books', 'lamp', 'phones', 'ball', 'bottle', 'bottle', 'bag', 'bag', 'clock', 'helmet'];
  for (const s of [-1, 1]) for (let i = 0; i < bays; i++) for (const y of levels) {
    let z = start - i * bay - 0.12; const end = z - bay + 0.22;
    while (z > end) { const k = pick(bagOf), w = WIDE[k] * (0.92 + rnd() * 0.16); if (z - w < end) break; if (rnd() > 0.1) put[k].push([s * (half + 0.2 + rnd() * 0.14), y, z - w / 2, s, rnd()]); z -= w + 0.02 + rnd() * 0.1; }
  }
  for (const k of kinds) many(THINGS[k](), put[k], (M, [x, y, z, s, r]) => { M.position.set(x + s * 0.05, y, z); M.rotation.y = -s * Math.PI / 2 + (r - 0.5) * 0.5; M.scale.setScalar(0.92 + r * 0.16); return new THREE.Color(pick(TONES[k] ?? ['#fff'])).multiplyScalar(0.8 + r * 0.4); });
  // Paper tags: everything here has one
  const tags = kinds.flatMap((k) => put[k]).filter(() => rnd() > 0.35);
  many(part(new THREE.BoxGeometry(0.075, 0.11, 0.002), '#d9cfb4', 0.85), tags, (M, [x, y, z, s, r]) => { M.position.set(s * (half - 0.015), y + 0.02 + r * 0.02, z + (r - 0.5) * 0.1); M.rotation.set(0, -s * Math.PI / 2, (r - 0.5) * 0.5, 'YXZ'); });

  /* the end wall, its painted words, and the door */
  const { z, w, h } = DOOR, wall = new THREE.Shape([[-7, 0], [-w, 0], [-w, h], [w, h], [w, 0], [7, 0], [7, 7.6], [-7, 7.6]].map(([x, y]) => new THREE.Vector2(x, y)));
  add(part(new THREE.ExtrudeGeometry(wall, { depth: 0.3, bevelEnabled: false }).translate(0, 0, z - 0.3), '#8a8a86', 0.85), wallish);
  const paint = material('float wear=texture(tDetail,t*1.7+.3).r+texture(tDetail,t*.31).r*.8; if(wear<.78) discard;', { defines: { PAINT: 1 } }), line = (text, wide, y) => { const cap = wide / measure(text, 0.03), g = word(text, { cap, depth: 0.001, bevel: 0, track: 0.03, align: 0.5, at: [0, y, z + 0.004] }); add(part(g, '#d8d2c0', 0.9), paint); return y + cap; };
  let y = line('FOUND', 2.35, 2.72); line('LOST AND', 2.35, y + 0.13);
  const door = new THREE.Group(); door.position.set(-w, 0, z - 0.06); scene.add(door);
  const leaf = [part(box(w * 2 - 0.012, h - 0.012, 0.055, w, 0.006, 0, 0.004), '#3a4a48', 0.42, 0.15), ...[[0.3, 0.62], [1.12, 0.98]].map(([b, t]) => part(box(w * 2 - 0.34, t, 0.012, w, b, 0.03, 0.004), '#334240', 0.42, 0.15)), part(box(0.07, 0.2, 0.012, w * 2 - 0.1, 0.92, 0.032, 0.004), '#b58c44', 0.3, 1), part(new THREE.SphereGeometry(0.032, 24, 18).translate(w * 2 - 0.1, 1.07, 0.085), '#c39a4e', 0.22, 1), part(rod(0.012, 0.05).rotateX(Math.PI / 2).translate(w * 2 - 0.1, 1.07, 0.03), '#c39a4e', 0.25, 1)];
  const leafSkin = material('', { defines: { LEAF: 1 } }), leafMesh = new THREE.Mesh(mergeGeometries(leaf), leafSkin); leafMesh.frustumCulled = false; door.add(leafMesh);
  const day = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshBasicMaterial({ color: 0 })); day.position.set(0, 2, z - 3.2); scene.add(day);

  /* the key, already in the lock */
  const bow = new THREE.Shape(); bow.absellipse(0, 0, 0.03, 0.027, 0, Math.PI * 2); const hole = new THREE.Path(); hole.absellipse(0, 0, 0.018, 0.0155, 0, Math.PI * 2, true); bow.holes.push(hole);
  const keyG = mergeGeometries([part(new THREE.ExtrudeGeometry(bow, { depth: 0.005, bevelEnabled: true, bevelSize: 0.0022, bevelThickness: 0.0022, bevelSegments: 4, curveSegments: 40 }).translate(0, 0, -0.0025).rotateY(Math.PI / 2).translate(0, 0, 0.078), '#e2b25a', 0.2, 1), part(new THREE.CylinderGeometry(0.0055, 0.0055, 0.06, 20).rotateX(Math.PI / 2).translate(0, 0, 0.02), '#d8a850', 0.22, 1), part(new THREE.TorusGeometry(0.0075, 0.0026, 10, 24).translate(0, 0, 0.043), '#e2b25a', 0.2, 1), part(new THREE.TorusGeometry(0.0075, 0.0026, 10, 24).translate(0, 0, 0.034), '#e2b25a', 0.2, 1)]);
  const key = new THREE.Mesh(keyG, leafSkin); key.frustumCulled = false; key.position.set(w * 2 - 0.1, 0.972, 0.035); door.add(key);
  const tag = new THREE.Mesh(mergeGeometries([part(new THREE.BoxGeometry(0.03, 0.052, 0.0012).translate(0.004, -0.1, 0.078), '#e8dfc6', 0.85), part(curve([[0, -0.026, 0.078], [0.004, -0.05, 0.079], [0.003, -0.076, 0.078]], 0.0009, 10, 5), '#a03020', 0.8)]), leafSkin); tag.frustumCulled = false; key.add(tag);

  /* torch shadows */
  const eye = new THREE.PerspectiveCamera(50, 1, 0.12, 60), map = target({ depthBuffer: true, depthTexture: new THREE.DepthTexture(1024, 1024, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); map.setSize(1024, 1024); u.tShadow.value = map.depthTexture;
  const flat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), aim = new THREE.Vector3();
  const state = { pos: u.uTorchPos.value, aim, power: 1, spread: 15, open: 0, turn: 0, leak: 0, warm: [1, 0.86, 0.66] };
  return {
    scene, state, door, key, toward: new THREE.Vector3(0, 0, -1), light: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], DOOR,
    air: { kind: 'TORCH', lo: new THREE.Vector3(-half - 0.2, 0, z), hi: new THREE.Vector3(half + 0.2, 6.5, start + 4), bind(q) { for (const k of ['uTorchPos', 'uTorchDir', 'uTorchCol']) q[k].value.copy(u[k].value); q.uTorchCone.value.copy(u.uTorchCone.value); q.tShadow.value = map.depthTexture; q.uShadowMat.value.copy(u.uShadowMat.value); q.uGate.value.copy(u.uGate.value); q.uGateDir.value.copy(u.uGateDir.value); q.uGateCol.value.copy(u.uGateCol.value); q.uGateZ.value = DOOR.z; } },
    prepare() {
      const d = u.uTorchDir.value.copy(aim).sub(state.pos).normalize(), out = Math.cos((state.spread * Math.PI) / 180), inn = Math.cos((state.spread * 0.55 * Math.PI) / 180);
      u.uTorchCone.value.set(out, inn); u.uTorchCol.value.set(...state.warm).multiplyScalar(26 * state.power);
      eye.fov = state.spread * 2 + 3; eye.position.copy(state.pos); eye.up.set(0, 1, 0); eye.lookAt(aim); eye.updateProjectionMatrix(); eye.updateMatrixWorld(); u.uShadowMat.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
      // Where the beam lands, for its bounce
      let far = 40; if (d.x) far = Math.min(far, ((d.x > 0 ? half + 0.15 : -half - 0.15) - state.pos.x) / d.x); if (d.y < 0) far = Math.min(far, -state.pos.y / d.y); if (d.z < 0) far = Math.min(far, (z - state.pos.z) / d.z);
      u.uGlowPos.value.copy(state.pos).addScaledVector(d, Math.max(0.4, far - 0.35)); u.uGlowCol.value.copy(u.uTorchCol.value).multiplyScalar(0.05 / (1 + far * 0.09));
      const swing = state.open * 1.9; u.uGate.value.set(swing < Math.PI / 2 ? -w + 2 * w * Math.cos(swing) : -w, w, 0, h); u.uGateCol.value.set(1, 0.84, 0.62).multiplyScalar(state.open > 0.002 ? 9 * Math.min(1, state.open * 8) : 0); door.rotation.y = -swing; key.rotation.z = -state.turn * Math.PI * 0.5; u.uDoor.value.w = state.leak * 0.02 + Math.min(1, state.open * 1.6) * 22; day.material.color.setRGB(1, 0.95, 0.88).multiplyScalar(state.leak * 1.2 + state.open * 5);
      const from = film.lens.position.z + 0.6, to = film.lens.position.z - 27; for (const x of parts) x.visible = x.near - SECTION < from && x.near > to;
      const r = film.renderer; scene.overrideMaterial = flat; r.setRenderTarget(map); r.setClearColor(0, 1); r.clear(); r.render(scene, eye); scene.overrideMaterial = null;
    },
  };
}
