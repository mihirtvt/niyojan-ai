# Photo-real stills

The page is one camera flight through the hotel, driven by scroll. `motion.js` plays the pictures in `assets/film`, cut from a 45-second film of the 3D scene:

1. `python render/fetch.py`: downloads the CC0 Poly Haven textures, sky and tree into `render/assets/`.
2. Serve the site on port 5178, then `node render/export.mjs render/out`: `?export` loads the live scene and saves each step as GLB + camera/sun/lit-room JSON.
3. `bash render/all.sh`: Blender 5 + Cycles renders every step to `render/final/*.png` (about 4 min a shot on 4 CPU cores).
4. The Room 316 picture: `ffmpeg -i render/final/t1115.png -c:v libwebp -quality 88 assets/shots/t1115.webp`. The lobby and kitchen are real rooms on the hotel's ground floor, so the flight renders them itself.
5. `blender -b --factory-startup -P render/flight.py -- render/out render/assets render/reel 1920 4`: renders the 200 frames of the flight (about 4.5 hours on 4 CPU cores; it skips frames already there, so it can be stopped and restarted). `DENSE=5` spaces the frames evenly and closer (612 of them); `DEPTH=<folder>` reuses the depth maps and cameras of an earlier run.
6. `python render/pack.py render/reel`: writes the WebP frames, their depth maps and `reel.js`. The film was recorded from these with the page as it was at commit 98cf47b, whose `motion.js` rebuilds every view between the frames.
7. `python render/frames.py <film.mp4> assets/film`: cuts the film into the 1,350 pictures the page shows. The picture that belongs to each section is listed in `shots.js` (`FILM`).
