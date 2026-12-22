// Writes the department pages: departments.html (the hotel cut open, floor by floor) and one page per department.
// Run after changing a text or a drawing:  node tools/pages.mjs
import fs from 'fs';
import { room, roof, storey } from './drawings.mjs';
const V = 'city3', out = new URL('../', import.meta.url);

/** Top floor first, as the building is walked from the roof down. log: what Manas is doing there; [text, state, needs attention first] */
const DEPARTMENTS = [
  { id: 'revenue', name: 'Revenue and booking', floor: 'Ninth floor', short: 'Sets the rates and keeps every booking channel in step.', drawing: 'A revenue office: one person at a laptop, another holding a tablet, with a rate chart on the wall',
    title: 'The right rate, on every channel.', lede: 'Manas updates your prices, watches how many rooms are left and keeps every booking channel saying the same thing.',
    log: [['Room rates', 'Updated'], ['Rooms left to sell', 'Matched'], ['Booking channels', 'In step']],
    steps: [['Manas', 'Reads bookings', 'PMS'], ['Manas', 'Checks rooms left', 'Inventory'], ['Manas', 'Sets the rate', 'Your rates'], ['Manas', 'Updates channels', 'Booking channels'], ['Manager', 'Asks for proof', 'Voice']], result: 'One rate, everywhere',
    who: 'General manager', ask: 'Are all our channels showing the same rate?', reply: 'Yes. Every channel matches your rates and the rooms you have left.' },
  { id: 'sales', name: 'Sales and groups', floor: 'Eighth floor', short: 'Answers leads, holds the space and follows up.', drawing: 'A ballroom with a chandelier and laid tables, where an event planner shows two guests a checklist',
    title: 'No enquiry left waiting.', lede: 'Manas answers each lead, holds the room for the event and follows up, so your team spends its time with the guest instead of the inbox.',
    log: [['New event enquiry', 'Answered'], ['Convention room', 'Held'], ['Follow-up', 'Scheduled']],
    steps: [['Guest', 'Asks about an event', 'Phone or chat'], ['Manas', 'Checks the space', 'Events'], ['Manas', 'Holds the room', 'Events'], ['Manas', 'Follows up', 'Phone or chat'], ['Sales team', 'Agrees the details', 'In person']], result: 'Event on the books',
    who: 'Guest in 714', ask: 'Can we have a meeting room for three this afternoon?', reply: 'I’ve held the convention room for three. Anything else?' },
  { id: 'housekeeping', name: 'Housekeeping', floor: 'Fourth floor', short: 'Assigns the rooms, then verifies every one.', drawing: 'Room 412: a housekeeper makes the bed, with a full cart waiting in the corridor',
    title: 'Every room assigned, cleaned and verified.', lede: 'Each housekeeper finds their rooms already assigned. As they finish, Manas sees the room, checks it against your standard and updates the PMS itself.',
    log: [['Room 410', 'Verified'], ['Room 411', 'Verified'], ['Room 412', 'Verified', 'Cleaning']],
    steps: [['Guest', 'Leaves', 'PMS'], ['Manas', 'Assigns room', 'Tasks'], ['Housekeeper', 'Says “412 ready”', 'Voice'], ['Manas', 'Verifies room', 'Checklist'], ['Manas', 'Marks ready', 'PMS']], result: 'Room back on sale',
    who: 'Housekeeping lead', ask: 'Did room 412 get cleaned?', reply: 'Yes. Verified at 9:42&nbsp;am, and the PMS is updated.' },
  { id: 'maintenance', name: 'Maintenance', floor: 'Third floor', short: 'Opens the ticket, sends an engineer and checks the fix.', drawing: 'The bathroom of room 316: an engineer kneels at the open sink cabinet with a wrench and a toolbox',
    title: 'Say it once. Manas sees it fixed.', lede: 'Anyone on the team just tells Manas what is broken. It logs the ticket, sends the right engineer, tracks the job to done and tells everyone who needs to know.',
    log: [['Faucet leaking, room 316', 'Logged'], ['Ticket 4471, Marco', 'Sent'], ['Room 316', 'Verified', 'Fixing']],
    steps: [['Team', 'Leak reported', 'Voice'], ['Manas', 'Logs ticket', 'Tasks'], ['Manas', 'Routes engineer', 'Tasks'], ['Engineer', 'Says it is fixed', 'Voice'], ['Manas', 'Verifies, closes', 'Tasks']], result: 'Fix verified and closed',
    who: 'Housekeeper', ask: 'Manas, the faucet’s leaking in 316.', reply: 'Logged ticket 4471 and sent it to Marco as high priority. I’ll track it.' },
  { id: 'front-desk', name: 'Front desk and guests', floor: 'Lobby', short: 'Checks guests in and answers every request, at any hour.', drawing: 'The hotel lobby: two guests with a suitcase are welcomed at the front desk',
    title: 'Every guest answered, at any hour.', lede: 'Manas matches each guest to a ready room, takes calls and requests day and night, and offers the upgrade or the late checkout a guest would gladly pay for.',
    log: [['Late checkout, room 714', 'Sold, $40'], ['Dinner at 8&nbsp;pm', 'Booked'], ['PMS', 'Updated']],
    steps: [['Guest', 'Asks', 'WhatsApp'], ['Manas', 'Checks room', 'PMS'], ['Manas', 'Quotes rate', 'Your rates'], ['Manas', 'Updates booking', 'PMS'], ['Manas', 'Tells team', 'Tasks']], result: 'Late checkout sold',
    who: 'Guest in 714', ask: 'Any chance of a 2&nbsp;pm checkout?', reply: '2&nbsp;pm is yours for $40. I’ve also booked your 8&nbsp;pm dinner.' },
  { id: 'procurement', name: 'Procurement', floor: 'Storeroom', short: 'Sees what is running low and places the order.', drawing: 'The storeroom: shelves with two empty places marked for reorder, and a delivery van at the loading door',
    title: 'The shelf is full before anyone asks.', lede: 'Manas watches your stock, reorders from your approved vendor when something drops below par and tracks the delivery to the door.',
    log: [['Towels', 'Reordered', 'Below par'], ['Coffee', 'Reordered', 'Below par'], ['Delivery', 'Thursday']],
    steps: [['Manas', 'Watches stock', 'Inventory'], ['Manas', 'Spots shortfall', 'Inventory'], ['Manas', 'Reorders', 'Procurement'], ['Manas', 'Tracks delivery', 'Inventory'], ['Team', 'Gets a summary', 'Daily close']], result: 'Never runs short',
    who: 'General manager', ask: 'Are we short of anything this week?', reply: 'Towels and coffee dipped below par. Reordered from your approved vendor, arriving Thursday.' },
];

const LISTED = ['front-desk', 'housekeeping', 'maintenance', 'sales', 'procurement', 'revenue'].map((id) => DEPARTMENTS.find((d) => d.id === id)); // the order in menus, as on the home page

const mark = '<svg viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="11" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="14" cy="14" r="4.5" fill="var(--signal)"/></svg>';
const brand = `<a class="brand" href="index.html" aria-label="Niyojan home">${mark}<span>Niyojan</span></a>`;
const tick = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7"/></svg>';
const talk = (label, cls = 'btn btn-cta') => `<button type="button" class="${cls}" popovertarget="talk">${label}</button>`;
const log = (d) => `<ul class="log">${d.log.map(([what, done, first]) => `<li><span>${what}</span><span class="state">${first ? `<i class="was" aria-hidden="true">${first}</i>` : ''}<b>${tick}${done}</b></span></li>`).join('')}</ul>`;

const page = ({ title, description, theme, body, main, here }) => `<!DOCTYPE html>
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
<header class="nav">
  ${brand}
  <nav aria-label="Departments" class="nav-links">
    <a href="departments.html"${here === 'all' ? ' aria-current="page"' : ''}>All departments</a>
    ${LISTED.map((d) => `<a href="${d.id}.html"${here === d.id ? ' aria-current="page"' : ''}>${d.name.replace(/ and .*/, '')}</a>`).join('\n    ')}
  </nav>
  ${talk('Bring Manas to your hotel', 'btn btn-sm btn-cta')}
</header>
${main}
<footer class="footer">
  <div class="footer-top">
    ${brand}
    <p>Niyojan builds Manas, the brain that runs your hotel.</p>
  </div>
  <div class="footer-cols">
    <nav aria-label="All departments">
      <h2>Departments</h2>
      ${LISTED.map((d) => `<a href="${d.id}.html">${d.name}</a>`).join('\n      ')}
    </nav>
    <nav aria-label="Product">
      <h2>Product</h2>
      <a href="index.html#shift">How Manas works</a>
      <a href="index.html#workflows">Workflows</a>
      <a href="index.html#day">A day with Manas</a>
      <a href="partner-hotels.html">Partner hotels</a>
    </nav>
  </div>
</footer>

<!-- ponytail: preview only, nothing is sent: connect a real contact form before real visitors use this -->
<div class="talk sheet" id="talk" popover role="dialog" aria-labelledby="talk-h">
  <h2 id="talk-h">Message sent</h2>
  <p>Thanks for reaching out to Niyojan.</p>
  <button type="button" class="btn btn-sm" popovertarget="talk" popovertargetaction="hide" autofocus>Close</button>
</div>
<script src="departments.js?v=${V}" defer onerror="document.documentElement.classList.remove('js')"></script>
</body>
</html>
`;

const walk = page({ title: 'Departments — one Manas on every floor of your hotel', description: 'Walk through the hotel floor by floor and see what Manas does for revenue, sales, housekeeping, maintenance, the front desk and procurement.', theme: 'dark', body: 'walk', here: 'all', main: `<main id="main">
  <section class="roof">
    <div class="roof-copy">
      <h1>Six departments. One Manas.</h1>
      <p class="lede">Take the lift down through the hotel and see what it does on each floor.</p>
    </div>
    <div class="building">${roof}</div>
  </section>
  <div class="tower">
    <nav class="lift" aria-label="Floors">
      ${DEPARTMENTS.map((d) => `<a href="#${d.id}">${d.name}</a>`).join('\n      ')}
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
        <div class="building">${storey}${room(d.id, d.drawing)}</div>
      </section>`).join('\n')}
    </div>
  </div>
  <section class="end">
    <h2>Bring one Manas to every floor.</h2>
    <p class="lede">Your team keeps the tools it has. They just talk to Manas.</p>
    ${talk('Bring Manas to your hotel')}
  </section>
</main>` });

const single = (d) => page({ title: `${d.name} — Manas by Niyojan`, description: d.lede.replace(/&nbsp;/g, ' '), theme: 'light', body: 'dept', here: d.id, main: `<main id="main">
  <section class="intro">
    <p class="crumb"><a href="departments.html">Departments</a><span aria-hidden="true">/</span>${d.name}</p>
    <h1>${d.title}</h1>
    <p class="lede">${d.lede}</p>
    <div class="actions">${talk('Bring Manas to your hotel')}<a class="btn btn-ghost" href="departments.html#${d.id}">See it in the hotel</a></div>
  </section>
  <section class="stage floor" data-theme="dark" aria-label="${d.name} at work">
    ${room(d.id, d.drawing)}
    <div class="note">
      <p class="where">Manas at work, an example</p>
      ${log(d)}
    </div>
  </section>
  <section class="run" aria-labelledby="run-h">
    <h2 id="run-h">How it runs, start to finish.</h2>
    <ol class="line">
      ${d.steps.map(([who, what, where]) => `<li${who === 'Manas' ? ' class="by-manas"' : ''}><b>${who}</b><span>${what}</span><small>${where}</small></li>`).join('\n      ')}
      <li class="result"><b>Result</b><span>${d.result}</span></li>
    </ol>
  </section>
  <section class="say" aria-labelledby="say-h">
    <h2 id="say-h">Nobody logs in. They just ask.</h2>
    <div class="panel chat" role="group" aria-label="Example conversation">
      <div class="msg you"><span class="who-says">${d.who}</span><p>${d.ask}</p></div>
      <div class="msg manas"><span class="avatar" aria-hidden="true"></span><div><p>${d.reply}</p></div></div>
    </div>
  </section>
  <nav class="others" aria-labelledby="others-h">
    <h2 id="others-h">The same Manas runs the other floors.</h2>
    <ul>
      ${LISTED.filter((o) => o !== d).map((o) => `<li><a href="${o.id}.html"><b>${o.name}</b><span>${o.short}</span></a></li>`).join('\n      ')}
    </ul>
  </nav>
</main>` });

fs.writeFileSync(new URL('departments.html', out), walk);
for (const d of DEPARTMENTS) fs.writeFileSync(new URL(`${d.id}.html`, out), single(d));
