// Workflow diagrams: tabs switch the visible workflow (WAI-ARIA tabs pattern, automatic activation),
// and each diagram's arrows are drawn from where its step boxes actually sit, so they follow any layout.
const tabs = [...document.querySelectorAll('.tabs [role="tab"]')];
const panels = [...document.querySelectorAll('.flow-panel')];
const CORNER = 14; // round elbows to match the pill steps

// Orthogonal connector with rounded elbows. 'h' leaves a box sideways, 'v' leaves it downwards.
function elbow(x1, y1, x2, y2, dir) {
  if (dir === 'h') {
    if (Math.abs(y2 - y1) < 1) return `M${x1} ${y1}H${x2}`;
    const m = (x1 + x2) / 2, s = Math.sign(y2 - y1), r = Math.min(CORNER, Math.abs(y2 - y1) / 2, (x2 - x1) / 2);
    return `M${x1} ${y1}H${m - r}Q${m} ${y1} ${m} ${y1 + s * r}V${y2 - s * r}Q${m} ${y2} ${m + r} ${y2}H${x2}`;
  }
  if (Math.abs(x2 - x1) < 1) return `M${x1} ${y1}V${y2}`;
  const m = (y1 + y2) / 2, s = Math.sign(x2 - x1), r = Math.min(CORNER, Math.abs(x2 - x1) / 2, (y2 - y1) / 2);
  return `M${x1} ${y1}V${m - r}Q${x1} ${m} ${x1 + s * r} ${m}H${x2 - s * r}Q${x2} ${m} ${x2} ${m + r}V${y2}`;
}

// Next step to the right → sideways hop; otherwise (stacked phone layout) → downward hop.
function hop(a, b) {
  if (b.left >= a.right - 1) return elbow(a.right, a.top + a.height / 2, b.left - 3, b.top + b.height / 2, 'h');
  return elbow(a.left + a.width / 2, a.bottom, b.left + b.width / 2, b.top - 3, 'v');
}

function wire(panel) {
  const box = panel.querySelector('.lanes');
  if (panel.hidden || !box.offsetWidth) return;
  const o = box.getBoundingClientRect();
  const rel = (el) => {
    const b = el.getBoundingClientRect();
    return { left: b.left - o.left, right: b.right - o.left, top: b.top - o.top, bottom: b.bottom - o.top, width: b.width, height: b.height };
  };
  const steps = [...box.querySelectorAll('.nodes > li')];
  const nodes = steps.map((li) => rel(li.querySelector('.node')));
  const arrow = `arrow-${panel.id}`;
  let out = `<defs><marker id="${arrow}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0.5 7.5 4 0 7.5z"/></marker></defs>`;
  nodes.slice(1).forEach((b, i) => {
    const d = hop(nodes[i], b);
    out += `<path class="hop" pathLength="1" style="--i:${i}" marker-end="url(#${arrow})" d="${d}"/>`;
    out += `<path class="pulse" style="--i:${i}" d="${d}"/>`; // the travelling glow, staggered step by step
  });
  steps.forEach((li, i) => { // dashed tap from a Manas step down to the system it touches (desktop lanes only)
    const sys = li.querySelector('.sys');
    if (!sys) return;
    const a = nodes[i], s = rel(sys);
    if (s.top - a.bottom < 8) return;
    const x = a.left + a.width / 2;
    out += `<path class="tap" style="--i:${i}" d="M${x} ${a.bottom}V${s.top}"/>`;
  });
  const svg = box.querySelector('.wires');
  svg.setAttribute('viewBox', `0 0 ${o.width} ${o.height}`);
  svg.innerHTML = out; // only numbers computed above, no page or user text
  svg.querySelectorAll('.pulse').forEach((p) => p.style.setProperty('--len', p.getTotalLength().toFixed(1)));
}

function select(tab, focus) {
  tabs.forEach((t) => {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
  });
  wire(document.getElementById(tab.getAttribute('aria-controls')));
  if (focus) tab.focus();
}

tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => select(tab));
  tab.addEventListener('keydown', (e) => {
    const keys = { ArrowRight: tabs[(i + 1) % tabs.length], ArrowLeft: tabs[(i - 1 + tabs.length) % tabs.length], Home: tabs[0], End: tabs.at(-1) };
    if (!keys[e.key]) return;
    e.preventDefault();
    select(keys[e.key], true);
  });
});

const resized = new ResizeObserver((entries) => entries.forEach((e) => wire(e.target.closest('.flow-panel'))));
panels.forEach((p) => resized.observe(p.querySelector('.lanes')));
document.fonts.ready.then(() => panels.forEach(wire));
