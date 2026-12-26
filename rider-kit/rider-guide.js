/**
 * Rider Guide: a small 3D rider that drives between sections of a page.
 *
 *   import { createRiderGuide } from './rider-guide.js';
 *   createRiderGuide({ modelUrl: '/models/rider.glb' });
 *
 * Mark each section:  <section data-rider-stop="My projects" data-rider-side="right">
 * Needs the "three" package.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export async function createRiderGuide({ modelUrl, size = 280, speed = 520 } = {}) {
  const stops = [...document.querySelectorAll('[data-rider-stop]')];
  if (!stops.length) return null;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const px = () => Math.min(size, innerWidth * 0.46);

  const gltf = await new GLTFLoader().loadAsync(modelUrl);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:fixed;left:0;top:0;z-index:999;pointer-events:none';
  const ui = document.createElement('div');
  ui.style.cssText = 'position:absolute;left:50%;bottom:96%;transform:translateX(-50%);pointer-events:auto;'
    + 'background:#fff;color:#16181d;border-radius:14px;padding:8px 10px;box-shadow:0 6px 24px #0003;'
    + 'font:600 14px system-ui,sans-serif;white-space:nowrap;display:flex;gap:8px;align-items:center;transition:opacity .2s';
  const button = (text, label) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = text; b.setAttribute('aria-label', label);
    b.style.cssText = 'border:0;border-radius:8px;background:#16181d;color:#fff;width:28px;height:28px;cursor:pointer';
    return b;
  };
  const prev = button('←', 'Previous section'), next = button('→', 'Next section');
  const title = document.createElement('span'); title.setAttribute('aria-live', 'polite');
  ui.append(prev, title, next);
  wrap.append(renderer.domElement, ui);
  document.body.append(wrap);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.7;
  const sun = new THREE.DirectionalLight(0xfff2df, 2.2); sun.position.set(2, 4, 3); scene.add(sun);
  const model = gltf.scene; scene.add(model);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 32),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.scale.set(0.34, 1.05, 1); model.add(shadow);

  // orthographic camera, looking down 18 degrees: the page behaves like a road
  const ELEV = THREE.MathUtils.degToRad(18), HALF = 1.32;
  const camera = new THREE.OrthographicCamera(-HALF, HALF, HALF, -HALF, 0.1, 20);
  camera.position.set(0, 0.82 + Math.sin(ELEV) * 6, Math.cos(ELEV) * 6);
  camera.lookAt(0, 0.82, 0);

  const mixer = new THREE.AnimationMixer(model);
  const act = {};
  for (const c of gltf.animations) act[c.name] = mixer.clipAction(c);
  act.Wave.setLoop(THREE.LoopOnce, 1);
  let current = act.Idle.play();
  const play = (name) => {
    const a = act[name];
    if (a === current) return;
    a.reset().play(); current.crossFadeTo(a, 0.25, false); current = a;
  };
  mixer.addEventListener('finished', () => play('Idle'));
  const steering = model.getObjectByName('Steering');
  const steerRest = steering.quaternion.clone(), turn = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);

  const resize = () => { renderer.setSize(px(), px()); };
  resize();

  let index = 0, heading = 0.55, moving = false, locked = 0;
  const pos = new THREE.Vector2(-px(), innerHeight - px()), target = new THREE.Vector2();
  const aim = () => {
    const s = stops[index], w = px();
    const left = (s.dataset.riderSide || (index % 2 ? 'right' : 'left')) === 'left';
    target.set(left ? 12 : innerWidth - w - 12, innerHeight - w - 8);
  };
  const setLabel = () => {
    title.textContent = stops[index].dataset.riderStop;
    prev.disabled = index === 0; next.disabled = index === stops.length - 1;
    prev.style.opacity = prev.disabled ? 0.3 : 1; next.style.opacity = next.disabled ? 0.3 : 1;
  };
  function goTo(i, scroll = true) {
    index = THREE.MathUtils.clamp(i, 0, stops.length - 1);
    setLabel(); aim();
    if (scroll) {
      locked = performance.now() + 1200;
      stops[index].scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
    }
    if (calm) pos.copy(target);
    else { moving = true; play('Drive'); }
  }
  prev.onclick = () => goTo(index - 1);
  next.onclick = () => goTo(index + 1);

  // follow the visitor's own scrolling
  const onScroll = () => {
    if (performance.now() < locked) return;
    const mid = innerHeight * 0.5;
    let best = 0;
    stops.forEach((s, i) => { if (s.getBoundingClientRect().top <= mid) best = i; });
    if (best !== index) goTo(best, false);
  };
  const onResize = () => { resize(); aim(); if (!moving) { moving = !calm; if (calm) pos.copy(target); else play('Drive'); } };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onResize);

  const clock = new THREE.Clock(), delta = new THREE.Vector2();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    let wanted = heading, steer = 0, v = 0;
    delta.subVectors(target, pos);
    const dist = delta.length();
    if (moving) {
      v = Math.min(speed, 80 + dist * 3);                 // ease in to the stop
      if (dist <= v * dt || dist < 2) {
        pos.copy(target); moving = false; play('Wave');
      } else pos.addScaledVector(delta, v * dt / dist);
      wanted = Math.atan2(delta.x, delta.y / Math.sin(ELEV));
    }
    if (!moving) wanted = pos.x < innerWidth / 2 ? 0.55 : -0.55;   // parked: face the content
    const diff = Math.atan2(Math.sin(wanted - heading), Math.cos(wanted - heading));
    heading += diff * Math.min(1, dt * 7);
    steer = moving ? THREE.MathUtils.clamp(diff * 0.4, -0.2, 0.2) : 0;
    model.rotation.y = heading;
    if (current === act.Drive) act.Drive.timeScale = THREE.MathUtils.clamp(v / 200, 0.4, 2.5);
    mixer.update(calm ? 0 : dt);
    steering.quaternion.copy(steerRest).premultiply(turn.setFromAxisAngle(UP, steer));
    ui.style.opacity = moving ? 0 : 1;
    ui.style.pointerEvents = moving ? 'none' : 'auto';
    // keep the speech bubble on screen
    const half = ui.offsetWidth / 2, centre = pos.x + px() / 2;
    const nudge = Math.max(half + 8 - centre, 0) + Math.min(innerWidth - 8 - half - centre, 0);
    ui.style.transform = `translateX(calc(-50% + ${nudge}px))`;
    wrap.style.transform = `translate(${pos.x}px, ${pos.y}px)`;
    renderer.render(scene, camera);
  });

  goTo(0, false);

  return {
    goTo,
    destroy() {
      renderer.setAnimationLoop(null); renderer.dispose(); pmrem.dispose(); wrap.remove();
      removeEventListener('scroll', onScroll); removeEventListener('resize', onResize);
    },
  };
}
