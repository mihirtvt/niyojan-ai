# Photo-real stills

The page shows one still per scroll step (`assets/shots/*.webp`). They are rendered from the 3D scene:

1. `python render/fetch.py`: downloads the CC0 Poly Haven textures, sky and tree into `render/assets/`.
2. Serve the site on port 5178, then `node render/export.mjs render/out`: `?export` loads the live scene and saves each step as GLB + camera/sun/lit-room JSON.
3. `bash render/all.sh`: Blender 5 + Cycles renders every step to `render/final/*.png` (about 4 min a shot on 4 CPU cores).
4. Convert to WebP: `ffmpeg -i render/final/<step>.png -c:v libwebp -quality 80 assets/shots/<step>.webp`.
