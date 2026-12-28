// A little wave tank: height moves up and down, and the pointer or a falling drop disturbs it.
import * as THREE from 'three';
import { Pass, target } from './camera.js';

export class Ripples {
  constructor(size = 256) {
    const o = { type: THREE.HalfFloatType, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping };
    this.a = target(o); this.b = target(o); this.a.setSize(size, size); this.b.setSize(size, size); this.size = size; this.queue = []; this.clock = 0;
    this.step = new Pass(`uniform sampler2D t; uniform float px; uniform vec4 uDrop; void main(){
      vec4 c=texture(t,vUv); float n=texture(t,vUv+vec2(0.,px)).x,s=texture(t,vUv-vec2(0.,px)).x,e=texture(t,vUv+vec2(px,0.)).x,w=texture(t,vUv-vec2(px,0.)).x;
      float v=c.y+((n+s+e+w)*.25-c.x)*1.86; v*=.9875; float h=(c.x+v)*.9985; float d=length(vUv-uDrop.xy)/uDrop.z; h+=uDrop.w*exp(-d*d*4.);
      o=vec4(h,v,(e-w)*.5*24.*.0156,(n-s)*.5*24.*.0156); }`, { t: null, px: 1 / size, uDrop: new THREE.Vector4(0, 0, 1, 0) });
  }
  drop(u, v, radius, strength) { if (this.queue.length < 6) this.queue.push([u, v, radius, strength]); }
  update(renderer, dt) {
    this.clock = Math.min(this.clock + dt, 0.05);
    while (this.clock > 1 / 60) {
      this.clock -= 1 / 60; const d = this.queue.shift(); this.step.u.uDrop.value.set(...(d ?? [0, 0, 1, 0]));
      this.step.draw(renderer, this.b, { t: this.a.texture }); [this.a, this.b] = [this.b, this.a];
    }
    return this.a.texture;
  }
}
