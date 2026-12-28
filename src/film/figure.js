// A person as a lit relief: the photograph for colour, the relief for shape, film lights for everything else.
import * as THREE from 'three';

export function figure({ map, relief, w, h, depth = 0.14 }) {
  const u = {
    map: { value: map }, tRelief: { value: relief }, uDepth: { value: h * depth }, uFlip: { value: 1 },
    uKeyDir: { value: new THREE.Vector3(0.6, 0.35, 0.6) }, uKey: { value: new THREE.Vector3() },
    uSideDir: { value: new THREE.Vector3(-0.8, 0.2, 0.3) }, uSide: { value: new THREE.Vector3() },
    uRimDir: { value: new THREE.Vector3(1, 0.1, 0) }, uRim: { value: new THREE.Vector3() }, uFill: { value: new THREE.Vector3(0.01, 0.01, 0.012) },
    uTone: { value: new THREE.Vector4(1, 1, 1, 1.0) }, uFoot: { value: 0.12 }, uT: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: u, side: THREE.DoubleSide, transparent: true, depthWrite: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
    vertexShader: `uniform sampler2D tRelief; uniform float uDepth; out vec2 vT; out vec3 vP;
void main(){ vT=vec2(uv.x,1.-uv.y); vec3 p=position; p.z+=texture(tRelief,vT).b*uDepth; vec4 w=modelMatrix*vec4(p,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `precision highp float; out vec4 o; in vec2 vT; in vec3 vP; uniform sampler2D map,tRelief; uniform vec3 uKeyDir,uKey,uSideDir,uSide,uRimDir,uRim,uFill; uniform vec4 uTone; uniform float uFlip,uFoot,uT;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
void main(){
  vec4 c=texture(map,vT); c.rgb/=max(c.a,.004); if(uFlip<0.&&vP.y*uFlip<0.) discard;
  // The crop at the bottom of the photo melts into the mist.
  float foot=smoothstep(0.,uFoot,(1.-vT.y)-(n2(vT*vec2(7.,5.)+uT*.05)-.5)*uFoot*.7);
  float a=c.a*foot;
  if(a<.02) discard;
  vec3 col=pow(max(c.rgb,0.),vec3(2.2)); float l=dot(col,vec3(.3,.59,.11)); col=mix(vec3(l),col,uTone.w)*uTone.rgb;
  vec3 r=texture(tRelief,vT).rgb, n; n.xy=r.rg*2.-1.; n.z=sqrt(max(.0001,1.-dot(n.xy,n.xy)));
  float k=smoothstep(-.16,1.,dot(n,uKeyDir)); k*=k*(1.35-.35*k); float s=smoothstep(-.2,1.,dot(n,uSideDir)); s*=s;
  // Light from behind only catches surfaces that turn away from us, and wraps thinly round the outline.
  float edge=0.; for(int i=1;i<=4;i++) edge+=1.-textureLod(map,vT+uRimDir.xy*vec2(.0042,-.0029)*float(i),1.).a; edge*=.25;
  float turn=max(dot(normalize(n.xy+1e-4),uRimDir.xy),0.)*pow(1.-n.z,2.2);
  vec3 lit=col*(uFill+uKey*k+uSide*s)+(col*.8+.012)*uRim*(turn*1.3+edge*edge*.5);
  o=vec4(lit*a,a);
}`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 96, 144), material); mesh.frustumCulled = false;
  mesh.key = (x, y, z, r, g, b) => { u.uKeyDir.value.set(x, y, z).normalize(); u.uKey.value.set(r, g, b); };
  mesh.u = u; return mesh;
}
