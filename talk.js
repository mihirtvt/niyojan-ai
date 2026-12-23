// The "Talk to us" form, on every page. Buttons with data-talk open it; data-talk="robotics" opens it for labs and investors.

/** Native checks; every field that needs attention is marked and the first one gets the cursor. Also used by partner.js. */
function formIsReady(form, status) {
  const fields = [...form.elements].filter((el) => el.willValidate && el.closest('.f')), bad = fields.filter((el) => !el.checkValidity());
  fields.forEach((el) => { const isBad = bad.includes(el); el.setAttribute('aria-invalid', String(isBad)); el.closest('.f').classList.toggle('bad', isBad); });
  status.textContent = bad.length ? `Please check ${bad.length === 1 ? 'the marked field' : `the ${bad.length} marked fields`}.` : '';
  bad[0]?.focus();
  return !bad.length;
}

const talk = document.getElementById('talk'), talkForm = talk.querySelector('form'), sent = talk.querySelector('.sent');
const INTRO = {
  hotel: ['Tell us about your hotel.', 'Fill in this short form to reach us.', 'Hotel owner or manager'],
  robotics: ['Build the future with us.', 'For robotics labs and investors.', ''],
};
document.querySelectorAll('[data-talk]').forEach((button) => button.addEventListener('click', () => {
  const [title, text, as] = INTRO[button.dataset.talk || 'hotel'];
  talk.querySelector('h2').textContent = title; talk.querySelector('.lede').textContent = text; talkForm.elements.as.value = as;
  talk.showModal();
}));
talk.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', () => talk.close()));
talk.addEventListener('close', () => { if (!sent.hidden) { sent.hidden = true; talkForm.hidden = false; talk.setAttribute('aria-labelledby', 'talk-h'); } });
talkForm.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!formIsReady(talkForm, talkForm.querySelector('.su-status')) || talkForm.elements.website.value) return; // website is hidden: only a bot fills it in
  // ponytail: preview only. Not sent anywhere: POST FormData to a real contact address before real visitors use this.
  talkForm.reset(); talkForm.hidden = true; sent.hidden = false; talk.setAttribute('aria-labelledby', 'sent-h'); sent.querySelector('button').focus();
});
