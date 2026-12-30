// The team video plays by itself, silently, while it is on screen: browsers refuse autoplay with
// sound. A tap starts it from the beginning with sound and the usual player controls.
// The controls wait for that tap because the browser is slow to draw them the first time,
// which would stall the scroll.
export function initMovie(cover, reduced) {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.loop = true;
  video.preload = 'none';
  video.src = cover.dataset.video;
  video.addEventListener('playing', () => cover.classList.add('playing'), { once: true });

  // Starting a video costs a few frames, so it waits for a short rest in the scrolling.
  let timer = 0;
  const start = () => {
    if (!video.isConnected) cover.append(video);
    video.play().catch(() => {}); // refused (e.g. battery saver): the cover stays a play button
  };
  const startSoon = () => {
    clearTimeout(timer);
    if (video.paused) timer = setTimeout(start, 150);
  };
  const stopWaiting = () => {
    clearTimeout(timer);
    removeEventListener('scroll', startSoon);
  };
  const watcher = new IntersectionObserver(([entry]) => {
    stopWaiting();
    if (!entry.isIntersecting) { video.pause(); return; }
    addEventListener('scroll', startSoon, { passive: true });
    startSoon();
  }, { threshold: 0.35 });
  if (!reduced) watcher.observe(cover);

  cover.addEventListener('click', () => {
    watcher.disconnect();
    stopWaiting();
    video.poster = cover.querySelector('img').currentSrc;
    video.setAttribute('aria-label', 'SUNKOOL Ultra Edge video');
    video.controls = true;
    video.loop = false;
    video.muted = false;
    if (video.currentTime) video.currentTime = 0;
    cover.replaceWith(video);
    video.focus({ preventScroll: true });
    video.play().catch(() => {}); // the controls are there if the browser refuses
  });
}
