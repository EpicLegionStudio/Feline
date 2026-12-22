# Feline 🐾

A tiny low-poly planet of cats, floating in space with the sun and the moon. Every breed stands on the spot
it comes from: spin the planet, click a cat and the camera flies down to it, with a card about its
personality, lifespan, size and origin. Everything is drawn retro-3D (PS1-style: low resolution, dithered
colours, wobbly vertices).

Plain HTML, CSS and JavaScript with [Three.js](https://threejs.org) loaded from a CDN. No build step and no installs.

## Run it locally

Browsers block loading `data/cats.json` from a `file://` page, so serve the folder:

```bash
# any one of these, from the project folder
python -m http.server 8000
npx serve .
```

Then open http://localhost:8000. The VS Code "Live Server" extension works too.

## Put it on GitHub Pages

```bash
git init -b main
git add .
git commit -m "Feline skeleton"
git remote add origin https://github.com/<your-username>/feline.git
git push -u origin main
```

Then on GitHub: **Settings → Pages → Build and deployment → Deploy from a branch → `main` / root**.
The site goes live at `https://<your-username>.github.io/feline/`.

## Project layout

```
index.html        page shell + import map for Three.js
css/style.css     cozy pixel UI (panels, list, info card)
data/cats.json    the cat database: add cats here
js/app.js         loads the data, library list, search, info card, #/ (planet) and #/cat/<id> links
js/world.js       renderer, low-res + dither post effect, spin / zoom / fly-to-cat camera, name tags, picking
js/planet.js      the tiny planet: raised land, sea, trees, clouds
js/geo.js         simplified continent outlines, mountains and climate zones
js/space.js       stars, sun and moon
js/cat.js         builds a cute low-poly cat from a "look": faceted head, drawn face, small body + idle animation
js/ps1.js         shared retro helpers (vertex snapping, pixel textures, seeded random)
```

## Adding a cat

Add an object to `data/cats.json`:

```jsonc
{
  "id": "abyssinian",               // used in the URL: #/cat/abyssinian
  "name": "Abyssinian",
  "place": [9, 39],                  // where it stands on the planet: [latitude, longitude]
  "origin": "…", "lifespan": "…", "weight": "…",
  "temperament": ["Active", "Curious"],
  "about": "A short paragraph.",
  "funFact": "Optional.",
  "look": {
    "fur": "#c98a4a", "mark": "#6b4022",   // coat + marking colour
    "pattern": "tabby",              // solid | tabby | stripes | spots | points
    "markAlpha": 1,                   // fainter markings (sand cat: 0.55)
    "rosettes": "filled",            // spots only: "filled" (Bengal two-tone) | "open" (snow leopard)
    "faceStripes": false,             // spots only: forehead + eyeliner lines
    "eyes": "#9cc24a", "eyeShape": "oval", // oval | round (Persian, British) | almond (Siamese, Sphynx)
    "muzzle": "#f1e2c6",             // light muzzle + belly
    "whiteCheeks": false, "browSpots": null, // tiger: white cheeks, white spots over the eyes
    "blaze": null, "mittens": null,  // Ragdoll: white V on the mask, white paws
    "tearMarks": false, "cheekStreak": null, "wrinkles": false, "whiskers": true, "smile": false,
    "accent": "#e9a3a3", "nose": "#e58a96", // inner ear, nose
    "earShape": "pointed",           // pointed | round
    "earScale": 1, "earSet": [0.31, 0.26, 0.45], // ear size; [x, y, outward tilt] on the head
    "earBack": null, "earSpot": null, // ear back colour, white spot on the back (tiger)
    "tufts": false, "tuftLen": 0.14,  // ear tufts (lynx, Maine Coon)
    "round": false, "flatFace": false, "wedge": 0, // head shape; wedge 0..1 narrows the jaw
    "slim": false, "stocky": false, "longHair": false, "ruff": null, "cheekFluff": false, // true | "big"
    "mane": null,                      // lion mane colour
    "shortTail": false, "longTail": false, "tailThick": 1, "tailTip": null,
    "ringTail": false, "legRings": false, "tailTuft": false,
    "size": 1
  }
}
```

The model is generated from `look`, so a new cat needs no 3D files. Only `fur` is required; leave out anything that does not apply. To use hand-made models later, load
`.glb` files with Three.js's `GLTFLoader` in `js/world.js` where the cats are placed.

## Tweaking the retro look

- Chunkier pixels: in `js/world.js` `resize()`, lower the `720` (fewer render pixels across).
- Fewer colours: lower `levels` in `POST_FRAG`.
- More vertex wobble: in `resize()`, use smaller values in `snap.value.set(...)`.

## Ideas for next steps

- More cats, plus a photo or sources link per entry
- Compare two cats side by side
- Meow and purr sounds when you pet a cat
