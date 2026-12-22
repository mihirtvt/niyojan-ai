// Department pages: a room draws itself when it comes into view, and the list of floors follows the reader.
const DRAWN_MS = 1700; // the last line is down: plain lines from here on
const enter = new IntersectionObserver((entries) => entries.forEach(({ isIntersecting, target }) => {
  if (!isIntersecting) return;
  enter.unobserve(target); target.classList.add('is-in'); setTimeout(() => target.classList.add('drawn'), DRAWN_MS);
}), { rootMargin: '0px 0px -30% 0px' });
document.querySelectorAll('.floor, .roof').forEach((e) => enter.observe(e));

const stops = new Map([...document.querySelectorAll('.lift a')].map((a) => [a.hash.slice(1), a]));
const here = new IntersectionObserver((entries) => entries.forEach(({ isIntersecting, target }) => {
  const stop = stops.get(target.id); if (isIntersecting) stop.setAttribute('aria-current', 'true'); else stop.removeAttribute('aria-current');
}), { rootMargin: '-50% 0px -50% 0px' });
stops.forEach((_, id) => here.observe(document.getElementById(id)));
