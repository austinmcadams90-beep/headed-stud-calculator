/* Headed stud group capacity, PCI Design Handbook Section 6.5 method.
   Units: inches, psi, and lb inside; results in kips.
   Axes: +y = direction of the shear, toward the front edge (de3). +x = toward de2. Origin = stud group centroid. */
(function (root) {
  'use strict';

  // Shank diameter -> head diameter, head thickness, burnoff (in.). Burnoff follows the 9th edition note.
  const STUDS = {
    '0.25':  { name: '1/4', D: 0.5,   th: 0.1875,  burn: 0.125,  fut: 61 },
    '0.375': { name: '3/8', D: 0.75,  th: 0.28125, burn: 0.125,  fut: 61 },
    '0.5':   { name: '1/2', D: 1.0,   th: 0.3125,  burn: 0.125,  fut: 65 },
    '0.625': { name: '5/8', D: 1.25,  th: 0.3125,  burn: 0.1875, fut: 65 },
    '0.75':  { name: '3/4', D: 1.25,  th: 0.375,   burn: 0.1875, fut: 65 },
    '0.875': { name: '7/8', D: 1.375, th: 0.375,   burn: 0.1875, fut: 65 }
  };
  const f = (v, n = 2) => !isFinite(v) ? '∞' : Number(v).toFixed(n);
  const k = v => f(v / 1000, 1);

  function calc(i) {
    const errors = [], warnings = [];
    const st = STUDS[String(i.d)];
    if (!st) return { errors: ['Choose a stud diameter from the list.'], warnings, states: [] };
    const need = { 'Stud length': i.L, "f'c": i.fc, 'Member thickness': i.h, 'Stud tensile strength': i.fut,
      'Head diameter': i.D, 'Head thickness': i.th, 'Edge distance de1': i.de1, 'Edge distance de2': i.de2,
      'Edge distance de3': i.de3, 'Edge distance de4': i.de4 };
    for (const n in need) if (!(need[n] > 0)) errors.push(n + ' must be greater than zero.');
    if (!(i.nx >= 1 && i.ny >= 1 && i.nx % 1 === 0 && i.ny % 1 === 0)) errors.push('Stud counts must be whole numbers of 1 or more.');
    if (i.nx > 1 && !(i.sx > 0)) errors.push('x spacing must be greater than zero.');
    if (i.ny > 1 && !(i.sy > 0)) errors.push('y spacing must be greater than zero.');
    if (!(i.burn >= 0) || !(i.tp >= 0)) errors.push('Plate thickness and burnoff cannot be blank or negative.');
    for (const n of ['ex', 'ey', 'ev', 'Nu', 'Vu']) if (!isFinite(i[n])) errors.push('Loads and eccentricities cannot be blank.');
    if (i.Nu < 0 || i.Vu < 0) errors.push('Enter tension and shear as positive values. This tool does not check compression.');
    for (const p of ['phiNs', 'phiVs', 'phiC', 'phiP']) if (!(i[p] > 0 && i[p] <= 1)) errors.push('Strength reduction factors must be between 0 and 1.');
    if (i.D <= i.d) errors.push('Head diameter must be larger than the shank.');
    const { nx, ny, d } = i, n = nx * ny;
    const sx = nx > 1 ? i.sx : 0, sy = ny > 1 ? i.sy : 0;
    const X = (nx - 1) * sx, Y = (ny - 1) * sy;
    const hef = i.L - i.burn - i.th + (i.flush ? i.tp : 0);
    if (!(hef > 0)) errors.push('Effective embedment is zero or negative. Increase the stud length.');
    const ex = Math.abs(i.ex), ey = Math.abs(i.ey), ev = Math.abs(i.ev);
    if (ex > 0 && nx === 1) errors.push('Tension eccentricity in x needs at least two studs in x.');
    if (ey > 0 && ny === 1) errors.push('Tension eccentricity in y needs at least two studs in y.');
    if (ev > 0 && n === 1) errors.push('A single stud cannot resist eccentric shear.');
    if (errors.length) return { errors: [...new Set(errors)], warnings, states: [] };

    const de = [i.de1, i.de2, i.de3, i.de4];           // left, right, front, back; Infinity = no edge
    const fc = Math.min(i.fc, 10000), rt = Math.sqrt(fc), lam = i.lambda;
    if (i.fc > 10000) warnings.push("f'c is capped at 10,000 psi in the concrete equations (ACI 318 limit for cast-in anchors).");
    if (hef + i.th > i.h) errors.push('The studs are longer than the member is thick.');
    else if (hef + i.th > i.h - 0.75) warnings.push('Less than 3/4 in. of cover behind the stud heads.');
    if (Math.min(...de) < i.D / 2 + 0.5) warnings.push('A stud is very close to an edge. Check cover and constructability.');
    if ((nx > 1 && sx < 4 * d) || (ny > 1 && sy < 4 * d)) warnings.push('Spacing is under 4 stud diameters, the ACI 318 minimum for cast-in anchors.');
    if (i.tp < d / 2) warnings.push('Plate is thinner than half the stud diameter (' + f(d / 2, 3) + ' in.), so full stud steel strength may not develop.');
    if (errors.length) return { errors, warnings, states: [] };

    const Ase = Math.PI * d * d / 4, Abrg = Math.PI * (i.D * i.D - d * d) / 4, fut = i.fut * 1000;
    const seis = i.seismic ? 0.75 : 1;
    const seisT = i.seismic ? ' × 0.75 seismic' : '';
    const states = [];
    const add = (g, id, name, nominal, phi, eq, sub, factors, note, extra) =>
      states.push({ g, id, name, nominal: nominal / 1000, phi, design: nominal * phi / 1000, eq, sub, factors: factors || [], note: note || '', ...extra });

    // Elastic load share of the most loaded stud, as a multiple of the average.
    const xs = Array.from({ length: nx }, (_, a) => -X / 2 + a * sx), ys = Array.from({ length: ny }, (_, a) => -Y / 2 + a * sy);
    const Sx = ny * xs.reduce((a, v) => a + v * v, 0), Sy = nx * ys.reduce((a, v) => a + v * v, 0);
    const share = (x, y) => 1 + (Sx ? n * ex * x / Sx : 0) + (Sy ? n * ey * y / Sy : 0);
    const kN = share(X / 2, Y / 2), minN = share(-X / 2, -Y / 2);
    if (minN < -1e-9) warnings.push('Tension eccentricity is large enough to put some studs in compression. Do a full plate analysis; these results are approximate.');
    let kV = 1;
    if (ev) for (const x of [-X / 2, X / 2]) for (const y of [-Y / 2, Y / 2]) {
      const J = Sx + Sy; kV = Math.max(kV, Math.hypot(1 + n * ev * x / J, n * ev * y / J));
    }

    /* ---------- Tension ---------- */
    add('N', 'Ns', 'Steel strength', n * Ase * fut / kN, i.phiNs, 'Ns = n · Ase · fut' + (kN > 1 ? ' / kN' : ''),
      `${n} × ${f(Ase, 3)} × ${f(i.fut, 0)}` + (kN > 1 ? ` / ${f(kN)}` : ''),
      [['Ase', f(Ase, 3) + ' in²'], ...(kN > 1 ? [['kN, most loaded stud', f(kN)]] : [])]);

    // ACI 318: three or more edges within 1.5 hef limits the embedment used for breakout.
    const near = de.filter(e => e < 1.5 * hef);
    let hb = hef;
    if (near.length >= 3) hb = Math.min(hef, Math.max(Math.max(...near) / 1.5, (nx > 1 && sx <= 3 * hef ? sx : 0) / 3, (ny > 1 && sy <= 3 * hef ? sy : 0) / 3));
    const c = de.map(e => Math.min(e, 1.5 * hb));
    const lenX = c[0] + c[1] + (nx - 1) * Math.min(sx, 3 * hb), lenY = c[2] + c[3] + (ny - 1) * Math.min(sy, 3 * hb);
    const AN = lenX * lenY, Cbs = 3.33 * lam * Math.sqrt(fc / hb), dmin = Math.min(...de);
    const Ccrb = i.cracked ? 0.8 : 1, ped = Math.min(1, 0.7 + 0.3 * dmin / (1.5 * hb));
    const pecx = 1 / (1 + 2 * ex / (3 * hb)), pecy = 1 / (1 + 2 * ey / (3 * hb)), pec = pecx * pecy;
    if ((ex && ex > sx / 2) || (ey && ey > sy / 2)) warnings.push("Tension eccentricity is more than half the stud spacing, outside the range of the PCI ψec,N factor.");
    add('N', 'Ncb', 'Concrete breakout', Cbs * AN * Ccrb * ped * pec * seis, i.phiC, 'Ncb = Cbs · AN · Ccrb · ψed,N · ψec,N',
      `${f(Cbs, 1)} × ${f(AN, 1)} × ${f(Ccrb)} × ${f(ped, 3)} × ${f(pec, 3)}${seisT}`,
      [['Cbs = 3.33λ√(f′c/hef)', f(Cbs, 1)], ['AN', `${f(lenX)} × ${f(lenY)} = ${f(AN, 1)} in²`], ['Ccrb', f(Ccrb)], ['ψed,N', f(ped, 3)], ['ψec,N', f(pec, 3)],
        ...(hb < hef ? [['hef limited to', f(hb) + ' in.']] : [])],
      hb < hef ? 'Three or more edges are within 1.5hef, so embedment is limited per ACI 318.' : '');

    const Ccrp = i.cracked ? 0.7 : 1;
    add('N', 'Nph', 'Pullout', n * 11.2 * Abrg * fc * Ccrp * seis / kN, i.phiP, 'Nph = n · 11.2 · Abrg · f′c · Ccrp' + (kN > 1 ? ' / kN' : ''),
      `${n} × 11.2 × ${f(Abrg, 3)} × ${f(fc / 1000, 1)} × ${f(Ccrp)}${kN > 1 ? ' / ' + f(kN) : ''}${seisT}`, [['Abrg', f(Abrg, 3) + ' in²'], ['Ccrp', f(Ccrp)]]);

    // Side-face blowout, checked for the stud line beside each edge and scaled to the whole group.
    let sb = null;
    de.forEach((e, a) => {
      if (!(e < 0.4 * hef)) return;
      const alongY = a < 2, m = alongY ? ny : nx, s = alongY ? sy : sx, S = alongY ? Y : X;
      const perp = Math.min(...(alongY ? [de[2], de[3]] : [de[0], de[1]]));
      const one = 160 * e * Math.sqrt(Abrg) * lam * rt;
      const grp = m === 1 ? 1 : s >= 6 * e ? m : Math.min(m, 1 + S / (6 * e));
      const cor = perp < 3 * e ? (1 + Math.max(1, perp / e)) / 4 : 1;
      let sh = 0;                                         // share of the total tension carried by this line, worst case
      for (let b = 0; b < m; b++) sh += alongY ? share(X / 2, ys[b]) : share(xs[b], Y / 2);
      sh /= n;
      const N = one * grp * cor * seis / sh;
      if (!sb || N < sb.N) sb = { N, a, one, grp, cor, sh, e };
    });
    if (sb) add('N', 'Nsb', `Side-face blowout at de${sb.a + 1}`, sb.N, i.phiC, 'Nsbg = 160 · de · √Abrg · λ√f′c · (1 + so/6de) · Ccorner / line share',
      `${k(sb.one)} × ${f(sb.grp)} × ${f(sb.cor)} / ${f(sb.sh, 3)}${seisT}`,
      [['Single stud Nsb', k(sb.one) + ' kip'], ['Group factor', f(sb.grp)], ['Corner factor', f(sb.cor)], ['Line share of Nu', f(sb.sh * 100, 0) + '%']],
      'The line of studs beside the edge is scaled up to a total group load.');

    /* ---------- Shear ---------- */
    add('V', 'Vs', 'Steel strength', n * Ase * fut, i.phiVs, 'Vs = n · Ase · fut', `${n} × ${f(Ase, 3)} × ${f(i.fut, 0)}`, [['Ase', f(Ase, 3) + ' in²']]);
    if (kV > 1.0001) add('V', 'Vse', 'Steel strength, most loaded stud', n * Ase * fut / kV, i.phiVs, 'Vs = n · Ase · fut / kV', `${n} × ${f(Ase, 3)} × ${f(i.fut, 0)} / ${f(kV)}`,
      [['kV, elastic share', f(kV)]], 'Added check, not a PCI equation: elastic vector distribution of the in-plane torsion.');

    const Cvcr = !i.cracked ? 1 : { none: 0.7, no4: 0.85, no4st: 1 }[i.edgeBar];
    const BED = i.de3 + Y;
    const Ch3 = i.h > 1.75 * BED ? 1 : 0.75 * Math.sqrt(i.h / BED);
    const Cev3 = Math.min(1, 1 / (1 + 0.67 * ev / BED));
    if (ev && ev > X / 2) warnings.push('Shear eccentricity is more than X/2, outside the range of the PCI eccentricity factor.');
    let shape = null;
    if (isFinite(BED)) {
      const Vco3 = 16.5 * lam * rt * Math.pow(BED, 1.33);
      const CX3 = nx === 1 ? 1 : Math.min(nx, 0.85 + X / (3 * BED));
      add('V', 'Vc3', 'Front edge breakout', Vco3 * CX3 * Ch3 * Cev3 * Cvcr, i.phiC, 'Vc3 = Vco3 · CX3 · Ch3 · Cev3 · Cvcr',
        `${k(Vco3)} × ${f(CX3)} × ${f(Ch3)} × ${f(Cev3)} × ${f(Cvcr)}`,
        [['BED = de3 + Y', f(BED) + ' in.'], ['Vco3 = 16.5λ√f′c·BED^1.33', k(Vco3) + ' kip'], ['CX3', f(CX3)], ['Ch3', f(Ch3)], ['Cev3', f(Cev3)], ['Cvcr', f(Cvcr)]]);
      [0, 1].forEach(a => {
        if (!isFinite(de[a])) return;
        const SED = de[a] + X, r = SED / BED;
        const mid = r > 0.2 && r <= 3, trans = r > 3 && de[a] / BED <= 2.5;
        if (!mid && !trans) return;
        const Cc3 = trans ? 1 : Math.min(1, 0.7 * Math.cbrt(r));
        add('V', 'Vcc' + (a + 1), `Corner breakout at de${a + 1}`, Vco3 * Ch3 * Cc3 * Cev3 * Cvcr, i.phiC, 'Vc3 = Vco3 · Ch3 · Cc3 · Cev3 · Cvcr',
          `${k(Vco3)} × ${f(Ch3)} × ${f(Cc3)} × ${f(Cev3)} × ${f(Cvcr)}`,
          [['SED/BED', f(r)], ['Cc3 = 0.7·∛(SED/BED)', f(Cc3)], ['Ch3', f(Ch3)], ['Cev3', f(Cev3)], ['Cvcr', f(Cvcr)]], trans ? 'Transition range: Cc3 = 1.0.' : '');
      });
    }
    const side = [0, 1].map(a => isFinite(de[a]) && (de[a] + X) / BED <= 0.2);
    [0, 1].forEach(a => {
      if (!side[a]) return;
      const e = de[a], both = side[0] && side[1], even = both && Math.abs(de[0] - de[1]) <= 0.1 * Math.max(de[0], de[1]);
      const ns = both && ny === 1 ? 2 : 1;
      const CX1 = nx === 1 ? 1 : even && ny > 1 ? nx : Math.min(nx, Math.max(1, nx * sx / (2.5 * e) + 2 - ns));
      const CY1 = ny === 1 ? 1 : Math.min(ny, Math.pow(ny * Y, 0.25) / (0.6 * e) + 0.15);
      const Cev1 = Math.max(0, 1 - ev / (4 * e)), Vco1 = 87 * lam * rt * Math.pow(e, 1.33) * Math.pow(d, 0.75);
      add('V', 'Vc1' + (a + 1), `Side edge breakout at de${a + 1}`, Vco1 * CX1 * CY1 * Cev1 * Cvcr, i.phiC, 'Vc1 = Vco1 · CX1 · CY1 · Cev1 · Cvcr',
        `${k(Vco1)} × ${f(CX1)} × ${f(CY1)} × ${f(Cev1)} × ${f(Cvcr)}`,
        [['Vco1 = 87λ√f′c·de^1.33·do^0.75', k(Vco1) + ' kip'], ['CX1', f(CX1)], ['CY1', f(CY1)], ['Cev1', f(Cev1)], ['Cvcr', f(Cvcr)]]);
    });

    const slim = hef / d, lim = lam < 1 ? 7.4 : 4.5;
    if (slim <= lim) {
      const yd = Math.min(20, sy / d), py = ny === 1 ? 1 : Math.sqrt(yd * d) / (4 * d);
      const raw = 215 * lam * py * n * rt * Math.pow(d, 1.5) * Math.sqrt(hef), cap = n * Ase * fut;
      add('V', 'Vcp', 'Pryout', Math.min(raw, cap), i.phiP, 'Vcp = 215 · λ · ψy · n · √f′c · do^1.5 · hef^0.5 ≤ n·Ase·fut',
        `215 × ${f(lam)} × ${f(py)} × ${n} × ${f(rt, 1)} × ${f(Math.pow(d, 1.5), 3)} × ${f(Math.sqrt(hef))}`,
        [['hef/do', f(slim)], ['ψy = √y/(4do)', f(py)], ...(raw > cap ? [['Limited by', 'steel']] : [])]);
    }

    /* ---------- Governing and interaction ---------- */
    const low = g => states.filter(s => s.g === g).reduce((a, b) => b.design < a.design ? b : a);
    const N = low('N'), V = low('V'), rn = i.Nu / N.design, rv = i.Vu / V.design;
    const p53 = Math.pow(rn, 5 / 3) + Math.pow(rv, 5 / 3);
    const tri = rv <= 0.2 ? Math.max(rn, rv) : rn <= 0.2 ? Math.max(rn, rv) : Math.max(rn, rv, (rn + rv) / 1.2);
    return { errors, warnings, states, N, V, rn, rv, p53, tri, hef, hb, X, Y, n, BED, Ase, Abrg, slim, fcUsed: fc };
  }
  root.PCI = { STUDS, calc };
  if (typeof module !== 'undefined') module.exports = root.PCI;
})(typeof window !== 'undefined' ? window : globalThis);
