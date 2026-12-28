// The film camera. Takes a finished set and turns it into a graded frame:
// scene -> reflections -> volumetric haze -> depth of field -> bloom -> grade and grain.
import * as THREE from 'three';

const TRI = new THREE.BufferGeometry();
TRI.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const FLAT = new THREE.Camera();
const VERT = 'out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';

export class Pass {
  constructor(fragmentShader, uniforms = {}, extra = {}) {
    this.u = {}; for (const k in uniforms) this.u[k] = uniforms[k]?.isUniform ? uniforms[k] : { value: uniforms[k] };
    this.material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: `precision highp float; precision highp sampler3D; in vec2 vUv; out vec4 o;\n${fragmentShader}`, uniforms: this.u, depthTest: false, depthWrite: false, ...extra });
    this.mesh = new THREE.Mesh(TRI, this.material); this.mesh.frustumCulled = false; this.scene = new THREE.Scene().add(this.mesh);
  }
  draw(renderer, target, values) {
    if (values) for (const k in values) this.u[k].value = values[k];
    renderer.setRenderTarget(target); renderer.render(this.scene, FLAT);
  }
}

export const target = (o = {}) => new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, ...o });

const IGN = 'float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }';

/* ---------- haze: marches through baked air, so shafts and shadows are real ---------- */
// A sunbeam through a round opening. uSunCol = light on a surface facing it.
export const SUNLIGHT = `
uniform vec3 uSunDir,uSunCol; uniform vec4 uHole; uniform sampler2D tShadow; uniform mat4 uShadowMat;
float beam(vec3 p){ if(uSunDir.y<.02) return 0.; float t=(uHole.y-p.y)/uSunDir.y; if(t<0.) return 0.; vec2 q=p.xz+uSunDir.xz*t-uHole.xz; float soft=.009*t+.03; return 1.-smoothstep(uHole.w-soft,uHole.w+soft,length(q)); }
float shadeFast(vec3 p){ vec4 s=uShadowMat*vec4(p,1.); vec3 q=s.xyz*.5+.5; if(q.x<0.||q.y<0.||q.x>1.||q.y>1.||q.z>1.) return 1.; return step(q.z-.003,texture(tShadow,q.xy).r); }
float shade(vec3 p){ vec4 s=uShadowMat*vec4(p,1.); vec3 q=s.xyz*.5+.5; if(q.x<0.||q.y<0.||q.x>1.||q.y>1.||q.z>1.) return 1.; float v=0.; for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++) v+=step(q.z-.0022,texture(tShadow,q.xy+vec2(x,y)*.0011).r); return v/25.; }`;
// A hand torch: a soft-edged cone with a brighter middle, and shadows.
export const TORCHLIGHT = `
uniform vec3 uTorchPos,uTorchDir,uTorchCol; uniform vec2 uTorchCone; uniform sampler2D tShadow; uniform mat4 uShadowMat;
float cone(vec3 d){ float c=dot(d,uTorchDir); return smoothstep(uTorchCone.x,mix(uTorchCone.x,uTorchCone.y,.55),c)*(.55+1.4*smoothstep(uTorchCone.y,1.,c)); }
uniform vec4 uGate; uniform vec3 uGateDir,uGateCol; uniform float uGateZ;
// Low sun through a doorway: x0,x1,y0,y1 of the gap, followed along the light's own direction
float gate(vec3 p){ if(uGateCol.x<=0.) return 0.; float t=(p.z-uGateZ)/uGateDir.z; if(t<0.) return 0.; vec2 q=p.xy-uGateDir.xy*t; float s=.006+.012*t; vec4 e=smoothstep(vec4(-s),vec4(s),vec4(q.x-uGate.x,uGate.y-q.x,q.y-uGate.z,uGate.w-q.y)); return e.x*e.y*e.z*e.w; }
vec3 torch(vec3 p){ vec3 d=p-uTorchPos; float r2=dot(d,d); d*=inversesqrt(r2); float k=cone(d); if(k<=0.) return vec3(0.); vec4 s=uShadowMat*vec4(p,1.); vec3 q=s.xyz/s.w*.5+.5; k*=step(q.z-.0006,texture(tShadow,q.xy).r); return uTorchCol*k/(r2+1.6)*.25; }`;

const HAZE = `
uniform sampler2D tDepth; uniform sampler3D tSmoke; uniform mat4 uBack;
#ifdef BAKED
uniform sampler3D tAir;
#endif
#ifdef SUN
${SUNLIGHT}
#endif
#ifdef TORCH
${TORCHLIGHT}
#endif
#ifdef OPEN
uniform vec3 uSunCol;
#endif
 uniform vec3 uCam, uMin, uMax, uLo, uHi, uA, uB, uC, uToward; uniform vec2 uSlant; uniform vec4 uFog; uniform vec4 uGlow; uniform float uT, uMirror, uFar, uForward; uniform vec3 uWind; uniform float uWave,uByFloor; uniform vec4 uFloors[4]; uniform vec2 uCrisp;
float lampsOn(float z){ float on=1.-smoothstep(uWave-2.,uWave+2.,z); return on*(1.+1.4*exp(-max(uWave-z,0.)*.09)*step(uWave,200.)); }
${IGN}
void main(){
  float z=texture(tDepth,vUv).r; vec4 h=uBack*vec4(vUv*2.-1.,z*2.-1.,1.); vec3 e=h.xyz/h.w-uCam; float end=min(length(e),uFar); vec3 rd=normalize(e);
  float start=0.;
  if(uMirror>.5){ if(rd.y>-.0005){ o=vec4(0.,0.,0.,1.); return; } start=uCam.y/-rd.y; }
  vec3 inv=1./rd, lo=(uLo-uCam)*inv, hi=(uHi-uCam)*inv;
  if(uMirror>.5){ lo.y=(-uHi.y-uCam.y)*inv.y; hi.y=(-uLo.y-uCam.y)*inv.y; }
  vec3 a=min(lo,hi), b=max(lo,hi); start=max(start,max(max(a.x,a.y),max(a.z,0.))); end=min(end,min(b.x,min(b.y,b.z)));
  if(end<=start){ o=vec4(0.,0.,0.,1.); return; }
  float dt=(end-start)/float(STEPS), t=start+dt*ign(gl_FragCoord.xy+fract(uT)*61.7);
  vec3 sum=vec3(0.); float T=1.;
  // Light scattered forwards glows when you look into it
  vec3 view=rd; if(uMirror>.5) view.y=-view.y; float c=dot(view,uToward), g=uForward, ph=(1.-g*g)/pow(max(1.+g*g-2.*g*c,1e-3),1.5);
  for(int i=0;i<STEPS;i++){
    vec3 p=uCam+rd*t; if(uMirror>.5) p.y=-p.y;
    vec3 l=uGlow.rgb;
#ifdef BAKED
    vec3 w=p; w.xy+=uSlant*(p.z-uMin.z); vec3 b=texture(tAir,(w-uMin)/(uMax-uMin)).rgb; b*=b; b.r=max(b.r-uCrisp.x,0.)*uCrisp.y; vec3 warm=uB; if(uByFloor>.5){ warm=uFloors[0].rgb; for(int i=1;i<4;i++) warm=mix(uFloors[i].rgb,warm,smoothstep(uFloors[i].a,uFloors[i].a+2.5,p.y)); warm*=uB; } l+=b.r*uA*ph+b.g*warm+b.b*uC*lampsOn(p.z);
#endif
#ifdef SUN
    l+=uSunCol*.25*ph*beam(p)*shadeFast(p);
#endif
#ifdef TORCH
    l+=torch(p)*ph; if(uGateCol.x>0.){ float gc=dot(view,-uGateDir); l+=uGateCol*gate(p)*.25*(1.-g*g)/pow(max(1.+g*g-2.*g*gc,1e-3),1.5); }
#endif
#ifdef OPEN
    l+=uSunCol*ph*(.35+.65*exp(-max(p.y,0.)*.05));
#endif
    float n=texture(tSmoke,(p+uWind*uT)*.044).r;
    float s=(uFog.x+uFog.y*exp(-max(p.y,0.)*uFog.z))*mix(1.,smoothstep(.2,.84,n)*2.,uFog.w);
    float k=exp(-s*dt); sum+=T*(1.-k)*l; T*=k; if(T<.01) break; t+=dt;
  }
  o=vec4(sum,T);
}`;

const SOFTEN = `
uniform sampler2D tHaze, tDepth; uniform vec2 uStep; uniform vec2 uClip;
float lin(float z){ return uClip.x*uClip.y/(uClip.y-z*(uClip.y-uClip.x)); }
void main(){
  float d=lin(texture(tDepth,vUv).r); vec4 s=vec4(0.); float w=0.;
  for(int i=-3;i<=3;i++){ vec2 q=vUv+uStep*float(i); float e=lin(texture(tDepth,q).r); float k=exp(-float(i*i)*.16)*exp(-abs(e-d)*3./max(d,1.)); s+=texture(tHaze,q)*k; w+=k; }
  o=s/w;
}`;

// Lay the haze over the picture. It is drawn at half size, so pick the samples that belong to this surface.
const JOIN = `uniform sampler2D tScene, tHaze, tDepth; uniform vec2 uClip; uniform float uFit;
float lin(float z){ return uClip.x*uClip.y/(uClip.y-z*(uClip.y-uClip.x)); }
void main(){
  vec4 h; if(uFit<.5) h=texture(tHaze,vUv); else {
    vec2 s=vec2(textureSize(tHaze,0)), p=vUv*s-.5, i=floor(p), f=p-i; float d=lin(texture(tDepth,vUv).r); h=vec4(0.); float w=0.;
    for(int y=0;y<2;y++) for(int x=0;x<2;x++){ vec2 q=(i+vec2(x,y)+.5)/s; float e=lin(texture(tDepth,q).r), k=mix(1.-f.x,f.x,float(x))*mix(1.-f.y,f.y,float(y))/(.004+abs(e-d)/max(d,.5)); h+=texture(tHaze,q)*k; w+=k; } h/=max(w,1e-5); }
  o=vec4(texture(tScene,vUv).rgb*h.a+h.rgb,1.);
}`;

/* ---------- depth of field ---------- */
const COC = `uniform sampler2D tDepth; uniform vec4 uLens; uniform vec2 uClip; // focus, aperture, max radius in px
float lin(float z){ return uClip.x*uClip.y/(uClip.y-z*(uClip.y-uClip.x)); }
float coc(vec2 q){ float d=lin(texture(tDepth,q).r); return clamp((d-uLens.x)/max(d,.001)*uLens.y,-1.,1.)*uLens.z; }`;
// Half-size picture with the blur radius of every pixel in its alpha
const SHRINK = `${COC} uniform sampler2D tScene; uniform vec2 uPx; void main(){ float base=coc(vUv); vec3 s=vec3(0.); float w=0.; for(int i=0;i<4;i++){ vec2 q=vUv+(vec2(i&1,i>>1)-.5)*uPx; float k=exp(-abs(coc(q)-base)*.6)+1e-3; s+=min(texture(tScene,q).rgb,vec3(30.))*k; w+=k; } o=vec4(s/w,base); }`;
const LENS = `
uniform sampler2D tSmall; uniform vec2 uPx; uniform float uMax;
${IGN}
void main(){
  vec4 here=texture(tSmall,vUv); float base=here.a, me=abs(base); vec4 s=vec4(here.rgb,1.); float turn=ign(gl_FragCoord.xy)*2.39996;
  if(me<.35){ o=vec4(here.rgb,0.); return; }
  for(int i=1;i<TAPS;i++){
    float r=sqrt(float(i)/float(TAPS))*uMax, a=float(i)*2.39996+turn; vec4 t=texture(tSmall,vUv+vec2(cos(a),sin(a))*r*uPx); float c=t.a, m=abs(c);
    if(c>base) m=min(m,max(me,0.)*1.2+.5);                      // sharp things in front stay sharp
    float w=smoothstep(r-1.,r+1.,m); vec3 col=t.rgb; w*=1.+min(dot(col,vec3(.33)),6.)*.12; s+=vec4(col,1.)*w; }
  o=vec4(s.rgb/s.a,smoothstep(.4,1.8,me));
}`;
// The blur is gathered with a scattered pattern at half size; this evens it out.
const CALM = `uniform sampler2D t; uniform vec2 uPx; void main(){ vec4 c=texture(t,vUv); vec3 s=c.rgb*(4.*c.a+.04); float w=4.*c.a+.04; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ if(x==0&&y==0) continue; vec4 q=texture(t,vUv+vec2(x,y)*uPx*1.7); float k=float((2-abs(x))*(2-abs(y)))*q.a+.002; s+=q.rgb*k; w+=k; } o=vec4(s/w,c.a); }`;
const LENSMIX = `${COC} uniform sampler2D tScene, tSoft; void main(){ float a=smoothstep(.45,1.9,abs(coc(vUv))); vec3 c=texture(tScene,vUv).rgb; o=vec4(a>0.?mix(c,texture(tSoft,vUv).rgb,a):c,1.); }`;

/* ---------- bloom ---------- */
const DOWN = `uniform sampler2D t; uniform vec2 uPx; uniform float uFirst; uniform float uKnee;
vec3 s(vec2 d){ return min(texture(t,vUv+d*uPx).rgb,vec3(40.)); }
vec3 k(vec3 a,vec3 b,vec3 c,vec3 d){ vec3 v=(a+b+c+d)*.25; return uFirst>.5? v/(1.+dot(v,vec3(.3,.6,.1))) : v; }
void main(){
  vec3 a=s(vec2(-2,2)),b=s(vec2(0,2)),c=s(vec2(2,2)),d=s(vec2(-2,0)),e=s(vec2(0)),f=s(vec2(2,0)),g=s(vec2(-2,-2)),h=s(vec2(0,-2)),i=s(vec2(2,-2)),j=s(vec2(-1,1)),l=s(vec2(1,1)),m=s(vec2(-1,-1)),n=s(vec2(1,-1));
  vec3 r=k(j,l,m,n)*.5+(k(a,b,d,e)+k(b,c,e,f)+k(d,e,g,h)+k(e,f,h,i))*.125;
  if(uFirst>.5){ r=r/(1.-min(dot(r,vec3(.3,.6,.1)),.985)); float l2=dot(r,vec3(.3,.6,.1)); r*=smoothstep(uKnee*.25,uKnee*1.6,l2); }
  o=vec4(r,1.);
}`;
const UP = `uniform sampler2D t; uniform vec2 uPx; uniform float uMix; void main(){ vec3 r=vec3(0.); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ float w=float((2-abs(x))*(2-abs(y)))/16.; r+=texture(t,vUv+vec2(x,y)*uPx).rgb*w; } o=vec4(r*uMix,1.); }`;
const STREAK = `uniform sampler2D t; uniform vec2 uPx; void main(){ vec3 r=vec3(0.); float w=0.; for(int i=-14;i<=14;i++){ float k=exp(-abs(float(i))*.17); r+=texture(t,vUv+vec2(float(i)*uPx.x*2.2,0.)).rgb*k; w+=k; } o=vec4(r/w,1.); }`;

/* ---------- the grade ---------- */
const GRADE = `
uniform sampler2D tScene, tBloom, tWide, tStreak; uniform vec2 uRes, uPx; uniform float uExposure,uBloom,uHalo,uStreak,uVignette,uGrain,uSplit,uT,uFade,uSat,uContrast,uSink,uSharp; uniform vec3 uLow,uHigh,uFlash;
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float grain(vec2 p){ return (hash(p)+hash(p+17.3)+hash(p-31.7)+hash(p+61.1))*.5-1.; }
vec3 film(vec3 v){
  const mat3 m=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
  const mat3 w=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);
  v=m*v; v=(clamp(log2(max(v,1e-10)),-12.47393,4.026069)+12.47393)/16.5; vec3 a=v*v,b=a*a;
  v=15.5*b*a-40.14*b*v+31.96*b-6.868*a*v+.4298*a+.1191*v-.00232; return w*v;
}
void main(){
  vec2 uv=vUv, c=uv-.5; float asp=uRes.x/uRes.y, r2=dot(c*vec2(min(asp,1.6)/1.6,1.),c*vec2(min(asp,1.6)/1.6,1.));
  // Going under water: a wavering line climbs the frame and everything below it bends.
  float line=0.;
  if(uSink>.001){ float y=uSink*1.2-.1+sin(uv.x*9.+uT*1.7)*.012+sin(uv.x*23.-uT*2.3)*.006; line=1.-smoothstep(-.004,.004,uv.y-y); vec2 bend=vec2(sin(uv.y*26.+uT*2.)+sin(uv.y*61.-uT*3.1)*.5,cos(uv.x*21.+uT*1.6))*.0085; uv+=bend*line; }
  vec2 s=c*r2*uSplit*.02;
  vec3 col=vec3(texture(tScene,uv+s).r,texture(tScene,uv).g,texture(tScene,uv-s).b);
  // Bring back the bite that is lost when a smaller picture is enlarged. Works on compressed values, so bright edges do not ring.
  if(uSharp>0.){ vec3 q=vec3(.3,.6,.1); float m=dot(col,q), a1=dot(texture(tScene,uv+vec2(uPx.x,0.)).rgb,q), a2=dot(texture(tScene,uv-vec2(uPx.x,0.)).rgb,q), a3=dot(texture(tScene,uv+vec2(0.,uPx.y)).rgb,q), a4=dot(texture(tScene,uv-vec2(0.,uPx.y)).rgb,q);
    float t=m/(1.+m), avg=(a1/(1.+a1)+a2/(1.+a2)+a3/(1.+a3)+a4/(1.+a4))*.25, lo=min(min(a1,a2),min(a3,a4)), hi=max(max(a1,a2),max(a3,a4)); float n=clamp(t+(t-avg)*uSharp,0.,.995); n=clamp(n/(1.-n),min(m,lo)*.8,max(m,hi)*1.2); col*=n/max(m,1e-5); }
  vec3 bl=texture(tBloom,uv).rgb, wide=texture(tWide,uv).rgb;
  if(line>0.){ vec3 deep=mix(col,wide,.55)*vec3(.32,.62,.72)+vec3(.002,.006,.009); col=mix(col,deep,line); }
  col=mix(col,bl,uBloom)+wide*uHalo*vec3(1.,.42,.2)+texture(tStreak,uv).rgb*uStreak*vec3(.55,.75,1.);
  col*=uExposure*(1.-uVignette*smoothstep(.1,.62,r2*1.35));
  col=film(col);
  float l=dot(col,vec3(.2126,.7152,.0722));
  col=mix(vec3(l),col,uSat);
  col=mix(col,col*col*(3.-2.*col),uContrast);
  col=col*mix(uLow,uHigh,smoothstep(.05,.7,l));
  col+=grain(floor(gl_FragCoord.xy/max(1.,uRes.y/1100.))+fract(uT*7.31)*913.)*uGrain*(1.-l*.75);
  col=mix(col,uFlash,step(.0001,uFlash.r+uFlash.g+uFlash.b)*0.)+uFlash;
  o=vec4(max(col,0.)*uFade,1.);
}`;

export class FilmCamera {
  constructor(canvas, { steps = 18, taps = 24 } = {}) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' }));
    r.autoClear = false; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false;
    this.lens = new THREE.PerspectiveCamera(34, 1, 0.1, 400);
    this.main = target({ depthBuffer: true, samples: 4, depthTexture: new THREE.DepthTexture(2, 2, THREE.UnsignedIntType) });
    this.mirror = target({ depthBuffer: true, samples: 0, depthTexture: new THREE.DepthTexture(2, 2, THREE.UnsignedIntType) });
    this.mirrorHaze = target(); this.reflection = target();
    this.hazeA = target(); this.hazeB = target(); this.frame = target(); this.small = target({ minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.soft = target(); this.soft2 = target(); this.sharp = target(); this.streak = target();
    this.mips = Array.from({ length: 6 }, () => target()); this.ups = Array.from({ length: 5 }, () => target());
    const smoke = smokeTexture();
    const haze = { tDepth: null, tAir: null, tSmoke: smoke, uBack: new THREE.Matrix4(), uCam: new THREE.Vector3(), uMin: new THREE.Vector3(), uMax: new THREE.Vector3(1, 1, 1), uLo: new THREE.Vector3(), uHi: new THREE.Vector3(1, 1, 1), uSlant: new THREE.Vector2(), uA: new THREE.Vector3(), uB: new THREE.Vector3(), uC: new THREE.Vector3(), uToward: new THREE.Vector3(0, 0, -1), uFog: new THREE.Vector4(), uGlow: new THREE.Vector4(), uT: 0, uMirror: 0, uFar: 200, uForward: 0.45, uWind: new THREE.Vector3(0.35, 0.05, 0.22), uWave: 1e4, uCrisp: new THREE.Vector2(0, 1), uByFloor: 0, uFloors: [0, 1, 2, 3].map(() => new THREE.Vector4(1, 1, 1, 0)) };
    // One haze program for each kind of light: baked air, a sunbeam, a torch.
    this.hazes = {};
    this.hazeFor = (kind) => (this.hazes[kind] ??= [steps, Math.round(steps * 0.6)].map((n) => new Pass(HAZE, { ...haze, uBack: new THREE.Matrix4(), uCam: new THREE.Vector3(), uMin: new THREE.Vector3(), uMax: new THREE.Vector3(1, 1, 1), uSunDir: new THREE.Vector3(0, 1, 0), uSunCol: new THREE.Vector3(), uHole: new THREE.Vector4(0, 1, 0, 1), tShadow: null, uShadowMat: new THREE.Matrix4(), uTorchPos: new THREE.Vector3(), uTorchDir: new THREE.Vector3(0, 0, -1), uTorchCol: new THREE.Vector3(), uTorchCone: new THREE.Vector2(0.9, 0.95), uGate: new THREE.Vector4(), uGateDir: new THREE.Vector3(0, 0, 1), uGateCol: new THREE.Vector3(), uGateZ: 0 }, { defines: { STEPS: n, [kind]: 1 } })));
    this.soften = new Pass(SOFTEN, { tHaze: null, tDepth: null, uStep: new THREE.Vector2(), uClip: new THREE.Vector2() });
    this.join = new Pass(JOIN, { tScene: null, tHaze: null, tDepth: null, uClip: new THREE.Vector2(), uFit: 0 });
    const lens = { uLens: { isUniform: true, value: new THREE.Vector4() }, uClip: { isUniform: true, value: new THREE.Vector2() } }; this.lensU = lens;
    this.shrink = new Pass(SHRINK, { tScene: null, tDepth: null, uPx: new THREE.Vector2(), ...lens }); this.blur = new Pass(LENS, { tSmall: null, uPx: new THREE.Vector2(), uMax: 1 }, { defines: { TAPS: taps } });
    this.calm = new Pass(CALM, { t: null, uPx: new THREE.Vector2() });
    this.lensMix = new Pass(LENSMIX, { tScene: null, tSoft: null, tDepth: null, ...lens });
    this.down = new Pass(DOWN, { t: null, uPx: new THREE.Vector2(), uFirst: 0, uKnee: 1 }); this.up = new Pass(UP, { t: null, uPx: new THREE.Vector2(), uMix: 1 });
    this.upAdd = new Pass(UP, { t: null, uPx: new THREE.Vector2(), uMix: 1 }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, transparent: true });
    this.streaks = new Pass(STREAK, { t: null, uPx: new THREE.Vector2() });
    this.grade = new Pass(GRADE, { tScene: null, tBloom: null, tWide: null, tStreak: null, uRes: new THREE.Vector2(), uPx: new THREE.Vector2(), uExposure: 1, uBloom: 0.1, uHalo: 0, uStreak: 0, uVignette: 0.5, uGrain: 0.03, uSplit: 1, uT: 0, uFade: 1, uSat: 1, uContrast: 0.2, uSink: 0, uSharp: 0, uLow: new THREE.Vector3(1, 1, 1), uHigh: new THREE.Vector3(1, 1, 1), uFlash: new THREE.Vector3() });
    this.back = new THREE.Matrix4();
  }

  // out = pixels of the canvas per CSS pixel; inner = pixels the scene itself is rendered at.
  resize(w, h, out = 1.5, inner = 1.1) {
    this.W = w; this.H = h; this.out = out; this.inner = inner;
    this.renderer.setPixelRatio(out); this.renderer.setSize(w, h, false);
    const s = inner, W = Math.max(8, Math.round(w * s)), H = Math.max(8, Math.round(h * s)), set = (t, k) => t.setSize(Math.max(2, Math.round(W * k)), Math.max(2, Math.round(H * k)));
    set(this.main, 1); set(this.mirror, 0.5); set(this.reflection, 0.5); set(this.mirrorHaze, 0.25); set(this.hazeA, 0.5); set(this.hazeB, 0.5); set(this.frame, 1); set(this.sharp, 1); set(this.small, 0.5); set(this.soft, 0.5); set(this.soft2, 0.5);
    this.mips.forEach((m, i) => set(m, 0.5 ** (i + 1))); this.ups.forEach((m, i) => set(m, 0.5 ** (i + 1))); set(this.streak, 0.125);
    this.w = W; this.h = H; this.lens.aspect = w / h;
  }

  // set: { scene, air?, light:[A,B,C], toward, mirror:{hide:[]}, over? }   look: numbers for this frame
  shoot(set, look, t) {
    const r = this.renderer, cam = this.lens, [haze, hazeMirror] = set.air ? this.hazeFor(set.air.kind ?? 'BAKED') : [];
    cam.updateMatrixWorld();
    const clip = new THREE.Vector2(cam.near, cam.far), back = this.back.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
    r.info.reset();

    const fog = (p, mirror, depth) => {
      const q = p.u; q.tDepth.value = depth; q.tAir.value = set.air.tex ?? null; q.uBack.value.copy(back); q.uCam.value.copy(cam.position); q.uLo.value.copy(set.air.lo); q.uHi.value.copy(set.air.hi);
      set.air.bind?.(q, look); q.uWave.value = set.wave ?? 1e4; q.uCrisp.value.set(...(look.crisp ?? [0, 1])); q.uByFloor.value = set.floors ? 1 : 0; set.floors?.forEach((f, i) => q.uFloors.value[i].copy(f));
      if (set.air.tex) { q.uMin.value.copy(set.air.min); q.uMax.value.copy(set.air.max); q.uSlant.value.copy(set.air.slant);
      q.uA.value.copy(set.light[0]).multiplyScalar(set.air.scale[0] * look.hazeGain); q.uB.value.copy(set.light[1]).multiplyScalar(set.air.scale[1] * look.hazeGain * (look.hazeB ?? 1)); q.uC.value.copy(set.light[2]).multiplyScalar(set.air.scale[2] * look.hazeGain * (look.hazeC ?? 1)); }
      q.uToward.value.copy(set.toward); q.uFog.value.set(look.haze, look.mist, look.mistFall, look.smoke); q.uGlow.value.set(...look.air, 0); q.uT.value = t; q.uMirror.value = mirror; q.uForward.value = look.forward;
    };

    if (set.mirror) {
      const hidden = set.mirror.hide.filter((m) => m.visible); hidden.forEach((m) => { m.visible = false; });
      set.scene.scale.y = -1; set.flip?.(-1); r.setRenderTarget(this.mirror); r.setClearColor(0x000000, 1); r.clear(); r.render(set.scene, cam);
      set.scene.scale.y = 1; set.flip?.(1); hidden.forEach((m) => { m.visible = true; }); set.scene.updateMatrixWorld(true);
      if (set.air) { fog(hazeMirror, 1, this.mirror.depthTexture); hazeMirror.draw(r, this.mirrorHaze); this.join.draw(r, this.reflection, { tScene: this.mirror.texture, tHaze: this.mirrorHaze.texture, tDepth: null, uFit: 0 }); }
      else this.up.draw(r, this.reflection, { t: this.mirror.texture, uMix: 1 });
    }

    r.setRenderTarget(this.main); r.setClearColor(0x000000, 1); r.clear(); r.render(set.scene, cam);

    if (set.air) {
      fog(haze, 0, this.main.depthTexture); haze.draw(r, this.hazeA);
      const s = this.soften.u; s.tDepth.value = this.main.depthTexture; s.uClip.value.copy(clip);
      s.uStep.value.set(1.4 / this.hazeA.width, 0); this.soften.draw(r, this.hazeB, { tHaze: this.hazeA.texture });
      s.uStep.value.set(0, 1.4 / this.hazeA.height); this.soften.draw(r, this.hazeA, { tHaze: this.hazeB.texture });
      this.join.u.uClip.value.copy(clip); this.join.draw(r, this.frame, { tScene: this.main.texture, tHaze: this.hazeA.texture, tDepth: this.main.depthTexture, uFit: 1 });
    } else this.join.draw(r, this.frame, { tScene: this.main.texture, tHaze: CLEAR, tDepth: null, uFit: 0 });

    let pic = this.frame;
    if (look.aperture > 0.001) {
      const l = this.lensU, D = this.main.depthTexture, max = (look.maxBlur * this.h) / 800; l.uLens.value.set(look.focus, look.aperture, max, 0); l.uClip.value.copy(clip);
      this.shrink.u.uPx.value.set(1 / this.w, 1 / this.h); this.shrink.draw(r, this.small, { tScene: this.frame.texture, tDepth: D });
      this.blur.u.uPx.value.set(1 / this.w, 1 / this.h); this.blur.draw(r, this.soft, { tSmall: this.small.texture, uMax: max }); this.calm.u.uPx.value.set(1 / this.soft.width, 1 / this.soft.height); this.calm.draw(r, this.soft2, { t: this.soft.texture }); this.lensMix.draw(r, this.sharp, { tScene: this.frame.texture, tSoft: this.soft2.texture, tDepth: D }); pic = this.sharp;
    }

    // Dust goes in after the lens blur: each speck already knows how soft it should be.
    if (set.over) { set.overDepth?.(this.main.depthTexture, clip, this.w, this.h); r.setRenderTarget(pic); r.render(set.over, cam); }

    let src = pic; this.mips.forEach((m, i) => { this.down.u.uPx.value.set(0.5 / m.width, 0.5 / m.height); this.down.draw(r, m, { t: src.texture, uFirst: i ? 0 : 1, uKnee: look.knee }); src = m; });
    this.streaks.u.uPx.value.set(1 / this.mips[2].width, 0); this.streaks.draw(r, this.streak, { t: this.mips[2].texture });
    // Climb back up, adding each level.
    let low = this.mips[5];
    for (let i = 4; i >= 0; i--) { const to = this.ups[i]; this.up.u.uPx.value.set(1 / low.width, 1 / low.height); this.up.draw(r, to, { t: low.texture, uMix: look.spread }); this.upAdd.u.uPx.value.set(0.0, 0.0); this.upAdd.draw(r, to, { t: this.mips[i].texture, uMix: 1 }); low = to; }

    const g = this.grade.u; g.uRes.value.set(this.W * this.out, this.H * this.out); g.uPx.value.set(1 / this.w, 1 / this.h);
    g.uLow.value.set(...look.low); g.uHigh.value.set(...look.high); g.uFlash.value.setScalar(look.flash);
    this.grade.draw(r, null, { tScene: pic.texture, tBloom: this.ups[0].texture, tWide: this.ups[3].texture, tStreak: this.streak.texture, uExposure: look.exposure, uBloom: look.bloom, uHalo: look.halo, uStreak: look.streak, uVignette: look.vignette, uGrain: look.grain, uSplit: look.split, uT: t, uFade: look.fade, uSat: look.sat, uContrast: look.contrast, uSink: look.sink, uSharp: look.sharp });
  }
}

// What a frame looks like unless a scene says otherwise.
export const LOOK = { exposure: 1, bloom: 0.12, halo: 0.03, streak: 0.02, knee: 0.9, spread: 0.85, vignette: 0.55, grain: 0.035, sharp: 0.9, split: 0.3, fade: 1, flash: 0, sat: 1.05, contrast: 0.35, sink: 0, low: [1, 1, 1], high: [1, 1, 1], haze: 0.012, mist: 0.02, mistFall: 0.25, smoke: 0.7, hazeGain: 1, air: [0, 0, 0], forward: 0.45, focus: 20, aperture: 0, maxBlur: 14 };

const CLEAR = (() => { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); t.needsUpdate = true; return t; })();

// Seamless 3D smoke, made once at start.
function smokeTexture(N = 48) {
  const d = new Uint8Array(N * N * N), rnd = (x, y, z, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const f = (t) => t * t * (3 - 2 * t);
  const noise = (x, y, z, per, s) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = f(x - X), v = f(y - Y), w = f(z - Z), g = (i, j, k) => rnd((X + i) % per, (Y + j) % per, (Z + k) % per, s), l = (a, b, t) => a + (b - a) * t; return l(l(l(g(0, 0, 0), g(1, 0, 0), u), l(g(0, 1, 0), g(1, 1, 0), u), v), l(l(g(0, 0, 1), g(1, 0, 1), u), l(g(0, 1, 1), g(1, 1, 1), u), v), w); };
  let i = 0; for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let v = 0, a = 0.55, p = 4; for (let k = 0; k < 3; k++) { v += a * noise((x / N) * p, (y / N) * p, (z / N) * p, p, k + 1); a *= 0.5; p *= 2; } d[i++] = Math.min(255, Math.max(0, (v - 0.12) * 1.32 * 255)); }
  const t = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
