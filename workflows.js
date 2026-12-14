// Workflow tabs: switch the visible workflow (WAI-ARIA tabs pattern, automatic activation).
const tabs = [...document.querySelectorAll('.tabs [role="tab"]')];

function select(tab, focus) {
  tabs.forEach((t) => {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
  });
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

