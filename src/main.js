import { BEAT, BEAT_VH, wipeAt, clamp, range, smooth } from './timeline.js';
import { initFilms } from './films.js';
import { warmSections } from './warm.js';
import { initMovie } from './movie.js';
import { initHeader } from './header.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
initFilms(reduced);
initMovie(document.getElementById('play'), reduced);
initHeader(document.querySelector('.top'));

const root = document.documentElement;
const journey = document.getElementById('journey');
const stage = document.getElementById('stage');
const loadImages = (scope) => scope.querySelectorAll('img[data-src]').forEach((img) => {
  img.src = img.dataset.src;
  img.removeAttribute('data-src');
});

// Without WebGL, or with reduced motion, the same content reads as a normal page.
function goStatic() {
  root.classList.remove('live');
  loadImages(journey);
}

function hasWebGL() {
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'));
  } catch {
    return false;
  }
}

// Past the journey the logo gets a dark bar, so it stays readable over the page content.
new IntersectionObserver(([entry]) => {
  root.classList.toggle('past', !entry.isIntersecting && entry.boundingClientRect.top < 0);
}, { rootMargin: '-70px 0px 0px' }).observe(journey);

if (reduced || !hasWebGL()) goStatic();
else {
  root.classList.add('live');
  import('./scene.js')
    .then(({ createScene }) => createScene(document.getElementById('gl')))
    .then(start)
    .catch((error) => { console.error(error); goStatic(); });
}

function start(scene) {
  const hero = document.getElementById('hero');
  const techs = [...stage.querySelectorAll('.tech')].map((el) => ({ el, number: el.querySelector('[data-n]'), shown: '' }));
  const results = [...stage.querySelectorAll('.result')];
  const cabin = document.getElementById('cabin');
  const lineBefore = cabin.querySelector('.c1');
  const lineAfter = cabin.querySelector('.c2');
  const rail = document.getElementById('rail');
  const railButtons = [...rail.children];

  // Write a style only when it changes.
  const cache = new WeakMap();
  function set(el, name, value) {
    let seen = cache.get(el);
    if (!seen) cache.set(el, (seen = {}));
    if (seen[name] === value) return;
    seen[name] = value;
    el.style.setProperty(name, value);
  }
  function show(el, opacity, transform) {
    set(el, 'opacity', opacity.toFixed(3));
    if (transform) set(el, 'transform', transform);
  }

  let w = 0, h = 0;
  function resize() {
    const nw = stage.clientWidth, nh = stage.clientHeight;
    if (nw === w && nh === h) return;
    w = nw;
    h = nh;
    journey.style.height = `${Math.round(h * (1 + BEAT.end * BEAT_VH))}px`;
    const top = (el) => el.offsetTop;
    scene.resize(w, h, top(hero), Math.min(...techs.map((t) => top(t.el))));
  }
  resize();
  scene.warm();
  document.fonts?.ready.then(() => { w = 0; resize(); });
  new ResizeObserver(resize).observe(stage);

  const target = () => clamp(-journey.getBoundingClientRect().top / (h * BEAT_VH), 0, BEAT.end);

  railButtons.forEach((button) => button.addEventListener('click', () => {
    const top = journey.offsetTop + Number(button.dataset.go) * h * BEAT_VH;
    scrollTo({ top, behavior: 'smooth' });
  }));

  function paint(b, counts) {
    const out = range(b, 0.1, 0.8);
    show(hero, 1 - out, `translateY(${(-out * 40).toFixed(1)}px)`);

    techs.forEach((tech, i) => {
      const t = (b - BEAT.stations) / BEAT.station - i;
      const a = smooth(range(t, 0.14, 0.28)) * (1 - smooth(range(t, 0.7, 0.79)));
      show(tech.el, a, `translateY(${((1 - smooth(range(t, 0.14, 0.28))) * 36 - range(t, 0.7, 0.79) * 36).toFixed(1)}px)`);
      set(tech.el, '--facts', smooth(range(t, 0.36, 0.5)).toFixed(3));
      const n = Number(tech.number.dataset.n);
      const text = Math.max(1, counts[i]) + (counts[i] >= n ? tech.number.dataset.suffix || '' : '');
      if (text !== tech.shown) tech.number.textContent = tech.shown = text;
    });

    // Figures arrive from the end of the tunnel and fly past.
    results.forEach((el, i) => {
      const t = (b - BEAT.results - i * BEAT.result) / BEAT.result;
      const a = smooth(range(t, -0.12, 0.2)) * (1 - smooth(range(t, 0.78, 1)));
      const scale = 0.35 + 0.65 * smooth(range(t, -0.12, 0.3)) + 0.06 * range(t, 0.3, 0.78) + 1.1 * range(t, 0.78, 1) ** 2;
      show(el, a, `scale(${scale.toFixed(4)})`);
    });

    set(cabin, 'visibility', b > BEAT.exit ? 'visible' : 'hidden');
    const wipe = wipeAt(b);
    show(cabin, smooth(range(b, BEAT.exit + 0.7, BEAT.wipe)));
    show(lineBefore, 1 - range(wipe, 0.25, 0.5));
    show(lineAfter, range(wipe, 0.5, 0.8));

    const inTube = b > BEAT.stations && b < BEAT.exit;
    set(rail, 'opacity', inTube ? '1' : '0');
    set(rail, 'visibility', inTube ? 'visible' : 'hidden');
    const active = b >= BEAT.results ? 4 : Math.floor((b - BEAT.stations) / BEAT.station);
    railButtons.forEach((button, i) => {
      if (i === active) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    });
  }

  let b = target(), last = 0, frame = 0, born = 0;
  function tick(now) {
    frame = requestAnimationFrame(tick);
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016;
    last = now;
    born += dt;
    const to = target();
    b += (to - b) * (1 - Math.exp(-dt * 7)); // glide between wheel and touch steps
    if (Math.abs(to - b) < 0.0005) b = to;
    if (b > 5) scene.loadCabin();
    const counts = scene.render(b, now / 1000, clamp(b > 0.3 ? 1 : born / 1.7));
    paint(b, counts);
    if (warmFrames > 0) warmCopy(--warmFrames);
  }

  // Draw every text layer once, too faint to see, while the intro plays. Chrome prepares the
  // layers and their fades here and not in the middle of the first scroll.
  const layers = [...techs.map((t) => t.el), ...results, cabin, lineBefore, lineAfter, rail];
  let warmFrames = 20;
  function warmCopy(left) {
    if (b > 0.1 || !left) {
      warmFrames = 0;
      cabin.style.visibility = rail.style.visibility = 'hidden';
      [hero, ...layers].forEach((el) => cache.delete(el)); // the next paint writes the real values
      return;
    }
    cabin.style.visibility = rail.style.visibility = 'visible';
    layers.forEach((el) => { el.style.opacity = '0.006'; });
    techs.forEach((t) => t.el.style.setProperty('--facts', '0.5'));
    hero.style.opacity = '0.996';
  }

  // Draw only while the stage is on screen.
  new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    last = 0;
    if (entry.isIntersecting) frame = requestAnimationFrame(tick);
  }).observe(journey);
  root.classList.add('ready');
  setTimeout(() => { // after the intro light
    scene.loadCabin();
    warmSections('main > section:not(.journey)');
  }, 1800);
}
