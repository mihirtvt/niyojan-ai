# Niyojan website

A static site, no build step. Serve the folder (`python -m http.server 5178`) and open it.

- `index.html`, `styles.css`, `workflows.js`, `partner-hotels.html`: the pages
- `shots.js`: turns the scroll into a place on the camera route
- `live.js`, `city/`: the hotel and city, built and drawn live in 3D by code
- `assets/city/`: surface textures and the calculated light. After changing any shape in `city/`, run `tools/bake.mjs` again
- `assets/shots/`: one still per step, shown until the 3D is ready and where a browser cannot draw it
