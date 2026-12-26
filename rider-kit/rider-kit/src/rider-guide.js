/**
 * Rider guide: a 3D rider that follows the mouse cursor around the page.
 *
 *   import { createRiderGuide } from './rider-guide.js';
 *   const rider = await createRiderGuide({ modelUrl: '/rider.glb' });
 *
 * It never blocks clicks and adds no buttons. Script your own routes with driveTo().
 * All coordinates are viewport (clientX / clientY) pixels. Needs the "three" package.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export async function createRiderGuide({
  modelUrl, size = 360, speed = 520, follow = true, gap = 24, start, zIndex = 999,
} = {}) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const px = () => Math.min(size, innerWidth * 0.56);

  const gltf = await new GLTFLoader().loadAsync(modelUrl);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setSize(px(), px());
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = `position:fixed;left:0;top:0;pointer-events:none;z-index:${zIndex}`;
  document.body.append(canvas);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.7;
  const sun = new THREE.DirectionalLight(0xfff2df, 2.2); sun.position.set(2, 4, 3); scene.add(sun);
  const model = gltf.scene; scene.add(model);
  model.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 32),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.scale.set(0.34, 1.05, 1); model.add(shadow);

  // orthographic camera looking down 18 degrees, so the page behaves like a road
  const ELEV = THREE.MathUtils.degToRad(18), HALF = 1.7;
  const camera = new THREE.OrthographicCamera(-HALF, HALF, HALF, -HALF, 0.1, 20);
  camera.position.set(0, 0.82 + Math.sin(ELEV) * 6, Math.cos(ELEV) * 6);
  camera.lookAt(0, 0.82, 0);

  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const clip of gltf.animations) actions[clip.name] = mixer.clipAction(clip);
  actions.Wave.setLoop(THREE.LoopOnce, 1);
  let current = actions.Idle.play();
  const play = name => {
    const next = actions[name];
    if (!next || next === current) return;
    next.reset().play(); current.crossFadeTo(next, 0.25, false); current = next;
  };
  mixer.addEventListener('finished', () => play('Idle'));
  const steering = model.getObjectByName('Steering');
  const steerRest = steering.quaternion.clone(), turn = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);

  // positions are the centre of the rider
  const pos = new THREE.Vector2(start?.x ?? px() / 2, start?.y ?? innerHeight - px() / 2);
  const target = pos.clone(), delta = new THREE.Vector2(), mouse = new THREE.Vector2();
  let following = follow, hasMouse = false, moving = false, heading = 0.55, side = -1, arrived = null;

  const settle = ok => { const done = arrived; arrived = null; done?.(ok); };
  const onPointer = e => { mouse.set(e.clientX, e.clientY); hasMouse = true; };
  const onResize = () => renderer.setSize(px(), px());
  addEventListener('pointermove', onPointer, { passive: true });
  addEventListener('pointerdown', onPointer, { passive: true });
  addEventListener('resize', onResize);

  // park beside the cursor, not on top of it
  const aimAtMouse = () => {
    const reach = px() * 0.34 + gap;
    if (mouse.x - pos.x > reach * 0.6) side = -1;          // cursor is to the right: trail on its left
    else if (pos.x - mouse.x > reach * 0.6) side = 1;
    if (mouse.x + side * reach < px() * 0.25) side = 1;
    if (mouse.x + side * reach > innerWidth - px() * 0.25) side = -1;
    target.set(mouse.x + side * reach, THREE.MathUtils.clamp(mouse.y, px() * 0.3, innerHeight - px() * 0.3));
  };

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    if (following && hasMouse && !calm) aimAtMouse();
    delta.subVectors(target, pos);
    const dist = delta.length();
    let wanted = heading, velocity = 0;
    if (!moving && dist > (following ? 30 : 2)) { moving = true; play('Drive'); }
    if (moving) {
      velocity = Math.min(speed, 80 + dist * 3);            // ease in
      if (dist <= Math.max(2, velocity * dt)) {
        pos.copy(target); moving = false; velocity = 0; play('Idle'); settle(true);
      } else {
        pos.addScaledVector(delta, velocity * dt / dist);
        wanted = Math.atan2(delta.x, delta.y / Math.sin(ELEV));
      }
    } else if (arrived && dist <= 2) settle(true);
    if (!moving) wanted = pos.x < innerWidth / 2 ? 0.55 : -0.55;   // parked: face the content
    const diff = Math.atan2(Math.sin(wanted - heading), Math.cos(wanted - heading));
    heading += diff * Math.min(1, dt * 7);
    model.rotation.y = heading;
    if (current === actions.Drive) actions.Drive.timeScale = THREE.MathUtils.clamp(velocity / 200, 0.4, 2.5);
    mixer.update(calm ? 0 : dt);
    const steer = moving ? THREE.MathUtils.clamp(diff * 0.4, -0.2, 0.2) : 0;
    steering.quaternion.copy(steerRest).premultiply(turn.setFromAxisAngle(UP, steer));
    canvas.style.transform = `translate(${pos.x - px() / 2}px, ${pos.y - px() / 2}px)`;
    renderer.render(scene, camera);
  });

  const api = {
    /** Turn mouse following on or off. */
    follow(on = true) {
      following = on;
      if (on) settle(false); else target.copy(pos);
    },
    /** Drive to a point. Turns following off. Resolves true on arrival, false if replaced. */
    driveTo(x, y) {
      settle(false); following = false; target.set(x, y);
      if (calm) pos.copy(target);
      return new Promise(resolve => { arrived = resolve; });
    },
    /** Drive next to an element that is on screen. */
    driveToElement(el, where = 'left') {
      const r = el.getBoundingClientRect(), half = px() * 0.34;
      const x = where === 'right' ? r.right + half : r.left - half;
      return api.driveTo(THREE.MathUtils.clamp(x, half, innerWidth - half), r.top + r.height / 2);
    },
    /** Jump straight to a point without driving. */
    place(x, y) { settle(false); following = false; moving = false; pos.set(x, y); target.set(x, y); play('Idle'); },
    wave() { if (!moving) play('Wave'); },
    setVisible(visible) { canvas.style.display = visible ? '' : 'none'; },
    get position() { return { x: pos.x, y: pos.y }; },
    get isMoving() { return moving; },
    /** For custom animation: the three.js objects. */
    three: { THREE, model, mixer, actions, scene, camera, renderer },
    destroy() {
      settle(false);
      renderer.setAnimationLoop(null); renderer.dispose(); pmrem.dispose(); canvas.remove();
      removeEventListener('pointermove', onPointer); removeEventListener('pointerdown', onPointer);
      removeEventListener('resize', onResize);
    },
  };
  return api;
}
