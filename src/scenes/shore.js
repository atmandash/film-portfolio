// Scene 5: open water at first light. The two figures again, and the last title.
import * as THREE from 'three';
import { SIMPLE, glow } from '../film/stuff.js';
import { figure } from '../film/figure.js';
import { figures } from '../sets/hall.js';
import { letters } from './hall.js';
import { Ripples } from '../film/ripples.js';

export const END = [{ text: 'TO BE CONTINUED', x: 0, y: 0.12, z: -36, cap: 2.5, depth: 0.3 }];

const SKY = `uniform vec3 uTop,uMid,uLow,uSun,uSunDir; uniform float uT,uCloud;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n2(p); p=mat2(.8,.6,-.6,.8)*p*2.03+3.1; a*=.5; } return s; }
vec3 heaven(vec3 d){
  float y=max(d.y,0.), c=max(dot(d,uSunDir),0.); vec3 col=mix(uLow,uMid,smoothstep(0.,.13,y)); col=mix(col,uTop,smoothstep(.1,.55,y));
  // High thin cloud, lit from underneath
  vec2 q=d.xz/(y+.13); float k=fb(q*vec2(.55,1.5)+vec2(uT*.006,0.)), e=fb(q*vec2(1.6,4.2)-uT*.004), b=smoothstep(.47,.8,k*.7+e*.36)*smoothstep(.0,.12,y)*uCloud; col=mix(col,mix(uSun*.16+uLow*.75,uMid*1.1,smoothstep(.05,.55,y)),b);
  col+=uSun*(pow(c,6.)*.03+pow(c,60.)*.11+pow(c,700.)*.8+smoothstep(.99955,.9998,c)*9.); return col; }`;

export function buildShore(film, A) {
  const scene = new THREE.Scene(), u = { uTop: { value: new THREE.Vector3(0.02, 0.05, 0.13) }, uMid: { value: new THREE.Vector3(0.24, 0.22, 0.34) }, uLow: { value: new THREE.Vector3(1.0, 0.5, 0.26) }, uSun: { value: new THREE.Vector3(1.6, 0.85, 0.42) }, uSunDir: { value: new THREE.Vector3(0, 0.055, -1).normalize() }, uT: { value: 0 }, uCloud: { value: 1 } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(360, 48, 24), SIMPLE('out vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); }', `in vec3 vD; uniform float uFlip; ${SKY}\nvoid main(){ vec3 d=normalize(vD); d.y*=uFlip; o=vec4(heaven(d),1.); }`, { ...u, uFlip: { value: 1 } }, { side: THREE.DoubleSide, depthWrite: false })); dome.renderOrder = -5; dome.frustumCulled = false; scene.add(dome);
  const sea = SIMPLE('out vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', `
in vec3 vP; uniform sampler2D tMirror,tRipple; uniform vec2 uRes; uniform vec4 uPool; uniform float uCalm; ${SKY}
vec3 nd(vec2 p){ vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f),d=6.*f*(1.-f); float a=h(i),b=h(i+vec2(1,0)),c=h(i+vec2(0,1)),e=h(i+vec2(1,1)); return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+e)*u.x*u.y,d*(vec2(b-a,c-a)+(a-b-c+e)*u.yx)); }
void main(){
  vec3 V=cameraPosition-vP; float dist=length(V); V/=dist; vec2 q=vP.xz; float a1=exp(-dist*.012), a2=exp(-dist*.045);
  vec2 w=(nd(q*vec2(.10,.24)+vec2(uT*.05,uT*.16)).yz*1.1+nd(q*vec2(.34,.8)+vec2(-uT*.1,uT*.3)).yz*.7*a1+nd(q*vec2(1.4,2.7)+vec2(uT*.2,uT*.5)).yz*.35*a2)*.03*uCalm;
  vec2 k=(q-uPool.xy)/uPool.zw; float inside=smoothstep(0.,.06,min(min(k.x,1.-k.x),min(k.y,1.-k.y))); w+=texture(tRipple,k).zw*inside;
  vec3 n=normalize(vec3(-w.x,1.,-w.y)); vec2 s=gl_FragCoord.xy/uRes, off=vec2(-w.x*.8,-w.y*1.6-abs(w.y)*.5); float smear=.002+.012*smoothstep(6.,120.,dist); vec3 c=vec3(0.); float t=0.;
  for(int i=-3;i<=3;i++){ float g=exp(-float(i*i)*.2); c+=texture(tMirror,clamp(s+off+vec2(0.,float(i)*smear),vec2(.001),vec2(.999))).rgb*g; t+=g; } c/=t;
  float F=.03+.97*pow(1.-max(dot(n,V),0.),5.); F=mix(F,1.,smoothstep(20.,160.,dist)*.5); vec3 R=reflect(-V,n); c+=uSun*pow(max(dot(normalize(vec3(R.x,R.y*.55,R.z)),uSunDir),0.),260.)*.9;
  o=vec4(mix(vec3(.004,.010,.018),c,F),1.); }`, { ...u, tMirror: { value: null }, tRipple: { value: null }, uRes: { value: new THREE.Vector2() }, uPool: { value: new THREE.Vector4(-22, -46, 44, 44) }, uCalm: { value: 1 } });
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2).translate(0, 0, -300), sea); surface.frustumCulled = false; scene.add(surface);
  const sign = glow(), title = letters(END, sign); scene.add(title);
  const people = figures().map((f) => { const m = figure({ map: A[f.who], relief: A[`${f.who}Relief`], w: f.w, h: f.h }); m.position.set((f.x + f.w / 2) * 1.32, f.y - f.h / 2 - 0.6, f.z); m.who = f.who; scene.add(m); return m; });
  const ripples = new Ripples(256), dawn = new THREE.Vector3(1, 0.62, 0.34);
  return {
    scene, u, sign, people, surface, ripples, title, dawn, toward: u.uSunDir.value, light: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], mirror: { hide: [surface] },
    air: { kind: 'OPEN', lo: new THREE.Vector3(-200, 0, -340), hi: new THREE.Vector3(200, 60, 40), bind(q, look) { q.uSunCol.value.copy(dawn).multiplyScalar(look.dawn ?? 0.3); } },
    flip(s) { sign.uniforms.uFlip.value = s; dome.material.uniforms.uFlip.value = s; people.forEach((p) => { p.u.uFlip.value = s; }); },
    prepare(t, dt) { u.uT.value = t; sea.uniforms.tMirror.value = film.reflection.texture; sea.uniforms.uRes.value.set(film.w, film.h); sea.uniforms.tRipple.value = ripples.update(film.renderer, dt); people.forEach((p) => { p.u.uT.value = t; }); },
  };
}
