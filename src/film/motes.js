// Dust in the air. Every speck is lit by the light that is really there: baked air, sunbeam or torch.
import * as THREE from 'three';
import { SUNLIGHT, TORCHLIGHT } from './camera.js';

export class Motes {
  constructor(kind, count = 700, size = 1) {
    const a = new Float32Array(count * 3), b = new Float32Array(count * 2); for (let i = 0; i < a.length; i++) a[i] = Math.random(); for (let i = 0; i < b.length; i++) b[i] = Math.random();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('seed', new THREE.BufferAttribute(b, 2));
    const v3 = () => ({ value: new THREE.Vector3() });
    this.u = { uT: { value: 0 }, uBox: { value: new THREE.Vector3(14, 9, 22) }, uCam: v3(), uAhead: v3(), uPx: { value: 1 }, uSize: { value: size }, uGain: { value: 1 }, tDepth: { value: null }, uClip: { value: new THREE.Vector2() }, uRes: { value: new THREE.Vector2(1, 1) }, uFocus: { value: 10 }, uFloor: { value: 0 },
      tAir: { value: null }, uMin: v3(), uMax: v3(), uSlant: { value: new THREE.Vector2() }, uA: v3(), uB: v3(), uC: v3(),
      uSunDir: v3(), uSunCol: v3(), uHole: { value: new THREE.Vector4() }, tShadow: { value: null }, uShadowMat: { value: new THREE.Matrix4() }, uTorchPos: v3(), uTorchDir: v3(), uTorchCol: v3(), uTorchCone: { value: new THREE.Vector2() }, uGate: { value: new THREE.Vector4() }, uGateDir: { value: new THREE.Vector3(0, 0, 1) }, uGateCol: v3(), uGateZ: { value: 0 } };
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, defines: { [kind]: 1 }, uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation,
      vertexShader: `precision highp float; precision highp sampler3D; in vec2 seed; out vec3 vL; out float vZ; out float vSoft; uniform vec3 uBox,uCam,uAhead,uMin,uMax,uA,uB,uC; uniform vec2 uSlant; uniform float uT,uPx,uSize,uFocus,uFloor;
#ifdef BAKED
uniform sampler3D tAir;
#endif
#ifdef SUN
${SUNLIGHT}
#endif
#ifdef TORCH
${TORCHLIGHT}
#endif
void main(){
  vec3 c=uCam+uAhead, p=position*uBox+vec3(sin(uT*.13+seed.x*40.),cos(uT*.11+seed.y*50.)*.6-uT*.05,sin(uT*.09+seed.x*70.))*.55; p=c+mod(p-c,uBox)-uBox*.5;
  vec3 l=vec3(0.);
#ifdef BAKED
  vec3 w=p; w.xy+=uSlant*(p.z-uMin.z); l=texture(tAir,(w-uMin)/(uMax-uMin)).rgb; l*=l; l=l.r*uA+l.g*uB+l.b*uC;
#endif
#ifdef SUN
  l=uSunCol*.25*beam(p)*shadeFast(p);
#endif
#ifdef TORCH
  l=torch(p)*1.4+uGateCol*gate(p)*.3;
#endif
  vec4 v=viewMatrix*vec4(p,1.); float z=-v.z; gl_Position=projectionMatrix*v; float blur=abs(z-uFocus)/max(z,.3); float s=(.004+.012*pow(seed.x,8.))*uSize*uPx/max(z,.2), big=s+blur*uPx*.0016; gl_PointSize=clamp(big,1.,9.); vSoft=blur; vZ=z;
  float twinkle=.55+.45*sin(uT*(.7+seed.y*2.)+seed.x*60.); vL=l*twinkle*min(1.,(s*s)/(gl_PointSize*gl_PointSize)*1.6)*smoothstep(.3,1.6,z)*step(uFloor,p.y); }`,
      fragmentShader: `precision highp float; in vec3 vL; in float vZ; in float vSoft; out vec4 o; uniform sampler2D tDepth; uniform vec2 uClip,uRes; uniform float uGain;
void main(){ float d=length(gl_PointCoord-.5)*2.; float a=mix(1.-smoothstep(.1,1.,d),(1.-smoothstep(.45,1.,d))*.8,clamp(vSoft*1.5,0.,1.)); if(a<=0.) discard; float z=texture(tDepth,gl_FragCoord.xy/uRes).r, e=uClip.x*uClip.y/(uClip.y-z*(uClip.y-uClip.x)); a*=smoothstep(0.,.4,e-vZ); o=vec4(vL*a*uGain,0.); }` }));
    this.mesh.frustumCulled = false; this.scene = new THREE.Scene().add(this.mesh);
  }
  update(set, film, t, focus, gain = 1) {
    const u = this.u, c = film.lens; u.uT.value = t; u.uCam.value.copy(c.position); c.getWorldDirection(u.uAhead.value).multiplyScalar(u.uBox.value.z * 0.42); u.uPx.value = film.h / (2 * Math.tan((c.fov * Math.PI) / 360)); u.uFocus.value = focus; u.uGain.value = gain * 20;
    u.uRes.value.set(film.w, film.h); u.uClip.value.set(c.near, c.far); const a = set.air;
    if (a.tex) { u.tAir.value = a.tex; u.uMin.value.copy(a.min); u.uMax.value.copy(a.max); u.uSlant.value.copy(a.slant); [u.uA, u.uB, u.uC].forEach((q, i) => q.value.copy(set.light[i]).multiplyScalar(a.scale[i])); }
    else a.bind?.(u, {});
  }
  depth(tex) { this.u.tDepth.value = tex; }
}
