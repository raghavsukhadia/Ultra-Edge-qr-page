// The browser compiles a GPU program the first time it draws each new kind of thing (a rounded
// photo, a clipped gradient, a blend). Left alone, that lands mid-scroll as a visible stall.
// So each lower section is drawn once, at half size and out of sight, while the visitor is not scrolling.
const REST = 350; // ms without scrolling before the next section is drawn
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });

export async function warmSections(selector) {
  let moved = 0;
  const onScroll = () => { moved = performance.now(); };
  addEventListener('scroll', onScroll, { passive: true });

  const box = document.createElement('div');
  box.className = 'warm';
  box.inert = true;
  box.setAttribute('aria-hidden', 'true');
  document.body.append(box);

  for (const section of document.querySelectorAll(selector)) {
    const copy = section.cloneNode(true);
    copy.removeAttribute('id');
    copy.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
    const photos = [...copy.querySelectorAll('img')];
    photos.forEach((img) => { img.loading = 'eager'; img.decoding = 'async'; });
    await Promise.all(photos.map((img) => img.decode().catch(() => {})));
    while (performance.now() - moved < REST) await wait(120);
    // Scrolled there already: it has been drawn for real.
    if (section.getBoundingClientRect().top > innerHeight) box.replaceChildren(copy);
    await wait(450);
  }
  box.remove();
  removeEventListener('scroll', onScroll);
}
