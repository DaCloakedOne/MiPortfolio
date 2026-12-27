// The landing headline: sizes the thin line to end exactly under the name, then reveals it.
// The name rises like the sun behind a ridge, orange first, and the thin line is drawn left to right.
{
  const h1 = document.querySelector('#hero h1'), who = h1.querySelector('.who'), role = h1.querySelector('.role'), name = who.textContent;
  const fit = () => {
    const em = parseFloat(getComputedStyle(who).fontSize), now = parseFloat(getComputedStyle(role).fontSize), room = who.offsetWidth - em * .085;
    h1.classList.remove('wrap');
    const size = now * room / role.offsetWidth;
    h1.style.setProperty('--room', room + 'px'); h1.style.setProperty('--thin', Math.max(size, 17) + 'px');
    h1.classList.toggle('wrap', size < 14.5);            // on narrow phones, two readable lines instead of one tiny one
    if (size >= 14.5) h1.style.setProperty('--thin', size + 'px');
  };
  // letters move one by one; screen readers still get the whole name
  who.setAttribute('role', 'text'); who.setAttribute('aria-label', name);
  who.replaceChildren(...[...name].map((c, i) => { const s = document.createElement('i'); s.setAttribute('aria-hidden', 'true'); s.style.setProperty('--i', i); s.textContent = c === ' ' ? '\u00a0' : c; return s; }));
  const reveal = () => { h1.classList.remove('rise'); h1.classList.add('wait'); void h1.offsetWidth; h1.classList.replace('wait', 'rise'); };
  h1.classList.add('wait'); fit();
  addEventListener('resize', fit); document.fonts.addEventListener('loadingdone', fit);
  Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 900))]).then(() => { fit(); reveal(); });
  window.rideTitle = { reveal, say(text) { role.textContent = text; fit(); reveal(); } };
}
