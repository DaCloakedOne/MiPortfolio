/**
 * Drives the rider between the sections marked data-rider-stop.
 * Each one holds an empty .bay element: the space in the layout kept free for the rider.
 * Its layer (.road) belongs to the page, so a parked rider scrolls with its section,
 * and it sits behind the content, so passing traffic never covers text or buttons.
 *
 * After changing this file or rider-guide.js, run: npm run build
 */
import { createRiderGuide } from './rider-guide.js';

async function start() {
  if (navigator.connection?.saveData) return;            // the model is several MB
  const stops = [...document.querySelectorAll('[data-rider-stop]')]
    .map(el => ({ el, bay: el.querySelector('.bay'), left: el.dataset.riderSide === 'left' }));
  const road = document.querySelector('.road');
  if (!road || !stops.length) return;

  const rider = await createRiderGuide({ modelUrl: 'assets/models/rider.glb', follow: false, size: 360, speed: 760 });
  const canvas = rider.three.renderer.domElement;
  canvas.style.position = 'absolute';
  road.append(canvas);

  let now = null, waved = new Set(), parked = false;
  const spot = s => {
    const b = s.bay.getBoundingClientRect();
    return { x: b.left + scrollX + b.width / 2, y: b.top + scrollY + b.height / 2 };
  };
  const go = async s => {
    if (s === now) return;
    const first = !now, to = spot(s), at = rider.position;
    now = s; parked = false; road.dataset.at = s.el.dataset.riderStop; road.dataset.state = 'driving';
    // too far, or a small screen full of text: come in from the stop's own side of the page
    if (first || innerWidth <= 900 || Math.hypot(to.x - at.x, to.y - at.y) > innerHeight * 1.1)
      rider.place(s.left ? -canvas.clientWidth / 2 : innerWidth + canvas.clientWidth / 2, to.y);
    if (!await rider.driveTo(to.x, to.y)) return;         // replaced by a newer trip
    parked = true; road.dataset.state = 'parked';
    if (!waved.has(s)) { waved.add(s); rider.wave(); }
  };

  // go to the fully visible bay nearest the middle of the screen
  let queued = 0;
  const choose = () => {
    queued = 0;
    let best = null, near = Infinity;
    for (const s of stops) {
      const b = s.bay.getBoundingClientRect(), off = Math.abs(b.top + b.height / 2 - innerHeight / 2);
      if (b.top > 60 && b.bottom < innerHeight + 20 && off < near) { best = s; near = off; }
    }
    if (best) go(best);
  };
  addEventListener('scroll', () => { queued ||= requestAnimationFrame(choose); }, { passive: true });
  choose();

  // the bay moves when the layout does
  new ResizeObserver(() => {
    if (!now) return;
    const to = spot(now), at = rider.position;
    if (Math.hypot(to.x - at.x, to.y - at.y) < 2) return;
    if (parked) rider.place(to.x, to.y);
    else { const s = now; now = null; waved.add(s); go(s); }
  }).observe(document.body);
}

const begin = () => start().catch(e => console.warn('Rider guide not started:', e));
if (document.readyState === 'complete') begin();
else addEventListener('load', begin, { once: true });
