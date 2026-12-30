// Shade card data (sunkool.in/ultra-edge/qr and the Ultra Edge flipbook). All values in %.
const PET = '150+ nano multilayers of advanced PET';
export const FILMS = [
  { group: 'Ultra', name: 'Ultra Max', color: '#e3e3e2', vlt: 75, ir: 96, uv: 99, tser: 60, tech: '11 layers of gold + silver' },
  { group: 'Ultra', name: 'Ultra 70', color: '#cbcebd', vlt: 70, ir: 95, uv: 99, tser: 54, tech: '7 layers of silver' },
  { group: 'Ultra', name: 'Ultra 50', color: '#6f8386', vlt: 50, ir: 99, uv: 99, tser: 75, tech: '7 layers of silver' },
  { group: 'Edge', name: 'Edge Max', color: '#aec1c1', vlt: 70, ir: 97, uv: 99, tser: 61, tech: '3 layers of silver, sputtered with titanium nitride' },
  { group: 'Edge', name: 'Edge 70', color: '#afc8ca', vlt: 70, ir: 99, uv: 99, tser: 60, tech: 'Sputtered with titanium nitride, dye-free' },
  { group: 'Edge', name: 'Edge 50', color: '#8f938f', vlt: 50, ir: 99, uv: 99, tser: 74, tech: 'Sputtered with titanium nitride, dye-free' },
  { group: 'Prism', name: 'Prism 90', color: '#e9eeee', vlt: 88, ir: 97, uv: 99, tser: 55, tech: PET },
  { group: 'Prism', name: 'Prism 70', color: '#cdd9d9', vlt: 70, ir: 98, uv: 99, tser: 60, tech: PET },
  { group: 'Prism', name: 'Prism 40', color: '#666a5e', vlt: 40, ir: 99, uv: 99, tser: 78, tech: PET },
  { group: 'Roof', name: 'Sunroof', view: 'sunroof', color: '#bfe7f3', vlt: 70, ir: 95, uv: 99, tser: 60, tech: 'For panoramic glass roofs and sunroofs' },
  { group: 'Roof', name: 'Moonroof', view: 'moonroof', color: '#777a79', vlt: 50, ir: 99, uv: 99, tser: 74, tech: 'For glass moonroofs' },
];

const METERS = [
  ['vlt', 'Light in (VLT)', 'Visible light that passes through'],
  ['ir', 'Infrared rejection', 'Heat you would otherwise feel'],
  ['uv', 'UV rejection', 'Rays that harm skin and interiors'],
  ['tser', 'Total solar energy rejected (TSER)', 'All of the sun’s energy combined'],
];

// Card colour darkened by the film's light transmission. A windshield seen from outside is crossed twice.
function tintColor(film) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(film.color.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const k = Math.pow(film.vlt / 100, (film.view ? 1 : 2) / 2.2) / max;
  return `rgb(${[r, g, b].map((c) => Math.round(c * k * 255)).join(' ')})`;
}

export function initFilms(reduced) {
  const $ = (id) => document.getElementById(id);
  const chips = $('chips'), view = $('view'), tint = $('tint'), swatch = $('swatch');

  $('meters').innerHTML = METERS.map(([k, label, hint]) =>
    `<div data-k="${k}"><span>${label}<b></b></span><i><u></u></i><small>${hint}</small></div>`).join('');

  const buttons = [];
  function pick(film, animate) {
    buttons.forEach((b) => b.el.setAttribute('aria-pressed', b.film === film));
    view.dataset.view = film.view || 'windshield';
    view.setAttribute('aria-label', `${film.name} on a car ${view.dataset.view}`);
    tint.style.backgroundColor = tintColor(film);
    $('fName').textContent = film.name;
    $('fTech').textContent = film.tech;
    swatch.style.setProperty('--c', film.color);
    swatch.classList.toggle('deep', film.vlt <= 40);
    METERS.forEach(([k]) => {
      const row = swatch.querySelector(`[data-k="${k}"]`);
      row.querySelector('b').textContent = film[k] + '%';
      row.querySelector('u').style.transform = `scaleX(${film[k] / 100})`;
    });
    tint.getAnimations().forEach((a) => a.cancel());
    if (animate && !reduced) {
      tint.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: 'ease-out' });
    }
  }

  for (const group of [...new Set(FILMS.map((f) => f.group))]) {
    const row = document.createElement('div');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', group);
    row.innerHTML = `<span>${group}</span>`;
    FILMS.filter((f) => f.group === group).forEach((film) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.style.setProperty('--c', film.color);
      el.textContent = film.name.replace(group + ' ', '');
      el.setAttribute('aria-label', film.name);
      el.addEventListener('click', () => pick(film, true));
      buttons.push({ el, film });
      row.append(el);
    });
    chips.append(row);
  }
  pick(FILMS[0], false);
}
