// The journey is measured in beats. One beat is BEAT_VH of the stage height in scroll.
export const BEAT_VH = 0.62;
export const BEAT = {
  rise: 0.35, // camera climbs from the front of the tubes to the lid
  lid: 1.5, // lid unscrews, lifts and swings away
  roll: 2.15, // film roll slides up out of the tube
  turn: 2.45, // camera tips over to look straight down
  dive: 3.75, // camera drops into the core of the roll
  stations: 4.95, // first of four technologies
  station: 2.2, // length of each one
  results: 13.75, // stations + 4 * station
  result: 0.62, // length of each figure
  exit: 16.2, // cabin opens at the end of the tunnel
  wipe: 17.25, // film slides over the windshield
  end: 18.95,
};

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const range = (v, a, b) => clamp((v - a) / (b - a));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => t * t * (3 - 2 * t);
export const easeOut = (t) => 1 - Math.pow(1 - t, 3);
export const easeIn = (t) => t * t;

// How far the film has slid across the windshield.
export const wipeAt = (b) => smooth(range(b, BEAT.wipe + 0.25, BEAT.wipe + 1.2));
