# The ride (home page)

`index.html` is the home page. It needs no build step: GitHub Pages serves these files as they are.
To try it locally, run `python3 -m http.server` in the repository root and open http://localhost:8000.

| To change | Edit |
|---|---|
| Project words, colours, links, order | the `<article class="project">` blocks in `index.html` |
| Milestones in Mi Journey | the `<li data-short=...>` items in `index.html`. Positions on the road are `STOP_Z` in `js/world.js`, one number per milestone |
| Project images | `SETS` in `tools/build-ride-images.py`, run it, then set `data-images` on the project |
| Panels, type, buttons | `ride.css` |
| Landing mountains, trees, birds | `js/landing.js` |
| Landing signature | the `sign` drawing in `index.html`; colour and place under `.sign` in `ride.css` |
| Landscape, road, billboards | `js/world.js` |
| Camera, scrolling, time of day | `js/main.js` |

A milestone with no `<p class="where">` shows only its stone, without a detail card.
A link such as `index.html#mipeaks` opens that project straight away.

`rider.glb` is a lighter copy of `rider-kit/public/rider.glb` (fewer triangles, smaller texture, same clips and node names).
Without WebGL the page shows the same content as a normal page. Fonts: Helvetica where installed, otherwise TeX Gyre Heros (see `fonts/LICENSE.txt`). The thin landing lines use Helvetica Neue Light, otherwise Inter Tight Light.
