// Scene 3: the rotunda. Twenty-four hours in one beam of light.
import * as THREE from 'three';
import { rotunda, ROT, top } from '../sets/rotunda.js';
import { SET_V, SIMPLE } from '../film/stuff.js';
import { SUNLIGHT, target } from '../film/camera.js';
import { word } from '../film/letters.js';
import { split } from './hall.js';

export function buildRotunda(film, A) {
  const scene = new THREE.Scene(), built = rotunda().pack(1024), { solid, pool } = split(built), scale = A.sets.rotunda.light;
  const sun = { uSunDir: { value: new THREE.Vector3(0.4, 1, -0.3).normalize() }, uSunCol: { value: new THREE.Vector3(1, 1, 1) }, uHole: { value: new THREE.Vector4(0, top(), 0, ROT.hole) }, tShadow: { value: null }, uShadowMat: { value: new THREE.Matrix4() } };
  const lit = { uSky: { value: new THREE.Vector3(1, 1, 1) }, uLow: { value: new THREE.Vector3() }, uHigh: { value: new THREE.Vector3() }, uFlip: { value: 1 }, uScale: { value: new THREE.Vector3(...scale) } };

  const wall = SIMPLE(SET_V, `
in vec3 vP; in vec3 vN; in vec2 vT; in vec2 vL; flat in float vM; uniform sampler2D tLight,tFrom,tDetail,tStain; uniform vec3 uScale,uSky,uLow,uHigh; uniform float uFlip; ${SUNLIGHT}
void main(){
  vec3 P=vec3(vP.x,vP.y*uFlip,vP.z); if(uFlip<0.&&P.y<0.) discard;
  vec3 l=texture(tLight,vL).rgb; l*=l*uScale; vec3 E=l.r*uSky+l.g*uLow+l.b*uHigh;
  vec3 p1=dFdx(vP),p2=dFdy(vP); vec2 t1=dFdx(vT),t2=dFdy(vT); vec3 T=normalize(p1*t2.y-p2*t1.y+1e-6),B=normalize(p2*t1.x-p1*t2.x+1e-6); T.y*=uFlip; B.y*=uFlip;
  vec3 d=texture(tDetail,vT/4.8).rgb,s=texture(tStain,vec2(vT.x,-vT.y)/19.).rgb; vec2 g=(d.gb*2.-1.)*1.1; vec3 n=normalize(vN+T*g.x+B*g.y);
  vec3 f=texture(tFrom,vL).rgb*2.-1.; float sure=length(f); f/=max(sure,.05); E*=mix(1.,clamp(max(dot(n,f),0.)/max(dot(vN,f),.18),.3,1.8),.8*smoothstep(.12,.55,sure));
  E+=uSunCol*max(dot(n,uSunDir),0.)*beam(P)*shade(P+vN*.03);
  float tone=(.6+d.r*.72)*mix(.8,1.16,s.g)*(1.-s.r*.3); o=vec4(vec3(.56,.53,.49)*tone*E,1.);
}`, { tLight: { value: A.rotundaLight }, tFrom: { value: A.rotundaFrom }, tDetail: { value: A.concrete }, tStain: { value: A.stains }, ...lit, ...sun });

  const sea = SIMPLE(SET_V, `
in vec3 vP; in vec3 vN; in vec2 vT; in vec2 vL; flat in float vM; uniform sampler2D tMirror,tLight,tDetail; uniform vec2 uRes; uniform vec3 uScale,uSky,uLow,uHigh; uniform float uT; ${SUNLIGHT}
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec3 nd(vec2 p){ vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f),d=6.*f*(1.-f); float a=h(i),b=h(i+vec2(1,0)),c=h(i+vec2(0,1)),e=h(i+vec2(1,1)); return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+e)*u.x*u.y,d*(vec2(b-a,c-a)+(a-b-c+e)*u.yx)); }
void main(){
  vec3 V=cameraPosition-vP; float dist=length(V); V/=dist; vec2 q=vP.xz, w=(nd(q*.7+uT*.1).yz*.5+nd(q*2.1-uT*.17).yz*.4+nd(q*5.3+uT*.23).yz*.18)*.0085; vec3 n=normalize(vec3(-w.x,1.,-w.y));
  vec2 s=gl_FragCoord.xy/uRes, off=vec2(-w.x*.9,-w.y*1.5); vec3 c=vec3(0.); float t=0.; for(int i=-2;i<=2;i++){ float g=exp(-float(i*i)*.3); c+=texture(tMirror,clamp(s+off+vec2(0.,float(i)*.0022),vec2(.001),vec2(.999))).rgb*g; t+=g; } c/=t;
  float F=.03+.97*pow(1.-max(dot(n,V),0.),5.);
  vec3 l=texture(tLight,vL).rgb; l*=l*uScale; vec3 E=l.r*uSky+l.g*uLow+l.b*uHigh; float ca=nd(q*1.6+w*60.+uT*.25).x*nd(q*2.3-uT*.2).x;
  E+=uSunCol*uSunDir.y*beam(vP)*shade(vP+vec3(0.,.02,0.))*(.72+ca*1.3); vec3 d=texture(tDetail,(vP.xz+w*7.)/6.).rgb;
  o=vec4(mix(E*vec3(.15,.155,.15)*(.5+d.r),c,F),1.);
}`, { tMirror: { value: null }, tLight: { value: A.rotundaLight }, tDetail: { value: A.concrete }, uRes: { value: new THREE.Vector2() }, uT: { value: 0 }, ...lit, ...sun });

  // The numerals: pale stone, standing in the water like the hand of a sundial
  const stone = SIMPLE('out vec3 vN; out vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vN=normal; vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', `
in vec3 vN; in vec3 vP; uniform vec3 uSky,uLow,uHigh; uniform float uFlip; uniform sampler2D tDetail; ${SUNLIGHT}
void main(){ vec3 P=vec3(vP.x,vP.y*uFlip,vP.z); if(uFlip<0.&&P.y<0.) discard; vec3 n=normalize(vN); vec2 t=abs(n.z)>.5?P.xy:abs(n.x)>.5?P.zy:P.xz; vec3 d=texture(tDetail,t/7.+.13).rgb; n=normalize(n+vec3((d.gb*2.-1.)*.35,0.));
  float up=n.y*.5+.5; vec3 E=uSky*(.0042+.0175*max(n.y,0.))+uLow*.0013*(1.-n.x*.5)+uHigh*.0022*(1.2-up*.8); E+=uSunCol*max(dot(n,uSunDir),0.)*beam(P)*shade(P+n*.05); o=vec4(vec3(.72,.68,.62)*(.72+d.r*.5)*E,1.); }`, { tDetail: { value: A.concrete }, uSky: lit.uSky, uLow: lit.uLow, uHigh: lit.uHigh, uFlip: lit.uFlip, ...sun });

  const room = new THREE.Mesh(solid, wall), surface = new THREE.Mesh(pool, sea), number = new THREE.Mesh(word('27', { cap: 7.6, depth: 0.24, align: 0.5, track: 0.04, at: [0, 0.05, 0], curve: 8 }), stone);
  [room, surface, number].forEach((m) => { m.frustumCulled = false; scene.add(m); });

  // The sky in the opening: colour, stars, and the glow round the sun or moon
  const heaven = SIMPLE('out vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', `
in vec3 vP; uniform vec3 uAir,uSunDir,uDisc; uniform float uStars,uT; float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
void main(){ vec3 d=normalize(vP-cameraPosition); if(d.y<0.) d.y=-d.y; float c=max(dot(d,uSunDir),0.); vec3 col=uAir*(.8+.2*d.y)+uDisc*(smoothstep(.99965,.9999,c)*40.+pow(c,900.)*2.2+pow(c,40.)*.12);
  vec2 g=d.xz/d.y*62.; vec2 id=floor(g); float r=h(id); if(r>.72){ vec2 k=vec2(h(id+3.1),h(id+8.7))*.7+.15; float s=.03+.07*pow(h(id+1.3),6.); col+=uStars*vec3(1.,.96,.9)*smoothstep(s,s*.2,length(fract(g)-k))*(.6+.4*sin(uT*(1.+r*3.)+r*50.))*2.4; } o=vec4(col,1.); }`, { uAir: { value: new THREE.Color(0.4, 0.6, 1) }, uDisc: { value: new THREE.Vector3() }, uSunDir: sun.uSunDir, uStars: { value: 0 }, uT: { value: 0 } });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(ROT.hole * 1.6, 48), heaven); disc.rotation.x = Math.PI / 2; disc.position.y = top() + 0.95; disc.material.side = THREE.DoubleSide; scene.add(disc);

  // Shadow of the numerals, seen from the sun
  const eye = new THREE.OrthographicCamera(-8, 8, 8, -8, 0.1, 60), map = target({ depthBuffer: true, depthTexture: new THREE.DepthTexture(1024, 1024, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); map.setSize(1024, 1024);
  const only = new THREE.Scene(), ghost = new THREE.Mesh(number.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); ghost.frustumCulled = false; only.add(ghost); sun.tShadow.value = map.depthTexture;

  const state = { dir: sun.uSunDir.value, sun: sun.uSunCol.value, sky: lit.uSky.value, air: heaven.uniforms.uAir.value, disc: heaven.uniforms.uDisc.value, stars: 0, wallness: 0.5 };
  return {
    scene, state, number, toward: sun.uSunDir.value, mirror: { hide: [surface] }, light: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], top: top(),
    air: { kind: 'SUN', lo: new THREE.Vector3(-ROT.r - 1.5, 0, -ROT.r - 1.5), hi: new THREE.Vector3(ROT.r + 1.5, top(), ROT.r + 1.5), bind(q) { q.uSunDir.value.copy(sun.uSunDir.value); q.uSunCol.value.copy(sun.uSunCol.value); q.uHole.value.copy(sun.uHole.value); q.tShadow.value = map.depthTexture; q.uShadowMat.value.copy(sun.uShadowMat.value); } },
    flip(s) { lit.uFlip.value = s; },
    prepare(t) {
      const d = sun.uSunDir.value.normalize(), k = Math.PI; lit.uLow.value.copy(sun.uSunCol.value).multiplyScalar(k * state.wallness); lit.uHigh.value.copy(sun.uSunCol.value).multiplyScalar(k * (1 - state.wallness));
      heaven.uniforms.uStars.value = state.stars; heaven.uniforms.uT.value = t; sea.uniforms.uT.value = t; sea.uniforms.tMirror.value = film.reflection.texture; sea.uniforms.uRes.value.set(film.w, film.h);
      eye.position.set(d.x * 26, 3.5 + d.y * 26, d.z * 26); eye.up.set(0, 1, 0); eye.lookAt(0, 3.5, 0); eye.updateMatrixWorld(); eye.updateProjectionMatrix(); sun.uShadowMat.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
      const r = film.renderer; r.setRenderTarget(map); r.setClearColor(0, 1); r.clear(); r.render(only, eye);
    },
  };
}
