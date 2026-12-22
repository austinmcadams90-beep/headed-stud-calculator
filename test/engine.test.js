// Run: node --test
// Reference values are factor values published in PCI worked examples and test data, or hand calculations.
const test = require('node:test'), assert = require('node:assert');
const { calc } = require('../js/engine.js');
const I = Infinity;
const base = { d: 0.5, L: 6, D: 1, th: 0.3125, burn: 0.125, fut: 65, tp: 0.5, flush: true, nx: 2, ny: 2, sx: 4, sy: 4,
  de1: I, de2: I, de3: I, de4: I, h: 24, fc: 5000, lambda: 1, cracked: false, edgeBar: 'none', seismic: false,
  ex: 0, ey: 0, ev: 0, Nu: 0, Vu: 0, phiNs: .75, phiVs: .65, phiC: .75, phiP: .7 };
const run = o => calc({ ...base, ...o });
const get = (r, id) => r.states.find(s => s.id === id);
const fac = (s, name) => parseFloat(s.factors.find(q => q[0].startsWith(name))[1]);
const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b), `${a} vs ${b}`);

test('effective embedment: 6 in. stud, 1/2 in. plate = 6.06', () => near(run({}).hef, 6.06, .001));
test('front edge example: 47.0 x 0.93 x 0.53 x 0.94, design 16.3 kip', () => {
  const r = run({ de3: 12, h: 8, ev: 1.5 }), s = get(r, 'Vc3');
  near(fac(s, 'Vco3'), 47.0); near(fac(s, 'CX3'), .93); near(fac(s, 'Ch3'), .53); near(fac(s, 'Cev3'), .94); near(s.design, 16.3, .015);
  near(get(r, 'Vs').design, 33.8, .02);
});
test('Cbs = 104.8 (6000 psi, 6.06), 83.9 (5000, 7.875)', () => {
  near(fac(get(run({ fc: 6000 }), 'Ncb'), 'Cbs'), 104.8); near(fac(get(run({ L: 8.0, tp: .3125 }), 'Ncb'), 'Cbs'), 83.9);
});
test('psi ed,N = 0.80 for de = 4, hef = 8', () => near(fac(get(run({ L: 8.4375, flush: false, de1: 4 }), 'Ncb'), 'ψed'), .8));
test('side edge: Vco1 = 39.6, CX1 = 1.53, CY1 = 0.58', () => {
  const s = get(run({ de1: 6, sy: 3 }), 'Vc11'); near(fac(s, 'Vco1'), 39.6); near(fac(s, 'CX1'), 1.53); near(fac(s, 'CY1'), .585);
});
test('CY1 = 1.40 (ny 3, Y 6, de 2.75) and 0.67 (ny 2, Y 3, de 5)', () => {
  near(fac(get(run({ de1: 2.75, ny: 3, sy: 3, nx: 1 }), 'Vc11'), 'CY1'), 1.4); near(fac(get(run({ de1: 5, sy: 3, nx: 1 }), 'Vc11'), 'CY1'), .67);
});
test('corner factor reaches 1.0 at SED/BED = 3 and is continuous', () => {
  const a = get(run({ nx: 1, ny: 1, de3: 5, de1: 14.99 }), 'Vcc1').design, b = get(run({ nx: 1, ny: 1, de3: 5, de1: 15.01 }), 'Vcc1');
  assert.ok(a <= get(run({ nx: 1, ny: 1, de3: 5 }), 'Vc3').design + 1e-9); assert.equal(b, undefined);
});
test('pryout: mean form matches PCI 4-stud test averages within 20%', () => {
  for (const [y, fc, v] of [[3, 5890, 38.2], [4.5, 5865, 43.5], [6, 6230, 57.5]]) {
    const r = run({ L: 1.81 + .4375, flush: false, sy: y, fc, fut: 200 }); near(get(r, 'Vcp').nominal * 317.9 / 215, v, .2);
  }
});
test('single stud breakout equals 30 sqrt(fc) hef^1.5', () => { const r = run({ nx: 1, ny: 1 }); near(get(r, 'Ncb').nominal, 30 * Math.sqrt(5000) * r.hef ** 1.5 / 1000, .002); });
test('widely spaced studs act separately', () => near(get(run({ sx: 40, sy: 40 }), 'Ncb').nominal, 4 * get(run({ nx: 1, ny: 1 }), 'Ncb').nominal, .001));
test('three near edges limit embedment', () => { const r = run({ de1: 4, de2: 4, de3: 4 }); near(r.hb, 4 / 1.5); });
test('side-face blowout only below 0.4 hef; line share applied', () => {
  assert.equal(get(run({ de1: 3 }), 'Nsb'), undefined);
  const s = get(run({ de1: 2 }), 'Nsb'), one = 160 * 2 * Math.sqrt(Math.PI * .75 / 4) * Math.sqrt(5000) / 1000; near(s.nominal, one * (1 + 4 / 12) * 2);
});
test('interaction forms', () => {
  const r0 = run({}), r = run({ Nu: r0.N.design * .6, Vu: r0.V.design * .6 }); near(r.p53, 2 * .6 ** (5 / 3)); near(r.tri, 1);
  near(run({ Nu: r0.N.design, Vu: r0.V.design * .2 }).tri, 1);
});
test('cracked, lightweight and seismic never raise a capacity', () => {
  const a = run({ de1: 6, de3: 6 });
  for (const o of [{ cracked: true }, { lambda: .75 }, { seismic: true }, { ex: 1 }, { ev: 1 }, { h: 7 }]) {
    const b = run({ de1: 6, de3: 6, ...o }); assert.ok(b.N.design <= a.N.design + 1e-9 && b.V.design <= a.V.design + 1e-9, JSON.stringify(o));
  }
});
test('bad input is refused', () => { for (const o of [{ fc: NaN }, { L: 0 }, { nx: 0 }, { h: 3 }, { nx: 1, ny: 1, ev: 1 }]) assert.ok(run(o).errors.length, JSON.stringify(o)); });
