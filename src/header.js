// The logo leaves on the way down the page and comes back on the way up.
const STEP = 8; // px in one direction before it reacts, so a resting finger does not flicker it

export function initHeader(header) {
  let turn = scrollY;
  addEventListener('scroll', () => {
    // Phones bounce past both ends of the page; that is not a change of direction.
    const y = Math.min(Math.max(scrollY, 0), document.documentElement.scrollHeight - innerHeight);
    const hidden = header.classList.contains('away');
    if (y < STEP) { header.classList.remove('away'); turn = y; return; }
    if (hidden ? y > turn : y < turn) turn = y; // still going the same way
    else if (Math.abs(y - turn) > STEP) { header.classList.toggle('away', !hidden); turn = y; }
  }, { passive: true });
}
