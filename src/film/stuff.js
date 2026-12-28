// What the sets are made of: baked concrete, still water, letters.
import * as THREE from 'three';

const HEAD = 'precision highp float; out vec4 o;\n';
const shader = (vertexShader, fragmentShader, uniforms, extra = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader: HEAD + fragmentShader, uniforms, ...extra });

const SET_V = `in vec2 uv1; in float mat; out vec3 vP; out vec3 vN; out vec2 vT; out vec2 vL; flat out float vM;
void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=normal; vT=uv; vL=uv1; vM=mat; gl_Position=projectionMatrix*viewMatrix*w; }`;

/* Concrete under baked light. The three light groups are recoloured and dimmed live. */
export function concrete({ light, from, detail, stains, scale }) {
  const u = { tLight: { value: light }, tFrom: { value: from }, tDetail: { value: detail }, tStain: { value: stains }, uScale: { value: new THREE.Vector3(...scale) }, uA: { value: new THREE.Vector3(1, 1, 1) }, uB: { value: new THREE.Vector3(1, 1, 1) }, uC: { value: new THREE.Vector3(1, 1, 1) }, uTone: { value: new THREE.Color(0.52, 0.51, 0.5) }, uFlip: { value: 1 }, uWet: { value: 1 }, uReveal: { value: new THREE.Vector2(0, 1) }, uEdge: { value: new THREE.Vector3(1, 1, 1) }, uWave: { value: 1e4 }, uFloors: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, uByFloor: { value: 0 } };
  const m = shader(SET_V, `
in vec3 vP; in vec3 vN; in vec2 vT; in vec2 vL; flat in float vM; uniform float uWave,uByFloor; uniform vec4 uFloors[4]; uniform sampler2D tLight,tFrom,tDetail,tStain; uniform vec3 uScale,uA,uB,uC,uTone,uEdge; uniform vec2 uReveal; uniform float uFlip,uWet;
float lampsOn(float z){ float on=1.-smoothstep(uWave-2.,uWave+2.,z); return on*(1.+1.4*exp(-max(uWave-z,0.)*.09)*step(uWave,200.)); }
void main(){
  vec3 P=vec3(vP.x,vP.y*uFlip,vP.z); if(uFlip<0.&&P.y<0.) discard;
  vec3 l=texture(tLight,vL).rgb; l*=l*uScale; vec3 warm=uB; if(uByFloor>.5){ warm=uFloors[0].rgb; for(int i=1;i<4;i++) warm=mix(uFloors[i].rgb,warm,smoothstep(uFloors[i].a,uFloors[i].a+2.5,P.y)); warm*=uB; } vec3 E=l.r*uA+l.g*warm+l.b*uC*lampsOn(P.z);
  // Edges of the cut letters: brightest at the back, where the daylight comes in
  if(vM>1.5){ float k=clamp((vP.z-uReveal.x)/(uReveal.y-uReveal.x),0.,1.); E=uEdge*mix(1.,.16,sqrt(k))*mix(.65,1.25,vN.y*.5+.5); }
  vec3 a=abs(vN), T=a.x>.5?vec3(0.,0.,1.):vec3(1.,0.,0.), B=a.y>.5?vec3(0.,0.,1.):vec3(0.,1.,0.);
  if(max(a.x,max(a.y,a.z))<.985){ vec3 p1=dFdx(vP), p2=dFdy(vP); vec2 t1=dFdx(vT), t2=dFdy(vT); T=normalize(p1*t2.y-p2*t1.y+1e-6); B=normalize(p2*t1.x-p1*t2.x+1e-6); T.y*=uFlip; B.y*=uFlip; }
  vec3 d=texture(tDetail,vT/4.8).rgb, far=texture(tDetail,vT/23.3+.31).rgb, s=texture(tStain,vec2(vT.x,-vT.y)/27.).rgb, s2=texture(tStain,vT.yx/61.+.2).rgb;
  vec2 g=(d.gb*2.-1.)*1.15; vec3 n=normalize(vN+T*g.x+B*g.y), f=texture(tFrom,vL).rgb*2.-1.; float sure=length(f); f/=max(sure,.05); sure=smoothstep(.12,.55,sure);
  float rel=max(dot(n,f),0.)/max(dot(vN,f),.18); if(vM<1.5) E*=mix(1.,clamp(rel,.42,1.6),.75*sure);
  float tone=.55+d.r*.8; tone*=mix(.74,1.2,s.g)*mix(.86,1.1,s2.g); tone*=1.-(a.y>.5?0.:s.r*.42);
  // Damp climbs a little way up from the water
  float damp=(1.-smoothstep(.2,2.6+s.b*1.8,P.y))*uWet; tone*=1.-damp*.45;
  vec3 c=uTone*tone; c=mix(c,c*vec3(1.08,1.,.9),s2.r*.4);
  vec3 col=c*E;
  vec3 V=normalize(cameraPosition-vP); V.y*=uFlip; vec3 R=reflect(-V,n); float spec=sure*pow(max(dot(R,f),0.),mix(9.,44.,damp))*mix(.05,.5,damp)*(.4+.6*pow(1.-max(dot(V,n),0.),3.)); col+=E*spec;
  o=vec4(col,1.);
}`, u, { side: THREE.FrontSide });
  m.lit = (g) => { u.uA.value.copy(g[0]); u.uB.value.copy(g[1]); u.uC.value.copy(g[2]); };
  return m;
}

/* Still black water with a planar reflection. Ripples come from a small wave simulation. */
export function water({ light, scale }) {
  const u = { tMirror: { value: null }, tRipple: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, tLight: { value: light }, uScale: { value: new THREE.Vector3(...scale) }, uA: { value: new THREE.Vector3(1, 1, 1) }, uB: { value: new THREE.Vector3(1, 1, 1) }, uC: { value: new THREE.Vector3(1, 1, 1) }, uT: { value: 0 }, uPool: { value: new THREE.Vector4(-20, -45, 40, 40) }, uCalm: { value: 1 }, uDeep: { value: new THREE.Color(0.004, 0.006, 0.008) }, uWave: { value: 1e4 } };
  const m = shader(SET_V, `
in vec3 vP; in vec3 vN; in vec2 vT; in vec2 vL; flat in float vM; uniform float uWave; uniform sampler2D tMirror,tRipple,tLight; uniform vec2 uRes; uniform vec3 uScale,uA,uB,uC,uDeep; uniform vec4 uPool; uniform float uT,uCalm;
float lampsOn(float z){ float on=1.-smoothstep(uWave-2.,uWave+2.,z); return on*(1.+1.4*exp(-max(uWave-z,0.)*.09)*step(uWave,200.)); }
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec3 nd(vec2 p){ vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f),d=6.*f*(1.-f); float a=h(i),b=h(i+vec2(1,0)),c=h(i+vec2(0,1)),e=h(i+vec2(1,1)); return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+e)*u.x*u.y,d*(vec2(b-a,c-a)+(a-b-c+e)*u.yx)); }
void main(){
  vec3 V=cameraPosition-vP; float dist=length(V); V/=dist; vec2 q=vP.xz;
  vec2 w=(nd(q*.55+vec2(uT*.11,uT*.07)).yz*.55*exp(-dist*.008)+nd(q*1.7-vec2(uT*.16,uT*.21)).yz*.42*exp(-dist*.05)+nd(q*4.6+vec2(-uT*.3,uT*.26)).yz*.22*exp(-dist*.12))*.021*uCalm;
  vec2 k=(q-uPool.xy)/uPool.zw; float inside=smoothstep(0.,.06,min(min(k.x,1.-k.x),min(k.y,1.-k.y))); vec2 r=texture(tRipple,k).zw*inside; w+=r;
  vec3 n=normalize(vec3(-w.x,1.,-w.y));
  vec2 s=gl_FragCoord.xy/uRes, off=vec2(-w.x*.9,-w.y*1.5-abs(w.y)*.4)*(.35+.65*smoothstep(0.,14.,dist));
  // Far away the tiny waves smear reflections downwards
  float smear=.0016+.0085*smoothstep(4.,60.,dist); vec3 c=vec3(0.); float t=0.;
  for(int i=-3;i<=3;i++){ float g=exp(-float(i*i)*.22); vec2 p=clamp(s+off+vec2(0.,float(i)*smear),vec2(.001),vec2(.999)); c+=texture(tMirror,p).rgb*g; t+=g; } c/=t;
  float F=.025+.975*pow(1.-max(dot(n,V),0.),5.); F=mix(F,1.,.06);
  vec3 l=texture(tLight,vL+w*.02).rgb; l*=l*uScale; vec3 bed=(l.r*uA+l.g*uB+l.b*uC*lampsOn(vP.z))*vec3(.035,.05,.055)+uDeep;
  o=vec4(mix(bed,c,F),1.);
}`, u);
  m.lit = (g) => { u.uA.value.copy(g[0]); u.uB.value.copy(g[1]); u.uC.value.copy(g[2]); };
  return m;
}

/* Letters that hold their own light: bright faces, dark flanks. */
export function glow({ color = [1, 1, 1], level = 1 } = {}) {
  const u = { uColor: { value: new THREE.Color(...color) }, uLevel: { value: level }, uSide: { value: new THREE.Color(0.02, 0.022, 0.026) }, uFlip: { value: 1 }, uSweep: { value: 1 }, uT: { value: 0 } };
  return shader('in float along; out vec3 vN; out vec3 vP; out float vA; void main(){ vec4 w=modelMatrix*vec4(position,1.); vN=normal; vP=w.xyz; vA=along; gl_Position=projectionMatrix*viewMatrix*w; }', `
in vec3 vN; in vec3 vP; in float vA; uniform vec3 uColor,uSide; uniform float uLevel,uFlip,uSweep;
void main(){ if(uFlip<0.&&vP.y>0.) discard; float f=smoothstep(.6,.98,vN.z), on=smoothstep(vA-.02,vA+.12,uSweep*1.14-.04); float y=vP.y*uFlip; o=vec4(mix(uSide,uColor*uLevel*on*(.82+.18*smoothstep(0.,5.,y)),f),1.); }`, u);
}

export const SIMPLE = shader;
export { SET_V };
