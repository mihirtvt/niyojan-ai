// "One day with Manas": a tap on a moment opens its place in live 3D, in the whole window, with the story beside it. The camera flies in,
// Previous and Next fly on to the place next door, dragging looks around, and the wheel or a pinch zooms. A still of the same view shows until the 3D is ready,
// and stays if the browser cannot draw 3D.
const dialog = document.getElementById('place'), still = dialog.querySelector('.shot'), hint = dialog.querySelector('.look-hint'), count = dialog.querySelector('.count');
const moments = [...dialog.querySelectorAll('.moment')], names = moments.map((m) => m.dataset.place), shotOf = (name) => `assets/shots/${name}.webp`;
const RUN_UP = 0.6;                         // share of the way from the stop before that is flown when a place opens
const MS_PER_STEP = 230, MIN_MS = 1700, MAX_MS = 3300; // how long a flight takes for its length on the route
const WHEEL = 0.0025, PINCH = 0.0144, NOTCH = 0.25, LINE_PX = 16; // zoom, in doublings: for a pixel of the wheel, of a trackpad pinch, and at most at once (also for a key)
const DRAG = 1.5, TAP_TURN = 0.6, KEY_TURN = 0.15, TAP_PX = 6; // looking around, in radians for a whole width, a tap at the edge, and an arrow key
let canvas = dialog.querySelector('.motion'), live = null, loading = null, stops = null, index = 0, trip = { from: 0, to: 0, start: 0, ms: 1 };

const ease = (u) => (u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2), done = () => performance.now() >= trip.start + trip.ms;
const goal = () => trip.from + (trip.to - trip.from) * ease(Math.max(0, Math.min(1, (performance.now() - trip.start) / trip.ms)));
function fly(from, to) {
  trip = { from, to, start: performance.now(), ms: Math.min(MAX_MS, Math.max(MIN_MS, Math.abs(to - from) * MS_PER_STEP)) };
  const tick = () => { live?.wake(); if (!done()) requestAnimationFrame(tick); }; tick();
}
/** Into a place from a little way off: through the kitchen's glass, through the window of room 316, out of the dusk into the night */
function arrive() {
  const { at, before } = stops[index], from = at - (at - before) * RUN_UP;
  live.jump(from); fly(from, at);
}

function giveUp() { live = null; canvas.remove(); hint.hidden = true; } // the still and the story stay
async function load() {
  try {
    const { createLive, takeRoute } = await import('./live.js?v=city8');
    const route = takeRoute('day'); stops = names.map((name) => { const first = route.findIndex((s) => s.name === name), last = route.findLastIndex((s) => s.name === name); return { at: (route[first].at + route[last].at) / 2, before: route[first - 1].at }; });
    trip = { ...trip, from: stops[index].at, to: stops[index].at };
    live = await createLive(canvas, { goal, onMove: () => {}, onLost: giveUp, bar: null, cards: [dialog.querySelector('.col')] });
    hint.textContent = matchMedia('(pointer: coarse)').matches ? 'Drag to look, pinch to zoom' : 'Drag to look around, scroll to zoom'; if (dialog.open) begin();
  } catch (err) { console.warn('Live 3D unavailable, showing the still.', err); giveUp(); }
}
/** The still covers the first two pictures: the canvas is blank for a moment when its window opens and it gets its size back */
function begin() { arrive(); requestAnimationFrame(() => requestAnimationFrame(() => { if (dialog.open) canvas.classList.add('is-on'); })); }

function show(i) {
  index = i; const name = names[i];
  moments.forEach((m, j) => { m.hidden = j !== i; }); dialog.setAttribute('aria-labelledby', `place-${name}`);
  still.src = shotOf(name); count.textContent = `${i + 1} of ${names.length}`; canvas.setAttribute('aria-label', `3D view: ${moments[i].querySelector('h2').textContent}. Use the arrow keys to look around, plus and minus to zoom.`);
}
function open(i) {
  show(i); hint.hidden = !canvas.isConnected; dialog.showModal();
  if (live) begin(); else loading ??= load();
}
function go(step) {
  const next = (index + step + names.length) % names.length, isNextDoor = next === index + step; show(next);
  if (live) { const to = stops[next].at; live.look(0, 0, 0); fly(isNextDoor ? live.at : to, to); } // from the last to the first: live.js dissolves
}

document.querySelectorAll('.day [data-place]').forEach((button) => button.addEventListener('click', () => open(names.indexOf(button.dataset.place))));
document.querySelector('.day').addEventListener('pointerenter', () => import('./live.js?v=city8').catch(() => {}), { once: true }); // the code is there by the time of the tap
dialog.querySelectorAll('[data-step]').forEach((button) => button.addEventListener('click', () => go(Number(button.dataset.step))));
dialog.querySelector('.close').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => { canvas.classList.remove('is-on'); held = null; fingers.clear(); });

// Looking around: drag, tap towards one side, or the arrow keys. Zoom: the wheel, two fingers, or + and -
let held = null; const fingers = new Map();
const turn = (x, y) => { const [yaw, pitch, zoom] = live.gaze, near = 2 ** -zoom; live.look(yaw + x * near, pitch + y * near, zoom); }; // closer in, the same drag turns less
const zoomBy = (z) => { const [yaw, pitch, zoom] = live.gaze; live.look(yaw, pitch, zoom + z); hint.hidden = true; };
const spread = () => { const [a, b] = [...fingers.values()]; return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)); };
const story = dialog.querySelector('.col > :first-child');
dialog.addEventListener('wheel', (e) => {
  if (!live || (story.scrollHeight > story.clientHeight && story.contains(e.target))) return; // a long story scrolls
  e.preventDefault(); const z = -e.deltaY * (e.deltaMode ? LINE_PX : 1) * (e.ctrlKey ? PINCH : WHEEL); zoomBy(Math.max(-NOTCH, Math.min(NOTCH, z)));
}, { passive: false });
canvas.addEventListener('pointerdown', (e) => { if (!live || e.button !== 0) return; canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); held = fingers.size === 1 ? { x: e.clientX, y: e.clientY, far: 0 } : null; });
canvas.addEventListener('pointermove', (e) => {
  if (!live || !fingers.has(e.pointerId)) return;
  if (fingers.size === 2) { const was = spread(); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); zoomBy(Math.log2(spread() / was)); return; }
  if (!held) return;
  const x = e.clientX - held.x, y = e.clientY - held.y; held = { x: e.clientX, y: e.clientY, far: held.far + Math.hypot(x, y) };
  turn(x / innerWidth * DRAG, y / innerWidth * DRAG); if (held.far > TAP_PX) hint.hidden = true;
});
canvas.addEventListener('pointerup', (e) => { if (held && live && held.far <= TAP_PX) turn((0.5 - e.clientX / innerWidth) * TAP_TURN, 0); held = null; });
canvas.addEventListener('lostpointercapture', (e) => { fingers.delete(e.pointerId); held = null; }); // also when the browser takes the drag over
canvas.addEventListener('keydown', (e) => {
  const z = { '+': NOTCH, '=': NOTCH, '-': -NOTCH }[e.key]; if (z && live && !e.ctrlKey && !e.metaKey) { e.preventDefault(); zoomBy(z); return; }
  const way = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!way || !live) return;
  e.preventDefault(); turn(way[0] * KEY_TURN, way[1] * KEY_TURN);
});
