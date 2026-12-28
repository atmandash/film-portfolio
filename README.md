# Atman Dash and Suyash Srivastava: a portfolio in five scenes

A web portfolio that plays like a film as you scroll. Everything on screen is real 3D drawn live in the browser, not video.

## Run it

```bash
npm install
npm run dev
```

Then open http://127.0.0.1:5174/. `npm run build` writes the finished site to `dist/`, which can be hosted anywhere, including in a subfolder.

## What is where

| Change this | In this file |
| --- | --- |
| Names, descriptions, links, emails | `index.html` |
| Subtitles, scene order and length | `REEL` at the top of `src/main.js` |
| Camera moves, lighting and colour of every scene | `src/story.js` |
| The skills cut into the wall | `FLOORS` in `src/sets/shaft.js`, then bake the light again (below) and update the text list in `index.html` |
| Fonts, bars and phone layout | `src/style.css` |
| Sound | `src/sound.js` |

## How it is made

- `src/film/` is the camera: haze, reflections, lens blur, bloom, film grade, grain.
- `src/sets/` and `src/scenes/` build the five places: hall, stack, rotunda, lost property, sea.
- `tools/bake.mjs` traces the light in the first three sets on a Mac's GPU and saves it to `public/set/`:

```bash
swiftc -O tools/bake.swift -o tools/.work/bake
node tools/bake.mjs shaft 112 128 4
node tools/manifest.mjs
```

- `tools/matte.mjs` and `tools/relief.mjs` prepare the two portraits. The photographs themselves are not altered, only cut out and lit.

## Good to know

- While loading, each scene is timed on the visitor's own machine and gets the sharpest picture that still runs smoothly.
- With "reduce motion" switched on, or without WebGL, visitors get a still version with all the same text and links.
