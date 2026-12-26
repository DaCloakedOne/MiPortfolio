// The 3D rider from rider-kit, driven in world space. Clips: Idle, Drive, Wave.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { clamp } from './noise.js';

const UP = new THREE.Vector3(0, 1, 0), turn = new THREE.Quaternion();
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export class Rider {
  constructor(model, clips, calm) {
    this.calm = calm; this.model = model; this.root = new THREE.Group(); this.root.rotation.order = 'YXZ'; this.root.add(model);
    model.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = !/smoke/i.test(o.name); } });
    this.mixer = new THREE.AnimationMixer(model); this.actions = {};
    for (const c of clips) this.actions[c.name] = this.mixer.clipAction(c);
    this.actions.Wave.setLoop(THREE.LoopOnce, 1);
    this.current = this.actions.Idle.play(); this.mixer.addEventListener('finished', () => this.play('Idle'));
    this.steering = model.getObjectByName('Steering'); this.rest = this.steering.quaternion.clone();
    this.pos = this.root.position; this.heading = Math.PI; this.speed = 0;
  }
  play(name) {
    const next = this.actions[name]; if (next === this.current) return;
    next.reset().play(); this.current.crossFadeTo(next, .25, false); this.current = next;
  }
  wave() { if (this.current === this.actions.Idle && !this.calm) this.play('Wave'); }
  // wanted: heading in radians; speed: metres per second
  update(dt, wanted, speed, quick = 7) {
    const diff = wrap(wanted - this.heading), step = diff * (this.calm ? 1 : Math.min(1, dt * quick)); this.heading += step;
    this.speed += (speed - this.speed) * Math.min(1, dt * 8);
    if (this.speed > .9) this.play('Drive'); else if (this.speed < .45 && this.current === this.actions.Drive) this.play('Idle');
    if (this.current === this.actions.Drive) this.current.timeScale = clamp(this.speed / 7, .5, 2.6);
    this.root.rotation.y = this.heading;
    const lean = clamp(-step / Math.max(dt, .004) * .16, -.42, .42) * clamp(this.speed / 4);
    this.root.rotation.z += (lean - this.root.rotation.z) * Math.min(1, dt * 7);
    this.mixer.update(this.calm ? 0 : dt);
    this.steering.quaternion.copy(this.rest).premultiply(turn.setFromAxisAngle(UP, clamp(diff * .4, -.22, .22)));
  }
}

export async function loadRider(url, calm) {
  const gltf = await new GLTFLoader().loadAsync(url);
  // a second copy, painted flat, for the silhouette on the opening mountains
  const dark = clone(gltf.scene), flat = c => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide });
  const body = flat(0x2a1230), dust = new THREE.MeshBasicMaterial({ color: 0xf6c9b4, transparent: true, opacity: .55 }), lamp = flat(0xffe9b0), scarf = flat(0xfff0e0);
  dark.traverse(o => { if (o.isMesh) { const n = o.name; o.material = /smoke/i.test(n) ? dust : /headlamp/i.test(n) ? lamp : /scarf/i.test(n) ? scarf : body; } });
  return [new Rider(gltf.scene, gltf.animations, calm), new Rider(dark, gltf.animations, calm)];
}
