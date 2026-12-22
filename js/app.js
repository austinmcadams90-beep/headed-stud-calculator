{
  const $ = id => document.getElementById(id), num = id => $(id).value.trim() === '' ? NaN : +$(id).value;
  const EDGES = [['de1', 'Left side, de1', 6, false], ['de2', 'Right side, de2', 10, true], ['de3', 'Front, de3', 8, false], ['de4', 'Back, de4', 12, true]];
  $('edges').innerHTML = EDGES.map(([id, n, v, far]) => `<div class="f"><label for="${id}">${n} (in.)</label><input type="number" id="${id}" value="${v}" step="any" min="0"><label class="c" for="${id}far"><input type="checkbox" id="${id}far"${far ? ' checked' : ''}>No edge</label></div>`).join('');
  const NUMS = ['L', 'nx', 'ny', 'sx', 'sy', 'tp', 'fc', 'h', 'Nu', 'Vu', 'ex', 'ey', 'ev', 'D', 'th', 'burn', 'fut', 'phiNs', 'phiVs', 'phiC', 'phiP'], CHK = ['flush', 'cracked', 'supp', 'inter', 'seismic'];
  const view = window.THREE && StudViewer($('view')), layers = { cone: true, wedge: true, dims: true, loads: true };
  if (!view) $('view').insertAdjacentHTML('afterbegin', '<p style="padding:20px">The 3D view needs WebGL, which is not available in this browser. The calculations still work.</p>');
  const x2 = v => v.toFixed(2), x1 = v => v.toFixed(1);
  let last = null;

  const read = () => { const i = {}; NUMS.forEach(n => i[n] = num(n)); CHK.forEach(n => i[n] = $(n).checked);
    i.d = +$('d').value; i.lambda = +$('lambda').value; i.edgeBar = $('edgeBar').value; i.curve = $('curve').value;
    EDGES.forEach(([e]) => i[e] = $(e + 'far').checked ? Infinity : num(e)); return i; };
  const studProps = () => { const s = PCI.STUDS[$('d').value]; $('D').value = s.D; $('th').value = s.th; $('burn').value = s.burn; $('fut').value = s.fut; };
  const isDark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches; };
  const verdict = (i, r) => { const u = { p53: r.p53, tri: r.tri, both: Math.max(r.p53, r.tri) }[i.curve]; return { u, ok: u <= 1.0000001 }; };

  function chart(i, r) { const s = $('chart'), W = s.clientWidth, H = 340; if (!W) return;
    const m = Math.max(1.15, r.rn * 1.12, r.rv * 1.12), L = 46, B = 46, w = W - L - 14, h = H - B - 12, X = v => L + v / m * w, Y = v => 12 + h - v / m * h;
    const P = a => a.map((p, q) => (q ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('');
    const c = Array.from({ length: 61 }, (_, q) => { const t = q / 60; return [t, Math.pow(1 - Math.pow(t, 5 / 3), .6)]; }), t = [[0, 1], [.2, 1], [1, .2], [1, 0]];
    const { ok } = verdict(i, r), step = m > 6 ? Math.ceil(m / 6) : m > 3 ? 1 : m > 1.6 ? .5 : .25, tk = []; for (let v = 0; v <= m; v += step) tk.push(+v.toFixed(2));
    const op = n => i.curve === 'both' || i.curve === n ? 1 : .3, fmt = v => step < .5 ? v.toFixed(2) : String(v);
    s.setAttribute('viewBox', `0 0 ${W} ${H}`);
    s.innerHTML = `<g font-size="13" fill="var(--soft)">${tk.map(v => `<path d="M${X(v)} 12V${12 + h}M${L} ${Y(v)}H${L + w}" stroke="var(--line)"/><text x="${X(v)}" y="${12 + h + 17}" text-anchor="middle">${fmt(v)}</text><text x="${L - 7}" y="${Y(v) + 4}" text-anchor="end">${fmt(v)}</text>`).join('')}
<text x="${L + w / 2}" y="${H - 7}" text-anchor="middle">Shear ratio, Vu / φVn</text><text transform="translate(12 ${12 + h / 2}) rotate(-90)" text-anchor="middle">Tension ratio, Nu / φNn</text></g>
<path d="${P(c)}L${X(0)} ${Y(0)}Z" fill="var(--t)" opacity=".1"/><path d="${P(c)}" fill="none" stroke="var(--t)" stroke-width="3" opacity="${op('p53')}"/><path d="${P(t)}" fill="none" stroke="var(--v)" stroke-width="3" opacity="${op('tri')}"/>
<path d="M${X(0)} ${Y(0)}L${X(r.rv)} ${Y(r.rn)}" stroke="var(--ink)" stroke-dasharray="4 4"/><circle cx="${X(r.rv)}" cy="${Y(r.rn)}" r="8" fill="var(${ok ? '--ok' : '--v'})" stroke="var(--bg)" stroke-width="2"/>
<g font-size="14" font-weight="600"><text x="${X(.06)}" y="${Y(.16)}" fill="var(--t)">5/3 curve</text><text x="${X(.06)}" y="${Y(.07)}" fill="var(--v)">Trilinear</text></g>`; }

  function run() {
    const i = read(), r = PCI.calc(i); last = [i, r];
    EDGES.forEach(([e]) => $(e).disabled = $(e + 'far').checked);
    $('sx').disabled = i.nx === 1; $('sy').disabled = i.ny === 1; $('barbox').hidden = !i.cracked; $('curvebox').hidden = !i.inter;
    $('warn').innerHTML = r.errors.concat(r.warnings).map(t => `<p>${t}</p>`).join('');
    const bad = r.errors.length > 0; $('res').hidden = bad; $('res').style.display = bad ? 'none' : '';
    if (bad) { $('sum').innerHTML = `<p style="grid-column:1/-1"><b class="fail">No result.</b> ${r.errors[0]}</p>`; return; }
    const v = verdict(i, r), okN = r.rn <= 1, okV = r.rv <= 1, w = (ok, a, b) => `<span class="${ok ? 'pass' : 'fail'}">${ok ? a : b}</span>`;
    $('sum').innerHTML = `<div><p>Tension φNn</p><p class="big">${x1(r.N.design)} kip</p><p>${r.N.name}</p></div><div><p>Shear φVn</p><p class="big">${x1(r.V.design)} kip</p><p>${r.V.name}</p></div>` +
      (i.inter ? `<div><p>Interaction</p><p class="big">${w(v.ok, 'OK', 'Fails')} ${x2(v.u)}</p><p>Limit 1.00</p></div>` : `<div><p>Separate checks</p><p class="big">${w(okN && okV, 'OK', 'Fails')} ${x2(Math.max(r.rn, r.rv))}</p><p>Interaction is off</p></div>`);
    const block = (g, name, c, U) => { const L = r.states.filter(s => s.g === g).sort((a, b) => a.design - b.design), lo = L[0].design;
      return `<div class="mode" style="--c:var(${c})"><h3>${name}</h3>${L.map((s, q) => `<div class="st"><div class="r"><span><b>${s.name}</b>${q ? '' : '<span class="gov">Governs</span>'}</span><span class="n">${x1(s.design)} kip</span></div><div class="bar" title="Demand over capacity"><i style="width:${Math.min(100, U / s.design * 100)}%"></i></div><p>${s.eq}</p><p>= ${s.sub} = ${x1(s.nominal)} kip, φ = ${x2(s.phi)}, uses ${(U / s.design * 100).toFixed(0)}%</p><p class="m">${s.factors.map(q => q[0] + ': ' + q[1]).join(' &nbsp; ')}</p>${s.note ? `<p class="m">${s.note}</p>` : ''}</div>`).join('')}</div>`; };
    $('states').innerHTML = block('N', 'Tension', '--t', i.Nu) + block('V', 'Shear', '--v', i.Vu);
    $('ibox').hidden = !i.inter; $('res').classList.toggle('solo', !i.inter);
    if (i.inter) { $('itext').innerHTML = `Nu/φNn = ${x2(r.rn)} and Vu/φVn = ${x2(r.rv)}.<br>5/3 curve: ${x2(r.rn)}<sup>5/3</sup> + ${x2(r.rv)}<sup>5/3</sup> = <b>${x2(r.p53)}</b>, ${w(r.p53 <= 1.0000001, 'OK', 'fails')}.<br>Trilinear: <b>${x2(r.tri)}</b>, ${w(r.tri <= 1.0000001, 'OK', 'fails')}.`; chart(i, r); }
    if (view) view.update(i, r, { ...layers, dark: isDark() });
  }

  const PRE = {
    wall: { d: .5, L: 6, nx: 2, ny: 2, sx: 4, sy: 4, tp: .5, de: [0, 0, 12, 0], fc: 5000, h: 8, Nu: 5, Vu: 8 },
    corner: { d: .75, L: 8, nx: 2, ny: 2, sx: 6, sy: 6, tp: .5, de: [4, 0, 6, 0], fc: 4000, h: 24, Nu: 8, Vu: 7 },
    column: { d: .5, L: 6, nx: 2, ny: 4, sx: 6, sy: 3, tp: .5, de: [6, 6, 0, 0], fc: 6000, h: 18, Nu: 4, Vu: 25 },
    field: { d: .625, L: 6, nx: 2, ny: 2, sx: 6, sy: 6, tp: .5, de: [0, 0, 0, 0], fc: 6000, h: 10, Nu: 15, Vu: 20 },
    short: { d: .75, L: 3, nx: 2, ny: 2, sx: 4, sy: 4, tp: .5, de: [0, 0, 0, 0], fc: 5000, h: 6, Nu: 4, Vu: 12 } };
  $('preset').addEventListener('change', e => { const p = PRE[e.target.value]; if (!p) return;
    for (const n in p) if (n !== 'de') $(n).value = p[n];
    EDGES.forEach(([id], q) => { $(id + 'far').checked = !p.de[q]; if (p.de[q]) $(id).value = p.de[q]; });
    ['ex', 'ey', 'ev'].forEach(n => $(n).value = 0); studProps(); run(); if (view) view.view('iso'); });
  $('d').addEventListener('change', studProps);
  $('supp').addEventListener('change', () => { $('phiC').value = $('supp').checked ? .75 : .7; });
  $('form').addEventListener('input', run); $('form').addEventListener('change', run); $('form').addEventListener('submit', e => e.preventDefault());
  $('views').addEventListener('click', e => { const v = e.target.dataset.v; if (v && view) view.view(v); });
  $('layers').addEventListener('click', e => { const l = e.target.dataset.l; if (!l) return; layers[l] = !layers[l]; e.target.setAttribute('aria-pressed', layers[l]); run(); });
  $('copy').addEventListener('click', async e => { const [i, r] = last, E = v => isFinite(v) ? v + ' in.' : 'no edge', b = e.currentTarget;
    const T = ['HEADED STUD GROUP CALCULATION (PCI Design Handbook Section 6.5 method)', `Studs: ${i.nx} x ${i.ny}, ${PCI.STUDS[i.d].name} in. dia x ${i.L} in., spacing ${i.nx > 1 ? i.sx : '-'} x ${i.ny > 1 ? i.sy : '-'} in., hef = ${x2(r.hef)} in., fut = ${i.fut} ksi`,
      `Head ${i.D} x ${i.th} in., burnoff ${i.burn} in., plate ${i.tp} in. ${i.flush ? 'flush' : 'on surface'}`, `Concrete: f'c = ${i.fc} psi, lambda = ${i.lambda}, h = ${i.h} in., ${i.cracked ? 'cracked' : 'uncracked'}, supplementary reinforcement ${i.supp ? 'present' : 'not present'}${i.seismic ? ', 0.75 seismic factor' : ''}`,
      `Edges: de1 ${E(i.de1)}, de2 ${E(i.de2)}, de3 ${E(i.de3)}, de4 ${E(i.de4)}`, `Loads: Nu = ${i.Nu} kip (offset x ${i.ex}, y ${i.ey} in.), Vu = ${i.Vu} kip (offset ${i.ev} in.)`, '',
      ...['N', 'V'].flatMap(g => [g === 'N' ? 'TENSION' : 'SHEAR', ...r.states.filter(s => s.g === g).map(s => `${s.name}${s === r[g] ? ' (GOVERNS)' : ''}: ${s.eq} = ${s.sub} = ${x1(s.nominal)} kip; phi ${x2(s.phi)}; design ${x1(s.design)} kip\n   ${s.factors.map(q => q[0] + ': ' + q[1]).join('; ')}${s.note ? '\n   ' + s.note : ''}`), '']),
      `RATIOS: Nu/phiNn = ${x2(r.rn)}, Vu/phiVn = ${x2(r.rv)}`, ...(i.inter ? [`INTERACTION: 5/3 curve = ${x2(r.p53)}, trilinear = ${x2(r.tri)}, selected check = ${$('curve').selectedOptions[0].text}: ${verdict(i, r).ok ? 'OK' : 'FAILS'}`] : []), ...r.warnings.map(w => 'NOTE: ' + w), 'Verify against the 9th edition before use in design.'].join('\n');
    try { await navigator.clipboard.writeText(T); b.textContent = 'Copied'; } catch (_) { b.textContent = 'Copy blocked by browser'; } setTimeout(() => b.textContent = 'Copy calculation', 1800); });
  const sized = new ResizeObserver(() => { if (last && !last[1].errors.length && last[0].inter) chart(...last); }); sized.observe($('ibox'));
  const themed = new MutationObserver(run); themed.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change', run);

  // Keep the inputs when a new version loads, and on this device between visits.
  const KEY = 'stud-calc-v1', all = () => [...document.querySelectorAll('#form input,#form select')];
  const state = () => Object.fromEntries(all().map(e => [e.id, e.type === 'checkbox' ? e.checked : e.value]));
  const put = s => { if (s) all().forEach(e => { if (e.id in s) e.type === 'checkbox' ? e.checked = !!s[e.id] : e.value = s[e.id]; }); };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state())); } catch (_) {} };
  $('form').addEventListener('input', save); $('form').addEventListener('change', save); $('preset').addEventListener('change', save);
  try { put(JSON.parse(localStorage.getItem(KEY))); } catch (_) {}
  const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(state);
  run();
  if (hot && hot.ready) hot.ready(s => { if (s && s.d) { put(s); run(); } });
}
