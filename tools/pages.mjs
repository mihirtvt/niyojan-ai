// Writes how-it-works.html, departments.html (the hotel cut open, floor by floor) and one page per department,
// and puts the same menu and footer on the two pages written by hand (index.html, partner-hotels.html).
// Run after changing a text or a drawing:  node tools/pages.mjs
import fs from 'fs';
import { room, roof } from './drawings.mjs';
const V = 'city8', out = new URL('../', import.meta.url);

/** Top floor first, as the building is walked from the roof down. log: what Manas is doing there; [text, state, needs attention first] */
const DEPARTMENTS = [
  { id: 'revenue', name: 'Room prices and bookings', menu: 'Room prices', floor: 'Ninth floor', short: 'Sets your room prices and keeps every booking site the same.', drawing: 'An office: one person at a laptop, another holding a tablet, with a price chart on the wall',
    title: 'The right price on every booking site.', lede: 'Manas updates your room prices, watches how many rooms are left, and makes sure every booking site shows the same thing.',
    log: [['Room prices', 'Updated'], ['Rooms left', 'Counted'], ['Booking sites', 'All the same']],
    steps: [['Manas', 'Looks at your bookings'], ['Manas', 'Counts the rooms left'], ['Manas', 'Sets the price, from your own rates'], ['Manas', 'Updates every booking site'], ['You', 'Ask, and see the proof']], result: 'One price everywhere',
    who: 'Manager', ask: 'Are our prices the same on every booking site?', reply: 'Yes. Every site shows the same price.' },
  { id: 'sales', name: 'Events and groups', menu: 'Events', floor: 'Eighth floor', short: 'Answers people who want to book an event, and calls them back.', drawing: 'A ballroom with a chandelier and laid tables, where an event planner shows two guests a checklist',
    title: 'Nobody who asks is left waiting.', lede: 'When someone asks about an event or a group booking, Manas answers, keeps the room for them and follows up. Your team spends its time with the guest.',
    log: [['New event request', 'Answered'], ['Meeting room', 'Kept for them'], ['Follow-up', 'Planned']],
    steps: [['Guest', 'Asks about an event'], ['Manas', 'Checks the room is free'], ['Manas', 'Keeps the room for them'], ['Manas', 'Follows up'], ['Your team', 'Agrees the details']], result: 'The event is booked',
    who: 'Guest in 714', ask: 'Can we have a meeting room for three this afternoon?', reply: 'I have kept the convention room for you. Anything else?' },
  { id: 'housekeeping', name: 'Housekeeping', menu: 'Housekeeping', floor: 'Fourth floor', short: 'Gives out the rooms, then checks every one.', drawing: 'Room 412: a housekeeper makes the bed, with a full cart waiting in the corridor',
    title: 'Every room cleaned, and every room checked.', lede: 'Each housekeeper starts the day with their rooms already given to them. When a room is done, Manas checks it against your standard and tells the front desk.',
    log: [['Room 410', 'Checked'], ['Room 411', 'Checked'], ['Room 412', 'Checked', 'Cleaning']],
    steps: [['Guest', 'Leaves the room'], ['Manas', 'Gives the room to a housekeeper'], ['Housekeeper', 'Says “412 is ready”'], ['Manas', 'Checks the room'], ['Manas', 'Tells the front desk']], result: 'The room can be sold again',
    who: 'Head housekeeper', ask: 'Did room 412 get cleaned?', reply: 'Yes. I checked it at 9:42 this morning, and the front desk knows.' },
  { id: 'maintenance', name: 'Repairs', menu: 'Repairs', floor: 'Third floor', short: 'Writes it down, sends someone, and checks it is fixed.', drawing: 'The bathroom of room 316: an engineer kneels at the open sink cabinet with a wrench and a toolbox',
    title: 'Say it once. It gets fixed.', lede: 'Anyone on your team just tells Manas what is broken. It writes it down, sends the right person, follows the repair until it is done, and tells everyone who needs to know.',
    log: [['Leaking faucet, room 316', 'Written down'], ['Marco', 'Sent'], ['Room 316', 'Checked', 'Fixing']],
    steps: [['Your team', 'Says what is broken'], ['Manas', 'Writes it down'], ['Manas', 'Sends the right person'], ['Engineer', 'Says it is fixed'], ['Manas', 'Checks the repair']], result: 'Fixed, and checked',
    who: 'Housekeeper', ask: 'The faucet is leaking in room 316.', reply: 'I have written it down and sent Marco. I will follow it until it is fixed.' },
  { id: 'front-desk', name: 'Front desk and guests', menu: 'Front desk', floor: 'Ground floor', short: 'Checks guests in and answers them at any hour.', drawing: 'The hotel lobby: two guests with a suitcase are welcomed at the front desk',
    title: 'Every guest gets an answer, day or night.', lede: 'Manas finds each guest a room that is ready, answers calls and messages at any hour, and offers extras a guest would gladly pay for, like leaving later.',
    log: [['Late checkout, room 714', 'Sold for $40'], ['Dinner at 8&nbsp;pm', 'Booked'], ['Your team', 'Told']],
    steps: [['Guest', 'Asks on WhatsApp'], ['Manas', 'Checks the room is free'], ['Manas', 'Gives the price'], ['Manas', 'Changes the booking'], ['Manas', 'Tells your team']], result: 'Late checkout sold',
    who: 'Guest in 714', ask: 'Can I check out at 2&nbsp;pm?', reply: 'Yes. 2&nbsp;pm is yours for $40. I have also booked your 8&nbsp;pm dinner.' },
  { id: 'procurement', name: 'Supplies', menu: 'Supplies', floor: 'Storeroom', short: 'Sees what is running low and orders more.', drawing: 'The storeroom: shelves with two empty places marked for reorder, and a delivery van at the loading door',
    title: 'You never run out.', lede: 'Manas watches your supplies. When something is running low it orders more from the supplier you approved, and follows the delivery to your door.',
    log: [['Towels', 'Ordered', 'Running low'], ['Coffee', 'Ordered', 'Running low'], ['Delivery', 'Thursday']],
    steps: [['Manas', 'Watches your supplies'], ['Manas', 'Sees what is low'], ['Manas', 'Orders more'], ['Manas', 'Follows the delivery'], ['Your team', 'Gets a summary each evening']], result: 'The shelf is full',
    who: 'Manager', ask: 'Are we short of anything this week?', reply: 'Towels and coffee were running low. I have ordered more. They arrive on Thursday.' },
];

/** One ordinary day, told with the stills of the 3D hotel. A tap on one opens its place in live 3D (place.js) */
const DAY = [
  { shot: 't0630', time: '6:30 am', title: 'Breakfast', text: 'Manas tells the kitchen how many guests to cook for, then checks breakfast is right before the first guest sits down.', who: 'Cook', ask: 'How many guests are there for breakfast?', said: '214 guests today. Make eggs for 180 and double the pastry.' },
  { shot: 't0800', time: '8:00 am', title: 'Cleaning', text: 'Every housekeeper already has a list of rooms. As each room is finished, Manas checks it.', who: 'Manager', ask: 'Is the fourth floor ready?', said: 'Fourth floor: 12 of 12 rooms checked.', more: 'housekeeping' },
  { shot: 't1115', time: '11:15 am', title: 'Something breaks', text: 'A housekeeper sees a leaking faucet and tells Manas. It sends an engineer and follows the repair until it is done.', who: 'Housekeeper', ask: 'Is the faucet in 316 fixed yet?', said: 'Room 316 is fixed. The front desk knows.', more: 'maintenance' },
  { shot: 't1400', time: '2:00 pm', title: 'A guest asks', text: 'One message is enough: a later checkout is sold, dinner is booked and a meeting room is kept.', who: 'Guest in 714', ask: 'Can I check out at 2&nbsp;pm?', said: '2&nbsp;pm is yours for $40. Anything else?', more: 'front-desk' },
  { shot: 't1700', time: '5:00 pm', title: 'Supplies', text: 'Manas sees what is running low and orders more, before anyone runs out.', who: 'Manager', ask: 'Do we have enough towels?', said: 'Towels and coffee are ordered. They arrive on Thursday.', more: 'procurement' },
  { shot: 't2330', time: '11:30 pm', title: 'End of the day', text: 'Manas adds up the day, points out anything that was missed, and tells the night team what they need to know.', who: 'Night manager', ask: 'Is everything done for today?', said: 'The day is closed. The night team knows everything.' },
];

const LISTED = ['front-desk', 'housekeeping', 'maintenance', 'sales', 'procurement', 'revenue'].map((id) => DEPARTMENTS.find((d) => d.id === id)); // the order in menus, as on the home page

const mark = '<svg viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="11" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="14" cy="14" r="4.5" fill="var(--signal)"/></svg>';
const brand = `<a class="brand" href="index.html" aria-label="Niyojan home">${mark}<span>Niyojan</span></a>`;
const tick = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7"/></svg>';
const cube = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/></svg>', chevron = (way) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${way < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}"/></svg>`;
const importmap = fs.readFileSync(new URL('index.html', out), 'utf8').match(/<script type="importmap">[\s\S]*?<\/script>/)[0]; // one place for the library versions
const talk = (label, cls = 'btn btn-cta', about = 'hotel') => `<button type="button" class="${cls}" data-talk="${about}">${label}</button>`;
const log = (d) => `<ul class="log">${d.log.map(([what, done, first]) => `<li><span>${what}</span><span class="state">${first ? `<i class="was" aria-hidden="true">${first}</i>` : ''}<b>${tick}${done}</b></span></li>`).join('')}</ul>`;

const nav = (here) => `<header class="nav">
  ${brand}
  <button type="button" class="btn btn-sm btn-ghost menu" popovertarget="menu">Menu</button>
  <nav aria-label="Main" class="nav-links" id="menu" popover onclick="this.hidePopover()">
    ${[['index.html#jobs', 'What it does'], ['how-it-works.html', 'How it works'], ['departments.html', 'Inside the hotel'], ['index.html#questions', 'Questions'], ['partner-hotels.html', 'Earn money']].map(([to, label]) => `<a href="${to}"${here === to ? ' aria-current="page"' : ''}>${label}</a>`).join('\n    ')}
  </nav>
  ${talk('Talk to us', 'btn btn-sm btn-cta')}
</header>`;
const footer = `<footer class="footer">
  <div class="footer-top">
    ${brand}
    <p>Niyojan makes Manas, a computer assistant that helps run hotels.</p>
  </div>
  <div class="footer-cols">
    <nav aria-label="What Manas does">
      <h2>What Manas does</h2>
      ${LISTED.map((d) => `<a href="${d.id}.html">${d.name}</a>`).join('\n      ')}
    </nav>
    <nav aria-label="More">
      <h2>More</h2>
      <a href="how-it-works.html">How it works</a>
      <a href="departments.html">Inside the hotel</a>
      <a href="partner-hotels.html">Earn money with your team</a>
      <button type="button" data-talk="robotics">Robotics labs and investors</button>
    </nav>
  </div>
</footer>`;
const popup = `<!-- ponytail: preview only, nothing is sent: connect the form in talk.js before real visitors use this -->
<dialog class="talk sheet" id="talk" aria-labelledby="talk-h" data-lenis-prevent>
  <form novalidate>
    <button type="button" class="close" data-close aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12m0-12L6 18"/></svg></button>
    <h2 id="talk-h">Tell us about your hotel.</h2>
    <p class="lede">Fill in this short form to reach us.</p>
    <div class="fields">
      <div class="f"><label for="talk-name">Your name</label><input id="talk-name" name="name" autocomplete="name" required autofocus></div>
      <div class="f"><label for="talk-email">Email</label><input id="talk-email" name="email" type="email" autocomplete="email" spellcheck="false" required></div>
      <div class="f"><label for="talk-place">Hotel or company</label><input id="talk-place" name="company" autocomplete="organization" required></div>
      <div class="f"><label for="talk-as">You are a</label><select id="talk-as" name="as" required><option value="">Choose one</option><option>Hotel owner or manager</option><option>Robotics lab</option><option>Investor</option><option>Something else</option></select></div>
      <div class="f wide"><label for="talk-text">Message <span class="hint">(optional)</span></label><textarea id="talk-text" name="message" rows="3"></textarea></div>
      <div class="hp" aria-hidden="true"><label for="talk-web">Leave this field empty</label><input id="talk-web" name="website" tabindex="-1" autocomplete="off"></div>
      <p class="su-status" role="status"></p>
    </div>
    <button type="submit" class="btn btn-cta">Send message</button>
  </form>
  <div class="sent" hidden>
    <h2 id="sent-h">Message sent</h2>
    <p class="lede">Thanks for reaching out to Niyojan.</p>
    <button type="button" class="btn" data-close>Close</button>
  </div>
</dialog>
<script src="talk.js?v=${V}" defer></script>
<script src="glass.js?v=${V}" defer></script>`;

const page = ({ title, description, theme, body, main, here, scripts = '' }) => `<!DOCTYPE html>
<!-- Written by tools/pages.mjs: change the text there, then run it again -->
<html lang="en" data-theme="${theme}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}">
<meta name="theme-color" content="${theme === 'dark' ? '#000000' : '#E6E6E3'}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@300..700&family=Geist+Mono:wght@400..500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="styles.css?v=${V}">
<link rel="stylesheet" href="departments.css?v=${V}">
<script>document.documentElement.classList.add('js')</script>
</head>
<body class="${body}">
<a class="skip" href="#main">Skip to content</a>
${nav(here)}
${main}
${footer}

${popup}
${scripts}
<script src="departments.js?v=${V}" defer onerror="document.documentElement.classList.remove('js')"></script>
</body>
</html>
`;

const walk = page({ title: 'Inside the hotel — what Manas does on each floor', description: 'Go through the hotel floor by floor and see how Manas helps with room prices, events, housekeeping, repairs, the front desk and supplies.', theme: 'dark', body: 'walk', here: 'departments.html', main: `<main id="main">
  <section class="roof">
    <div class="roof-copy">
      <h1>One helper on every floor.</h1>
      <p class="lede">Go down through the hotel and see what Manas does on each floor.</p>
    </div>
    <div class="building">${roof}</div>
  </section>
  <div class="tower">
    <nav class="lift" aria-label="Floors">
      ${DEPARTMENTS.map((d) => `<a href="#${d.id}">${d.menu}</a>`).join('\n      ')}
    </nav>
    <div class="shaft" aria-hidden="true"><span class="car"></span></div>
    <div class="floors">
${DEPARTMENTS.map((d) => `      <section class="floor" id="${d.id}" aria-labelledby="${d.id}-h">
        <div class="note">
          <p class="where">${d.floor}</p>
          <h2 id="${d.id}-h">${d.name}</h2>
          <p>${d.short}</p>
          ${log(d)}
          <a class="more" href="${d.id}.html">See how it works<span class="for"> for ${d.name.toLowerCase()}</span></a>
        </div>
        <div class="building">${room(d.id, d.drawing)}</div>
      </section>`).join('\n')}
    </div>
  </div>
  <section class="end">
    <h2>Would this help your hotel?</h2>
    <p class="lede">Your team keeps the systems it has. They just talk to Manas.</p>
    ${talk('Talk to us about your hotel')}
  </section>
</main>` });

const single = (d) => page({ title: `${d.name} — Manas by Niyojan`, description: d.lede.replace(/&nbsp;/g, ' '), theme: 'light', body: 'dept', here: '', main: `<main id="main">
  <section class="intro">
    <p class="crumb"><a href="departments.html">Inside the hotel</a><span aria-hidden="true">/</span>${d.name}</p>
    <h1>${d.title}</h1>
    <p class="lede">${d.lede}</p>
    <div class="actions">${talk('Talk to us about your hotel')}<a class="btn btn-ghost" href="departments.html#${d.id}">See the whole hotel</a></div>
  </section>
  <section class="stage floor" data-theme="dark" aria-label="${d.name} at work">
    ${room(d.id, d.drawing)}
    <div class="note">
      <p class="where">Manas at work, an example</p>
      ${log(d)}
    </div>
  </section>
  <section class="run" aria-labelledby="run-h">
    <h2 id="run-h">What happens, step by step.</h2>
    <ol class="line">
      ${d.steps.map(([who, what]) => `<li${who === 'Manas' ? ' class="by-manas"' : ''}><b>${who}</b><span>${what}</span></li>`).join('\n      ')}
      <li class="result"><b>Result</b><span>${d.result}</span></li>
    </ol>
  </section>
  <section class="say" aria-labelledby="say-h">
    <h2 id="say-h">You just ask.</h2>
    <div class="talking" role="group" aria-label="Example conversation">
      <p class="says"><b>${d.who}</b><span>“${d.ask}”</span></p>
      <p class="says manas"><b>Manas</b><span>“${d.reply}”</span></p>
    </div>
  </section>
  <nav class="others" aria-labelledby="others-h">
    <h2 id="others-h">Manas also helps with</h2>
    <ul>
      ${LISTED.filter((o) => o !== d).map((o) => `<li><a href="${o.id}.html"><b>${o.name}</b><span>${o.short}</span></a></li>`).join('\n      ')}
    </ul>
  </nav>
</main>` });

/** A moment of the day in the whole window: its place in 3D and its story */
const place = `<dialog class="place" id="place">
  <button type="button" class="close" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12m0-12L6 18"/></svg></button>
  <div class="shots"><img class="shot is-on" alt=""><canvas class="motion" tabindex="0" role="application" aria-label="3D view"></canvas></div>
  <div class="col">
    <div aria-live="polite">
      ${DAY.map((m) => `<div class="moment" data-place="${m.shot}" hidden><time>${m.time}</time><h2 id="place-${m.shot}">${m.title}</h2><p>${m.text}</p>
        <p class="says"><b>${m.who}</b><span>“${m.ask}”</span></p><p class="says manas"><b>Manas</b><span>“${m.said}”</span></p>${m.more ? `
        <a href="${m.more}.html">More about this job<span class="sr">: ${m.title}</span></a>` : ''}</div>`).join('\n      ')}
    </div>
    <div class="stepper"><button type="button" data-step="-1" aria-label="Previous place">${chevron(-1)}</button><span class="count"></span><button type="button" data-step="1" aria-label="Next place">${chevron(1)}</button></div>
  </div>
  <p class="look-hint" role="status">Loading the 3D view…</p>
</dialog>`;

const how = page({ title: 'How it works — a full day with Manas', description: 'See one ordinary hotel day with Manas, from breakfast to the end of the evening, and how it does a job from start to finish.', theme: 'light', body: 'how', here: 'how-it-works.html', scripts: `${place}
${importmap}
<script type="module" src="workflows.js?v=${V}"></script>
<script type="module" src="place.js?v=${V}"></script>`, main: `<main id="main">
  <section class="intro">
    <h1>One day with Manas.</h1>
    <p class="lede">This is an ordinary day in a hotel. Manas is there from the first breakfast to the last light.</p>
  </section>
  <ol class="day">
    ${DAY.map((m) => `<li>
      <img src="assets/shots/${m.shot}.webp" alt="" width="1600" height="900" loading="lazy" decoding="async">
      <span class="see" aria-hidden="true">${cube}See it in 3D</span>
      <div><time>${m.time}</time><h2><button type="button" data-place="${m.shot}">${m.title}<span class="sr">: see it in 3D</span></button></h2><p>${m.text}</p><p class="said"><b>Manas:</b> “${m.said}”</p></div>
    </li>`).join('\n    ')}
  </ol>
  <section class="flow-sheet" id="workflows" aria-labelledby="flow-h">
    <div>
      <h2 id="flow-h">From start to finish.</h2>
      <p class="lede">Somebody talks. Manas does the work, checks it and writes it down. Pick an example.</p>
    </div>
    <div>
      ${fs.readFileSync(new URL('tools/wheels.html', out), 'utf8').trim()}
    </div>
  </section>
  <section class="senses" aria-labelledby="senses-h">
    <h2 id="senses-h">What Manas can do.</h2>
    <dl>
      <div><dt>It sees</dt><dd>It looks at the work and checks it.</dd></div>
      <div><dt>It talks</dt><dd>It speaks with your staff, your guests and people who call.</dd></div>
      <div><dt>It acts</dt><dd>It works in your booking and job systems for you.</dd></div>
      <div><dt>It decides</dt><dd>It plans the work and sends it to the right person.</dd></div>
    </dl>
  </section>
  <section class="ahead" aria-labelledby="ahead-h">
    <h2 id="ahead-h">What comes next: robots that learn from good work.</h2>
    <div>
      <p>Every job Manas checks is also a record of work done well by a skilled person. One day, that can teach robots to help in hotels.</p>
      <p>Your people are not replaced. They are the experts the machines will learn from.</p>
      ${talk('Talk to us about robotics', 'btn', 'robotics')}
    </div>
  </section>
</main>` });

const write = (name, html) => fs.writeFileSync(new URL(name, out), html);
write('how-it-works.html', how); write('departments.html', walk); for (const d of DEPARTMENTS) write(`${d.id}.html`, single(d));
for (const name of ['index.html', 'partner-hotels.html']) { // same menu, footer and message as everywhere else
  const own = fs.readFileSync(new URL(name, out), 'utf8').replace(/\r\n/g, '\n'), top = nav(name), here = (part) => (name === 'index.html' ? part.replaceAll('index.html#', '#').replaceAll('href="index.html"', 'href="#hero"') : part);
  write(name, own.replace(/<header class="nav">[\s\S]*?<\/header>/, () => here(top)).replace(/<footer class="footer"[\s\S]*?<\/footer>(\s*<!-- ponytail: preview only[\s\S]*?<script src="talk\.js[^\n]*(?:\n<script src="glass\.js[^\n]*)*)?/, () => here(footer).replace('class="footer"', name === 'index.html' ? 'class="footer" data-step="future"' : 'class="footer"') + '\n\n' + popup));
}
