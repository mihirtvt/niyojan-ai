// Liquid glass. styles.css gives the bar and the cards a clear, softly blurred pane with a bright rim; this adds the lens:
// near its edge the glass is curved, so what is behind it bends inwards. Each pane gets a map of that bend, made for its own size
// (red: how far left or right, green: how far up or down). Only Chromium can bend a backdrop; other browsers keep the plain pane.
(() => {
  const PANES = '.nav, .col, .example, .also, .pipe, .footer, .sheet:not(.talk)';
  const EDGE = 30, BEND = 130;   // px: how wide the curved edge is, and how far it can move the picture
  const DETAIL = 0.5;           // the map is smooth, so half size is plenty
  if (!navigator.userAgentData || !window.ResizeObserver) return;

  const svg = document.body.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg'));
  svg.setAttribute('aria-hidden', 'true'); svg.style.cssText = 'position:absolute;width:0;height:0';
  const canvas = document.createElement('canvas'), pen = canvas.getContext('2d');

  /** A picture of the bend for a rounded pane of w × h px. */
  function bendMap(w, h, radius) {
    const W = canvas.width = Math.ceil(w * DETAIL), H = canvas.height = Math.ceil(h * DETAIL), picture = pen.createImageData(W, H), d = picture.data;
    const r = Math.min(radius, w / 2, h / 2), edge = Math.min(EDGE, h / 2);
    for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k += 4) {
      const x = (i + 0.5) / DETAIL - w / 2, y = (j + 0.5) / DETAIL - h / 2, qx = Math.abs(x) - w / 2 + r, qy = Math.abs(y) - h / 2 + r;
      const cx = Math.max(qx, 0), cy = Math.max(qy, 0), corner = Math.hypot(cx, cy), depth = r - corner - Math.min(Math.max(qx, qy), 0);
      const t = Math.min(Math.max(1 - depth / edge, 0), 1), bend = 1 - Math.sqrt(1 - t * t);   // the profile of a round edge
      const nx = corner ? cx / corner : +(qx > qy), ny = corner ? cy / corner : +(qy >= qx);
      d[k] = 127.5 - 127.5 * bend * nx * Math.sign(x); d[k + 1] = 127.5 - 127.5 * bend * ny * Math.sign(y); d[k + 2] = 128; d[k + 3] = 255;
    }
    pen.putImageData(picture, 0, 0);
    return canvas.toDataURL();
  }

  const lenses = new WeakMap();
  const watch = new ResizeObserver((entries) => entries.forEach(({ target }) => {
    const w = target.offsetWidth, h = target.offsetHeight; if (!w || !h) return;
    if (!lenses.has(target)) {
      const id = `lens-${svg.childElementCount}`;
      svg.insertAdjacentHTML('beforeend', `<filter id="${id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feImage x="0" y="0" preserveAspectRatio="none" result="map"/><feDisplacementMap in="SourceGraphic" in2="map" scale="${BEND}" xChannelSelector="R" yChannelSelector="G"/></filter>`);
      lenses.set(target, svg.lastElementChild.firstElementChild); target.style.setProperty('--lens', `url(#${id})`);
    }
    const map = lenses.get(target);
    map.setAttribute('width', w); map.setAttribute('height', h); map.setAttribute('href', bendMap(w, h, parseFloat(getComputedStyle(target).borderTopLeftRadius)));
  }));
  document.querySelectorAll(PANES).forEach((pane) => watch.observe(pane));
})();
