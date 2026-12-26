(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;

  /* ---------- Hero: one set of rectangles, two arrangements ----------
     Each part: [building x,y,w,h,r], [interface x,y,w,h,r], building fill, interface fill */
  const P = [241, 240, 234], S = [251, 250, 246], B = [28, 58, 176], T = [221, 227, 246], M = [150, 168, 224];
  const parts = [
    [[205, 250, 86, 86, 43], [860, 212, 84, 84, 42], P, B, 1],         // tree crown -> donut
    [[246, 336, 4, 84, 0], [560, 268, 38, 62, 0], P, M, 1],            // trunk -> bar
    [[1000, 50, 52, 52, 26], [984, 28, 24, 24, 12], P, S, 1],          // sun -> avatar
    [[340, 250, 520, 170, 0], [180, 20, 840, 420, 0], P, P, 0],        // ground floor -> window
    [[690, 40, 170, 212, 0], [180, 60, 145, 380, 0], P, T, 0],         // tower -> sidebar
    [[280, 110, 410, 140, 0], [350, 182, 420, 160, 0], S, S, 0],       // upper floor -> chart
    [[330, 246, 545, 12, 0], [180, 20, 840, 40, 0], S, B, 0],          // slab -> title bar
    [[710, 306, 124, 114, 0], [790, 182, 210, 160, 0], S, S, 0],       // garage -> side panel
    [[306, 136, 74, 90, 0], [350, 80, 148, 82, 0], T, S, 0],           // windows -> KPI cards
    [[400, 136, 74, 90, 0], [517, 80, 148, 82, 0], T, S, 0],
    [[494, 136, 74, 90, 0], [684, 80, 148, 82, 0], T, S, 0],
    [[588, 136, 74, 90, 0], [851, 80, 149, 82, 0], T, S, 0],
    [[712, 72, 126, 58, 0], [198, 84, 109, 24, 0], T, B, 0],           // tower windows -> nav
    [[712, 156, 126, 58, 0], [198, 118, 109, 24, 0], T, T, 0],
    [[682, 28, 190, 12, 0], [198, 152, 109, 24, 0], S, T, 0],
    [[372, 292, 92, 68, 0], [380, 262, 38, 68, 0], T, B, 0],           // ground windows, door -> bars
    [[484, 292, 92, 68, 0], [440, 232, 38, 98, 0], T, B, 0],
    [[606, 320, 62, 100, 0], [500, 208, 38, 122, 0], T, B, 0],
    [[594, 410, 86, 10, 0], [620, 244, 38, 86, 0], S, M, 0],           // step -> bar
    [[268, 98, 434, 12, 0], [680, 222, 38, 108, 0], S, M, 0],          // roof -> bar
    [[170, 372, 170, 48, 0], [350, 362, 315, 58, 0], P, S, 0],         // garden walls -> cards
    [[860, 372, 170, 48, 0], [685, 362, 315, 58, 0], P, S, 0]
  ];
  const svg = $('.draw'), h1 = $('.hero h1'), slider = $('#morph');
  const layer = $('#parts');
  const order = parts.map((p, i) => i).sort((a, b) => (parts[a][4] ? 1 : 0) - (parts[b][4] ? 1 : 0));
  const rects = parts.map(() => document.createElementNS('http://www.w3.org/2000/svg', 'rect'));
  let front = null;
  const stack = ui => {            // tree and sun sit behind the house but on top of the interface
    if (ui === front) return; front = ui;
    (ui ? order : parts.map((_, i) => i)).forEach(i => layer.append(rects[i]));
  };
  const drawMorph = p => {
    stack(p > .5);
    parts.forEach(([a, b, fa, fb], i) => {
      const d = i / parts.length * .35, t = ease(clamp((p - d) / .65));
      const v = a.map((n, k) => n + (b[k] - n) * t);
      const r = rects[i];
      ['x', 'y', 'width', 'height', 'rx'].forEach((n, k) => r.setAttribute(n, v[k].toFixed(1)));
      r.setAttribute('fill', `rgb(${fa.map((n, k) => Math.round(n + (fb[k] - n) * t))})`);
    });
    $('#asB').style.opacity = clamp(1 - p * 4);
    $('#asU').style.opacity = clamp(p * 4 - 3);
    h1.style.setProperty('--p', p.toFixed(3));
    slider.value = p * 100;
    slider.setAttribute('aria-valuetext', p < .5 ? 'Building' : 'Interface');
  };
  const small = matchMedia('(max-width:640px)');
  const fit = () => svg.setAttribute('viewBox', small.matches ? '150 -8 900 500' : '0 -8 1200 500');
  small.addEventListener('change', fit); fit();
  let raf = 0;
  const stop = () => cancelAnimationFrame(raf);
  if (calm) drawMorph(1);
  else {
    drawMorph(0);
    const t0 = performance.now() + 1100;
    const run = now => { const p = clamp((now - t0) / 2600); drawMorph(p); if (p < 1) raf = requestAnimationFrame(run); };
    raf = requestAnimationFrame(run);
  }
  slider.addEventListener('pointerdown', stop);
  slider.addEventListener('keydown', stop);
  slider.addEventListener('input', () => { stop(); drawMorph(slider.value / 100); });

  const hero = $('.hero');
  if (matchMedia('(hover:hover)').matches) {
    hero.addEventListener('pointermove', e => {
      const b = hero.getBoundingClientRect();
      hero.style.setProperty('--mx', e.clientX - b.left + 'px');
      hero.style.setProperty('--my', e.clientY - b.top + 'px');
      hero.classList.add('lit');
    });
    hero.addEventListener('pointerleave', () => hero.classList.remove('lit'));
  }

  /* ---------- Blueprint / final comparison ---------- */
  $$('.cmp').forEach(c => {
    const input = $('input', c);
    let id = 0;
    const set = v => { c.style.setProperty('--x', v + '%'); input.value = v; input.setAttribute('aria-valuetext', Math.round(v) + '% blueprint'); };
    input.addEventListener('input', () => { cancelAnimationFrame(id); set(+input.value); });
    if (calm) return set(50);
    set(100);
    new IntersectionObserver((es, o) => {
      if (!es[0].isIntersecting) return;
      o.disconnect();
      const t0 = performance.now();
      const run = n => { const t = clamp((n - t0) / 1500); set(100 - 62 * ease(t)); if (t < 1) id = requestAnimationFrame(run); };
      if (+input.value === 100) id = requestAnimationFrame(run);
    }, { threshold: .45 }).observe(c);
  });

  /* ---------- Preview image that follows the cursor on the project list ---------- */
  const peek = $('.peek'), others = $('.others');
  if (matchMedia('(hover:hover) and (min-width:901px)').matches) {
    $$('[data-peek]').forEach(r => {
      r.addEventListener('pointerenter', () => { peek.src = r.dataset.peek; peek.classList.add('on'); });
      r.addEventListener('pointerleave', () => peek.classList.remove('on'));
    });
    others.addEventListener('pointermove', e => {
      const b = others.getBoundingClientRect();
      peek.style.transform = `translate(${clamp(e.clientX - b.left + 26, 0, b.width - 270)}px,${e.clientY - b.top - 210}px)`;
    });
  }

  /* ---------- Process scene ---------- */
  const stage = $('.stage'), proc = $('.process'), steps = $$('.steps li');
  const so = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    const n = steps.indexOf(e.target) + 1;
    stage.dataset.step = n;
    proc.classList.toggle('built', n > 2);
    steps.forEach(s => s.classList.toggle('on', s === e.target));
  }), { rootMargin: innerWidth > 900 ? '-49% 0px -49% 0px' : '-74% 0px -24% 0px' });
  steps.forEach(s => so.observe(s));

  /* ---------- Playground ---------- */
  const setDlg = $('.set'), setImg = $('img', setDlg);
  let imgs = [], at = 0;
  const show = i => {
    at = (i + imgs.length) % imgs.length;
    setImg.src = `assets/img/home/${imgs[at]}.webp`;
    setImg.alt = `${$('#setTitle').textContent}, image ${at + 1} of ${imgs.length}`;
    $('#setCount').textContent = `${at + 1} of ${imgs.length}`;
  };
  const openSet = p => {
    imgs = p.dataset.set.split(' ');
    $('#setTitle').textContent = p.dataset.title;
    $('#setNote').textContent = p.dataset.note;
    $('.set .ctl div').hidden = imgs.length < 2;
    show(0); setDlg.showModal();
  };
  $('#prev').onclick = () => show(at - 1);
  $('#next').onclick = () => show(at + 1);
  setDlg.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') show(at - 1);
    if (e.key === 'ArrowRight') show(at + 1);
  });

  const board = $('.board'), pieces = $$('.piece');
  let z = pieces.length;
  const move = (p, x, y) => {
    x = clamp(x, -p.offsetLeft - p.offsetWidth * .4, board.clientWidth - p.offsetLeft - p.offsetWidth * .6);
    y = clamp(y, -p.offsetTop - p.offsetHeight * .4, board.clientHeight - p.offsetTop - p.offsetHeight * .6);
    p._x = x; p._y = y;
    p.style.setProperty('--dx', x + 'px'); p.style.setProperty('--dy', y + 'px');
  };
  pieces.forEach(p => {
    p._x = p._y = 0;
    let from = null, moved = false;
    p.addEventListener('pointerdown', e => {
      moved = false;
      if (small.matches || e.button) return;
      from = [e.clientX - p._x, e.clientY - p._y, e.clientX, e.clientY];
      p.setPointerCapture(e.pointerId); p.style.zIndex = ++z;
    });
    p.addEventListener('pointermove', e => {
      if (!from) return;
      if (!moved && Math.hypot(e.clientX - from[2], e.clientY - from[3]) < 5) return;
      moved = true; p.classList.add('drag');
      move(p, e.clientX - from[0], e.clientY - from[1]);
    });
    const end = () => { from = null; p.classList.remove('drag'); };
    p.addEventListener('pointerup', end); p.addEventListener('pointercancel', end);
    p.addEventListener('click', e => { if (moved && e.detail) { moved = false; return; } openSet(p); });
    p.addEventListener('keydown', e => {
      const d = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key];
      if (!d || small.matches) return;
      e.preventDefault(); p.style.zIndex = ++z; move(p, p._x + d[0], p._y + d[1]);
    });
  });
  $('#shuffle').onclick = () => pieces.forEach(p => {
    move(p, Math.random() * (board.clientWidth - p.offsetWidth) - p.offsetLeft, Math.random() * (board.clientHeight - p.offsetHeight) - p.offsetTop);
    p.style.setProperty('--r', (Math.random() * 12 - 6).toFixed(1) + 'deg');
  });
  $('#tidy').onclick = () => pieces.forEach(p => { move(p, 0, 0); p.style.setProperty('--r', '0deg'); });

  /* ---------- Case studies: open in place, linkable as #case-name ---------- */
  const cases = $$('.case');
  const sync = () => {
    const want = cases.find(c => '#' + c.id === location.hash);
    cases.forEach(c => { if (c !== want && c.open) c.close(); });
    if (want && !want.open) { want.showModal(); want.scrollTop = 0; }
  };
  $$('[data-case]').forEach(a => a.addEventListener('click', e => {
    e.preventDefault(); history.pushState({ inPage: true }, '', a.getAttribute('href')); sync();
  }));
  cases.forEach(c => c.addEventListener('close', () => {
    if (location.hash !== '#' + c.id) return;
    if (history.state && history.state.inPage) history.back();
    else history.replaceState(null, '', location.pathname);
  }));
  addEventListener('popstate', sync); sync();
  $$('dialog').forEach(d => {
    $('.close', d).onclick = () => d.close();
    d.addEventListener('click', e => { if (e.target === d) {
      const b = d.getBoundingClientRect();
      if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) d.close();
    } });
  });

  /* ---------- Copy email, current section ---------- */
  const copy = $('#copy');
  copy.onclick = async () => {
    try { await navigator.clipboard.writeText(copy.dataset.mail); copy.textContent = 'Email copied'; }
    catch { copy.textContent = 'Copy failed, select it above'; }
    setTimeout(() => copy.textContent = 'Copy email', 2400);
  };
  const links = $$('.bar li a');
  const no = new IntersectionObserver(es => es.forEach(e => {
    const l = links.find(a => a.hash === '#' + e.target.id);
    if (l) e.isIntersecting ? l.setAttribute('aria-current', 'true') : l.removeAttribute('aria-current');
  }), { rootMargin: '-45% 0px -54% 0px' });
  $$('main section[id]').forEach(s => no.observe(s));
})();
