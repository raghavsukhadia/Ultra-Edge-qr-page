# Ultra Edge QR landing page

- `npm install`, then `npm run dev` to work on it, `npm run build` to make `dist/`.
- `dist/` is plain static files with relative paths. Copy its contents into any folder served with a trailing slash or a `<base>` tag.

| File | What it holds |
| --- | --- |
| `index.html` | All copy |
| `src/timeline.js` | When each step of the scroll animation starts, and how much scroll it takes |
| `src/scene.js` | 3D tubes, the dive, the film stacks, the cabin reveal |
| `src/main.js` | Links scrolling to the scene and the copy |
| `src/films.js` | Shade card data and the film picker |
| `src/header.js` | Hides the logo on the way down, shows it on the way up |
| `src/movie.js` | Silent autoplay for the video, sound on tap |
| `src/warm.js` | Draws the lower sections ahead of time so scrolling stays smooth |
| `tools/make_assets.py` | First version of `public/img`. Do not run it again: it would overwrite the newer cabin photos and the retouched tubes |

With reduced motion turned on, or without WebGL, the same content shows as a normal page.
