// Partner hotels: live earnings estimate + sign-up form checks.
const RATE = 8;            // dollars per approved hour
const WEEKS = 52;
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

const team = document.getElementById('team');
const teamOut = document.getElementById('team-out');

function update() {
  const people = Number(team.value);
  const hours = Number(document.querySelector('input[name="hours"]:checked').value);
  const year = people * hours * RATE * WEEKS;
  teamOut.value = people;
  team.style.setProperty('--fill', `${((people - team.min) / (team.max - team.min)) * 100}%`);
  document.querySelectorAll('[data-out="year"]').forEach((el) => { el.textContent = usd.format(year); });
  document.querySelector('[data-out="month"]').textContent = usd.format(Math.round(year / 12));
  document.querySelector('[data-out="example"]').textContent =
    `Example: ${people} team member${people === 1 ? '' : 's'} × ${hours} approved hours a week at $${RATE}/hour.`;
}
team.addEventListener('input', update);
document.querySelectorAll('input[name="hours"]').forEach((r) => r.addEventListener('change', update));
update();

// Sign-up: native constraint checks, error shown next to the first bad field.
const form = document.getElementById('su-form');
const status = document.getElementById('su-status');
form.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!formIsReady(form, status)) return; // talk.js
  if (form.company.value) return; // honeypot filled: a bot
  // ponytail: preview only. Not sent anywhere: POST FormData to the real sign-up endpoint before going live.
  status.textContent = `Thanks, ${form.firstName.value.trim()}. We’ll contact you with the next steps.`;
  form.reset();
});
