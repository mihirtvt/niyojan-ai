// The line drawings of the departments: one room of the hotel each, 1200 x 640, floor at 600, ceiling at 40.
// Everything is an outline filled with the page colour, so whatever stands in front hides the lines behind it.
// Classes: t = Manas had a hand in it (teal), d = background (dim), h = a light tone, n = no fill, g = grows in.
const f = (n) => +n.toFixed(1);
const R = (x, y, w, h, r = 0, c = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}"${r ? ` rx="${r}"` : ''}${c ? ` class="${c}"` : ''} pathLength="1"/>`;
const C = (x, y, r, c = '', ry = r) => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r)}" ry="${f(ry)}"${c ? ` class="${c}"` : ''} pathLength="1"/>`;
const P = (d, c = '') => `<path d="${d}"${c ? ` class="${c}"` : ''} pathLength="1"/>`;
const L = (x1, y1, x2, y2, c = '') => P(`M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`, `n ${c}`.trim());
const G = (x, y, body, s = 1, flip = 1) => `<g transform="translate(${f(x)} ${f(y)}) scale(${s * flip} ${s})">${body}</g>`;
const K = (...parts) => `<g class="k">${parts.flat(9).join('')}</g>`;          // one step of the drawing appearing
const many = (n, make) => Array.from({ length: n }, (_, i) => make(i));
/** A tube with an outline: a thick line in the drawing colour with a thinner one in the page colour on top */
const tube = (pts, w, c = '') => { const d = 'M' + pts.map((p) => p.map(f).join(' ')).join('L'); return `<path d="${d}" class="tube ${c}" stroke-width="${w + 3}" pathLength="1"/><path d="${d}" class="core" stroke-width="${w}"/>`; };

/** Where the knee or elbow goes, for a limb of two parts from a to b */
function joint([ax, ay], [bx, by], l1, l2, bend) {
  const dx = bx - ax, dy = by - ay, d = Math.min(Math.hypot(dx, dy), l1 + l2 - 0.01), k = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)), len = Math.hypot(dx, dy) || 1;
  return [ax + dx / len * k - dy / len * h * bend, ay + dy / len * k + dx / len * h * bend];
}
/** Someone facing right, standing on y = 0. hip and sh (shoulder) set the pose; hands and feet are where they reach to. */
function person({ hip = [0, -152], sh = [3, -250], hands = [[22, -150], [30, -152]], feet = [[-14, 0], [16, 0]], hair = 'short', wear = '', bend = 1, knee = -1, look = 0 }) {
  const leg = (to, i) => { const a = [hip[0] + (i ? 5 : -5), hip[1] + 6], b = [to[0], to[1] - 12]; return tube([a, joint(a, b, 69, 69, knee), b], 21) + P(`M${f(to[0] - 11)} ${f(to[1] - 13)}h20q14 3 17 13h-37z`); };
  const arm = (to) => { const a = [sh[0], sh[1] + 14]; return tube([a, joint(a, to, 54, 52, bend), to], 15) + C(to[0], to[1], 7.5); };
  const [sx, sy] = sh, [hx, hy] = hip, body = P(`M${f(hx - 23)} ${f(hy + 8)}L${f(sx - 25)} ${f(sy + 12)}Q${f(sx - 20)} ${f(sy - 8)} ${f(sx)} ${f(sy - 10)}Q${f(sx + 21)} ${f(sy - 7)} ${f(sx + 23)} ${f(sy + 14)}L${f(hx + 22)} ${f(hy + 8)}Z`);
  const apron = wear === 'apron' ? P(`M${f(sx + 1)} ${f(sy + 22)}L${f(sx + 21)} ${f(sy + 24)}L${f(hx + 28)} ${f(hy + 58)}L${f(hx - 14)} ${f(hy + 58)}Z`, 'h') : '';
  const extra = wear === 'belt' ? P(`M${f(hx - 23)} ${f(hy - 4)}h45v13h-45z`, 'h') + R(hx - 20, hy + 6, 14, 22, 2) : wear === 'jacket' ? P(`M${f(sx + 6)} ${f(sy - 8)}L${f(sx + 17)} ${f(sy + 34)}L${f(hx + 15)} ${f(hy + 8)}`, 'n') : '';
  const skull = P('M-16 -3C-19 -25 -4 -31 6 -29C17 -27 19 -16 18 -9L24 2L18 4L18 12Q17 19 7 18L3 18L2 27L-11 27L-10 14Q-15 8 -16 -3Z');
  const hairs = { short: 'M-17 4C-24 -20 -10 -36 7 -33C16 -32 20 -26 19 -19Q8 -21 3 -15Q0 -6 -5 -3L-8 8Q-14 10 -17 4Z', bun: 'M-16 6C-24 -20 -8 -36 7 -33C16 -32 20 -26 18 -19Q8 -20 3 -14Q-1 -5 -6 -2L-10 9ZM-19 -14a9 9 0 1 1 -9 -11q8 1 9 11Z', long: 'M-15 34Q-27 30 -23 4C-24 -20 -10 -36 7 -33C16 -32 20 -26 18 -19Q8 -20 3 -14Q0 -4 -4 2Q-2 20 -5 34Z', cap: 'M-18 -8C-18 -30 -4 -36 8 -33C17 -31 19 -23 19 -18L36 -14L35 -10L-18 -8Z' };
  return arm(hands[0]) + feet.map(leg).join('') + body + extra + apron + G(sx + 4, sy - 34, skull + P(hairs[hair], 'h'), 1) + arm(hands[1]);
}
const someone = (x, y, pose, flip = 1, s = 1) => G(x, y, person(pose), s, flip);

const plant = (x, y, s = 1) => G(x, y, many(9, (i) => { const a = -Math.PI / 2 + (i - 4) * 0.27, l = 96 - Math.abs(i - 4) * 9, ex = Math.cos(a) * l * 1.1, ey = Math.sin(a) * l - 44, mx = ex * 0.35, my = ey * 0.75 - 8; return P(`M0 -44Q${f(mx - 7)} ${f(my)} ${f(ex)} ${f(ey)}Q${f(mx + 9)} ${f(my + 12)} 0 -44Z`); }).join('') + P('M-24 -48h48l-7 48h-34z'), s);
const pendant = (x, y, r = 24) => L(x, 40, x, y - r) + P(`M${x - r} ${y}a${r} ${r} 0 0 1 ${2 * r} 0z`) + L(x - r + 5, y + 5, x + r - 5, y + 5, 'd');
const picture = (x, y, w, h) => R(x, y, w, h) + R(x + 9, y + 9, w - 18, h - 18, 0, 'd') + P(`M${x + 12} ${y + h - 14}l${f(w * 0.24)} ${f(-h * 0.34)}l${f(w * 0.17)} ${f(h * 0.17)}l${f(w * 0.16)} ${f(-h * 0.25)}l${f(w * 0.24)} ${f(h * 0.4)}`, 'n d') + C(x + w * 0.72, y + h * 0.33, h * 0.08, 'd');
const lamp = (x, y) => P(`M${x - 24} ${y - 52}h48l-10 -40h-28z`) + L(x, y - 52, x, y - 8) + R(x - 15, y - 8, 30, 8, 3);
const box = (x, y, w, h, c = '') => R(x, y - h, w, h, 1, c) + (c.includes('dash') ? '' : L(x + w / 2, y - h, x + w / 2, y - h * 0.62, 'd'));
const towels = (x, y, n, w = 54) => many(n, (i) => R(x, y - 13 * (i + 1), w, 13, 6)).join('');
const bottle = (x, y, h = 34) => P(`M${x} ${y}v${-h * 0.62}q0 -5 5 -6v${f(-h * 0.2)}h7v${f(h * 0.2)}q5 1 5 6v${f(h * 0.62)}z`);
const windows = (x, y, w, h, cols = 2) => R(x, y, w, h) + R(x + 8, y + 8, w - 16, h - 16) + many(cols - 1, (i) => L(x + w * (i + 1) / cols, y + 8, x + w * (i + 1) / cols, y + h - 8)).join('');
const towers = (x, base, list) => list.map(([dx, w, h]) => R(x + dx, base - h, w, h, 0, 'd') + many(Math.floor(h / 26) - 1, (i) => L(x + dx + 7, base - h + 18 + i * 26, x + dx + w - 7, base - h + 18 + i * 26, 'd')).join('')).join('');
const shell = K(L(0, 40, 1200, 40), L(0, 54, 1200, 54, 'd'), L(0, 588, 1200, 588, 'd'), L(0, 600, 1200, 600));

const revenue = [shell,
  K(windows(70, 110, 330, 300, 3), towers(82, 400, [[2, 62, 120], [68, 48, 200], [120, 70, 90], [196, 56, 230], [256, 50, 150]]), R(58, 410, 354, 12)),
  K(R(560, 84, 420, 178, 6), many(4, (i) => L(576, 120 + i * 34, 964, 120 + i * 34, 'd')), many(7, (i) => L(592 + i * 58, 104, 592 + i * 58, 240, 'd'))),
  K(P('M592 214L650 200L708 206L766 168L824 176L882 132L940 118', 'n t'), many(7, (i) => C(592 + i * 58, [214, 200, 206, 168, 176, 132, 118][i], 5, 't'))),
  K(R(470, 430, 560, 14, 2), R(900, 444, 104, 156), many(3, (i) => R(908, 452 + i * 49, 88, 42, 2) + L(940, 470 + i * 49, 964, 470 + i * 49)), L(486, 444, 486, 600), L(498, 444, 498, 600)),
  K(R(640, 306, 176, 104, 5), P('M716 410l-6 20h36l-6 -20'), many(6, (i) => R(658 + i * 25, 392 - [22, 34, 30, 48, 56, 66][i], 15, [22, 34, 30, 48, 56, 66][i], 1, i > 3 ? 't g' : 'g')), L(652, 392, 804, 392), R(838, 326, 128, 84, 5), P('M892 410l-4 20h28l-4 -20'), many(12, (i) => R(850 + (i % 4) * 27, 338 + Math.floor(i / 4) * 21, 20, 14, 2, [2, 5, 6, 9].includes(i) ? 't' : 'd'))),
  K(P('M556 424l62 0l-12 -52h-62z'), R(546, 424, 84, 6, 2), P('M392 480h70q10 0 10 10v8h-90v-8q0 -10 10 -10z'), P('M384 480q-22 -60 -10 -124q14 -10 18 4q-4 62 14 120z'), L(428, 498, 428, 566), P('M428 566L386 588M428 566L470 588M428 566V590', 'n'), C(386, 593, 6), C(470, 593, 6), C(428, 595, 5)),
  K(someone(430, 600, { hip: [0, -132], sh: [8, -232], hands: [[116, -180], [124, -178]], feet: [[88, 0], [104, 0]], hair: 'long', wear: 'jacket', bend: -1 })),
  K(someone(1092, 600, { hands: [[56, -190], [50, -176]], hair: 'short', wear: 'jacket', bend: -1 }, -1), G(1030, 404, R(-20, -30, 44, 60, 4) + L(-10, -14, 14, -14, 't') + L(-10, -2, 14, -2) + L(-10, 10, 4, 10)), plant(1162, 600, 1.1)),
];

const table = (x, w = 250) => C(x, 462, w / 2, '', 20) + P(`M${x - w / 2} 462Q${x - w / 2 - 6} 540 ${x - w / 2 + 8} 598Q${x} 612 ${x + w / 2 - 8} 598Q${x + w / 2 + 6} 540 ${x + w / 2} 462A${w / 2} 20 0 0 1 ${x - w / 2} 462Z`) + many(5, (i) => P(`M${x - w * 0.36 + i * w * 0.18} ${478 + (i % 2) * 3}q${i % 2 ? 7 : -7} 60 ${i < 2 ? -6 : 6} 120`, 'n d')).join('')
  + P(`M${x - 9} 458l3 -46h12l3 46z`) + many(7, (i) => C(x + Math.cos(i * 0.9) * 26, 390 + Math.sin(i * 0.9) * 17, 13)).join('') + C(x, 388, 13) + [-78, 64].map((o) => P(`M${x + o} 456v-16m-9 -24h18q0 24 -9 24q-9 0 -9 -24z`)).join('') + [-48, 36].map((o) => C(x + o, 466, 20, 'd', 4)).join('');
const chair = (x, flip = 1) => G(x, 600, C(0, -152, 26, '', 32) + C(0, -152, 18, 'd', 23) + L(-16, -124, -20, 0) + L(16, -124, 14, -92) + R(-22, -96, 62, 12, 5) + L(34, -84, 38, 0) + L(-14, -84, -8, 0, 'd'), 1, flip);
const arch = (x) => P(`M${x} 430V190a62 62 0 0 1 124 0V430z`) + P(`M${x + 9} 422V192a53 53 0 0 1 106 0V422z`, 'd') + L(x + 62, 139, x + 62, 422, 'd') + L(x + 9, 250, x + 115, 250, 'd') + L(x + 9, 336, x + 115, 336, 'd') + P(`M${x - 6} 118q26 150 -20 318h-14V118z`) + P(`M${x + 130} 118q-26 150 20 318h14V118z`);
const sales = [shell,
  K([110, 330, 750, 970].map(arch), L(0, 446, 1200, 446, 'd')),
  K(L(600, 40, 600, 86), many(3, (i) => { const w = 60 + i * 46, y = 92 + i * 34; return C(600, y, w, '', 9) + many(7 + i * 2, (q) => { const n = 6 + i * 2, x = 600 - w + q * 2 * w / n; return P(`M${f(x)} ${y + 5}l4 14l-4 8l-4 -8z`); }).join(''); }), L(600, 101, 600, 118), L(600, 135, 600, 152)),
  K(chair(92), chair(352, -1), table(222)), K(chair(846), chair(1108, -1), table(977)),
  K(someone(512, 600, { hands: [[52, -176], [46, -186]], hair: 'bun', wear: 'jacket', bend: -1 }), G(566, 414, R(-14, -34, 40, 56, 3) + R(-2, -39, 16, 8, 2) + P('M-6 -16l5 5l8 -10', 'n t') + P('M-6 0l5 5l8 -10', 'n t') + L(12, -14, 20, -14) + L(12, 2, 20, 2))),
  K(someone(688, 600, { hands: [[60, -212], [16, -146]], hair: 'long', bend: -1 }, -1), someone(772, 600, { hands: [[12, -146], [26, -148]], hair: 'short', wear: 'jacket' }, -1)),
];

const cart = G(60, 600, R(0, -190, 220, 12, 4) + R(8, -178, 8, 160) + R(204, -178, 8, 160) + R(0, -108, 220, 8, 2) + R(0, -30, 220, 12, 3) + P('M220 -186h26q8 0 8 8v24', 'n') + P('M254 -156q22 60 8 118h-46v-118z') + P('M226 -150q8 50 0 100M244 -150q8 50 2 104', 'n d') + C(24, -9, 9) + C(24, -9, 3) + C(196, -9, 9) + C(196, -9, 3)
  + towels(22, -108, 4) + towels(80, -108, 3) + towels(138, -108, 5, 58) + many(3, (i) => C(38 + i * 30, -44, 14) + C(38 + i * 30, -44, 5, 'd')).join('') + box(136, -30, 58, 46) + bottle(20, -190, 40) + bottle(44, -190, 34) + P('M72 -190v-26h-6l8 -14h12l4 8l-8 2v30z') + R(110, -222, 34, 32, 3) + towels(156, -190, 2, 50));
const housekeeping = [shell,
  K(L(462, 54, 462, 588), L(476, 54, 476, 588), R(330, 180, 118, 420), R(342, 192, 94, 408, 0, 'd')),
  K(cart), K(P('M342 192L300 172V622L342 600Z'), C(312, 410, 5), R(372, 116, 40, 24, 3), P('M380 134v-12l-5 9h8M388 124l4 -3v13M398 124q6 -5 6 1l-7 9h9', 'n')),
  K(windows(520, 130, 170, 270, 2), towers(530, 392, [[4, 40, 90], [50, 34, 150], [90, 52, 70]]), P('M500 112h210M520 112q14 150 -14 300h-18V112zM690 112q-14 150 14 300h18V112z')),
  K(picture(846, 170, 150, 104), R(1030, 372, 26, 216, 5), R(724, 548, 312, 34, 3), L(738, 582, 738, 600), L(1016, 582, 1016, 600), R(724, 496, 312, 54, 14), P('M944 498q-4 -42 40 -42h26q20 2 20 24v18z'), P('M916 500q0 -30 34 -32h20q16 2 16 32z')),
  K(P('M716 452Q770 418 822 446Q872 474 930 470L936 548Q860 562 790 552Q742 548 726 560Q704 510 716 452Z'), P('M744 458Q770 500 752 546M800 450Q826 494 806 548M862 466Q880 508 866 552', 'n d')),
  K(someone(640, 600, { hip: [-6, -150], sh: [16, -244], hands: [[84, -160], [74, -146]], feet: [[-22, 0], [16, 0]], hair: 'bun', wear: 'apron', bend: -1 })),
  K(R(1078, 500, 90, 100, 3), L(1078, 548, 1168, 548), L(1114, 524, 1132, 524), L(1114, 572, 1132, 572), lamp(1122, 500)),
  K(C(1112, 236, 28, 't'), P('M1099 236l9 10l18 -21', 'n t')),
];

const maintenance = [shell,
  K(P('M60 40V600M78 40V600', 'n'), R(54, 170, 30, 14, 3), R(54, 420, 30, 14, 3), P('M78 252H250V54M78 270H268V54', 'n'), C(164, 261, 20), P('M164 241V281M144 261H184', 'n')),
  K(P('M150 600L196 330H226L272 600M196 330L188 316H234L226 330', 'n'), many(5, (i) => L(190 - i * 8.3, 370 + i * 46, 232 + i * 8.3, 370 + i * 46)), P('M226 330L300 600', 'n d')),
  K(many(6, (i) => L(500, 110 + i * 46, 1200, 110 + i * 46, 'd')), many(8, (i) => L(520 + i * 92, 54, 520 + i * 92, 386, 'd'))),
  K(R(570, 128, 230, 206, 10), R(580, 138, 210, 186, 6, 'd'), P('M604 214L664 154M622 226L692 156', 'n d'), many(3, (i) => C(620 + i * 64, 98, 13)), L(600, 80, 770, 80)),
  K(R(530, 398, 320, 16, 3), P('M610 398q8 -34 74 -34q66 0 76 34z'), R(546, 414, 288, 178), P('M546 414L520 436V612L546 592Z'), P('M834 414L862 436V612L834 592Z'), C(526, 520, 4), C(856, 520, 4)),
  K(P('M684 364V338q0 -16 -16 -16h-10M668 364h34', 'n'), P('M694 364V336q0 -26 -26 -26h-10v14', 'n'), C(702, 352, 6), P('M656 340q-7 10 0 14q7 -4 0 -14z', 't drip')),
  K(tube([[690, 414], [690, 486], [724, 486], [724, 452], [834, 452]], 14), R(680, 444, 20, 12, 2), R(752, 443, 12, 19, 2), P('M660 546h64l-8 46h-48z'), P('M660 546q32 -34 64 0', 'n')),
  K(someone(470, 600, { hip: [-8, -88], sh: [44, -166], hands: [[128, -110], [176, -116]], feet: [[-74, 0], [44, 0]], hair: 'cap', wear: 'belt', bend: 1, knee: -1 }), G(652, 484, P('M-14 4L22 -4L24 6L-12 14Z') + P('M20 -8q12 -8 20 2l-9 3l1 8l9 2q-8 10 -19 1z'))),
  K(P('M306 560h92v40h-92z'), P('M306 560l10 -16h72l10 16'), P('M332 544v-14h40v14', 'n'), R(346, 568, 12, 10, 2), P('M322 544l-10 -34M384 544l14 -26l8 4', 'n')),
  K(P('M930 470h250M940 470q-2 104 46 110h138q46 -6 46 -110', ''), P('M986 580l-8 20M1124 580l8 20', 'n'), P('M1150 470V150q0 -22 -22 -22h-34', 'n'), P('M1066 140h56l-10 -20h-36z'), many(4, (i) => L(1074 + i * 13, 152, 1070 + i * 14, 184, 'd')), P('M916 96h270', 'n'), P('M920 96q22 170 -6 340h54q20 -170 0 -340z'), P('M936 110q12 150 2 316M954 110q6 150 0 316', 'n d')),
];

const suitcase = (x, y, s = 1) => G(x, y, R(-24, -74, 48, 66, 6) + L(-10, -74, -10, -8, 'd') + L(10, -74, 10, -8, 'd') + P('M-12 -74v-58h24v58', 'n') + C(-16, -5, 5) + C(16, -5, 5), s);
const frontDesk = [shell,
  K(P('M60 600V250a120 120 0 0 1 240 0V600'), P('M76 600V252a104 104 0 0 1 208 0V600', 'd'), L(76, 270, 284, 270), L(180, 148, 180, 600), many(4, (i) => { const a = Math.PI * (i + 1) / 5; return L(180, 270, 180 - Math.cos(a) * 104, 270 - Math.sin(a) * 112, 'd'); }), R(164, 420, 6, 70, 3), R(190, 420, 6, 70, 3)),
  K(R(600, 132, 300, 210, 4), many(18, (i) => R(612 + (i % 6) * 47, 144 + Math.floor(i / 6) * 64, 41, 56, 2, 'd')), [1, 4, 8, 9, 14, 16].map((i) => P(`M${632 + (i % 6) * 47} ${160 + Math.floor(i / 6) * 64}v14m-5 0h10v14h-10z`))),
  K([560, 750, 940].map((x) => pendant(x, 112, 22))),
  K(someone(772, 600, { hip: [0, -170], sh: [0, -266], hands: [[70, -186], [58, -182]], feet: [[-10, -8], [12, -8]], hair: 'bun', wear: 'jacket', bend: -1 }, -1)),
  K(R(548, 408, 400, 18, 4), P('M562 426h372v174h-372z'), many(22, (i) => L(578 + i * 16.2, 438, 578 + i * 16.2, 578, 'd')), L(562, 586, 934, 586)),
  K(R(832, 330, 84, 58, 4), P('M868 388l-3 20h18l-3 -20'), P('M848 360l9 9l18 -20', 'n t'), P('M618 408a15 15 0 0 1 30 0z'), L(633, 393, 633, 388), C(633, 386, 3), P('M676 406l46 0l-5 -8h-36z')),
  K(someone(452, 600, { hands: [[-26, -146], [104, -198]], hair: 'short', bend: -1, feet: [[-14, 0], [16, 0]] })),
  K(someone(346, 600, { hands: [[14, -146], [46, -136]], hair: 'long' }, 1, 0.97), suitcase(394, 600)),
  K(P('M990 508q0 -50 30 -50h130q30 0 30 50v56h-190z'), R(976, 500, 30, 80, 12), R(1164, 500, 30, 80, 12), R(1004, 532, 162, 26, 8), L(992, 580, 992, 600), L(1178, 580, 1178, 600), picture(1010, 210, 150, 116)),
  K(plant(966, 600, 0.95)),
];

const shelf = (x, y, w) => R(x, y, w, 10, 1);
const procurement = [shell,
  K(R(56, 110, 10, 490), R(262, 110, 10, 490), R(468, 110, 10, 490), [206, 330, 454, 570].map((y) => shelf(56, y, 422)), P('M66 600L262 454M66 454L262 600', 'n d')),
  K(towels(80, 206, 5), towels(140, 206, 4), towels(200, 206, 5, 52), box(288, 206, 76, 58), box(374, 206, 84, 70), many(5, (i) => bottle(82 + i * 24, 330, 58)), box(206, 330, 48, 46), many(4, (i) => bottle(288 + i * 22, 330, 46)), P('M388 330v-52q0 -12 14 -12h30q14 0 14 12v52z'), P('M402 300h32', 'n d')),
  K(R(80, 454 - 62, 78, 62, 1, 't dash'), R(168, 454 - 62, 78, 62, 1, 't dash'), P('M119 408v26m-13 -13h26M207 408v26m-13 -13h26', 'n t'), box(288, 454, 84, 74), box(380, 454, 76, 56), box(80, 570, 88, 72), box(176, 570, 76, 90), towels(290, 570, 6, 70), towels(376, 570, 5, 74)),
  K(R(760, 100, 400, 500), R(774, 114, 372, 486), many(6, (i) => L(774, 128 + i * 15, 1146, 128 + i * 15, 'd')), R(774, 206, 372, 10), P('M730 60h460M742 60v24h64v-24', 'n')),
  K(P('M820 560V270q0 -22 22 -22h236q22 0 22 22V560z'), R(842, 276, 236, 262, 2), P('M842 276L800 292V552L842 538ZM1078 276L1120 292V552L1078 538Z'), R(812, 556, 296, 16, 4), C(858, 582, 18), C(1062, 582, 18), C(858, 582, 7), C(1062, 582, 7), R(804, 500, 12, 22, 2), R(1104, 500, 12, 22, 2)),
  K(box(856, 538, 96, 84), box(960, 538, 104, 100, 't'), box(872, 454, 72, 62), box(966, 438, 86, 66), P('M994 484l11 11l22 -25', 'n t')),
  K(P('M560 596V384q0 -12 -14 -12h-8', 'n'), P('M574 596V384', 'n'), P('M512 592h62', 'n'), C(572, 586, 14), C(572, 586, 5), box(498, 590, 66, 60), box(502, 530, 58, 52), box(508, 478, 48, 40)),
  K(someone(650, 600, { sh: [8, -246], hip: [-4, -150], hands: [[82, -210], [92, -204]], feet: [[-28, 0], [18, 0]], hair: 'cap', wear: 'belt', bend: 1 }, -1)),
];

/** The rooms, by department; each is a list of steps that draw themselves one after the other */
export const ROOMS = { revenue, sales, housekeeping, maintenance, 'front-desk': frontDesk, procurement };
const FOCUS = { revenue: 0.45, sales: 0.52, housekeeping: 0.56, maintenance: 0.52, 'front-desk': 0.5, procurement: 0.44 }; // what a phone shows the middle of
export const room = (name, label) => `<svg class="art room" style="--focus:${FOCUS[name]}" viewBox="0 0 1200 640" role="img" aria-label="${label}">${ROOMS[name].join('')}</svg>`;

/** The roof with its sign, and the plain storeys between the rooms */
const letters = { H: 'M0 0h16v32h26v-32h16v80h-16v-32h-26v32h-16z', O: 'M0 0h58v80h-58zM16 16v48h26v-48z', T: 'M0 0h58v16h-21v64h-16v-64h-21z', E: 'M0 0h54v16h-38v16h30v15h-30v17h38v16h-54z', L: 'M0 0h16v64h36v16h-52z' };
export const roof = `<svg class="art" viewBox="0 0 1200 420" aria-hidden="true">${[
  K(towers(20, 400, [[0, 90, 150], [96, 70, 230], [930, 84, 190], [1022, 70, 120], [1100, 70, 250]])),
  K(R(0, 372, 1200, 14), R(16, 386, 1168, 34), L(0, 400, 1200, 400, 'd')),
  K([...'HOTEL'].map((c, i) => G(244 + i * 78, 250, P(letters[c]))), L(230, 336, 640, 336), L(230, 350, 640, 350), many(6, (i) => L(250 + i * 76, 336, 250 + i * 76, 372))),
  K(R(700, 300, 110, 72, 3), many(5, (i) => L(710, 314 + i * 11, 800, 314 + i * 11, 'd')), R(830, 316, 76, 56, 3), C(868, 344, 19), C(868, 344, 5), L(1000, 372, 1000, 190), L(988, 220, 1012, 220), L(992, 240, 1008, 240)),
].join('')}</svg>`;
export const storey = `<svg class="art" viewBox="0 0 1200 230" aria-hidden="true">${K(L(0, 8, 1200, 8), L(0, 222, 1200, 222, 'd'), many(6, (i) => { const x = 62 + i * 190; return R(x, 48, 126, 138) + R(x + 9, 57, 108, 120, 0, 'd') + L(x + 63, 57, x + 63, 177, 'd') + L(x + 9, 98, x + 117, 98, 'd') + R(x - 8, 186, 142, 9); }))}</svg>`;
