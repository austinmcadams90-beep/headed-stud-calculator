/* Live 3D view. Concrete is x (to de2), z (toward the front edge, the shear direction), y up. Plate on the top face. */
(function () {
  'use strict';
  function Viewer(box) {
    let gl;
    try { gl = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { return null; }
    const cam = new THREE.PerspectiveCamera(32, 1, 0.5, 3000), scene = new THREE.Scene();
    gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    const cv = gl.domElement; box.prepend(cv); cv.tabIndex = 0;
    cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', '3D view of the stud group in concrete. Drag or use the arrow keys to rotate.');
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8577, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 2.4); sun.position.set(-3, 6, 4); scene.add(sun);
    let grp = new THREE.Group(); scene.add(grp);
    let az = 0.7, el = 0.5, dist = 60, zoom = 1, target = new THREE.Vector3(), queued = false, last = null, fitR = 20, dims = [];
    const draw = () => { queued = false;
      const r = dist / zoom;
      cam.position.set(target.x + r * Math.cos(el) * Math.sin(az), target.y + r * Math.sin(el), target.z + r * Math.cos(el) * Math.cos(az));
      cam.up.set(0, 1, 0); cam.lookAt(target); const look = cam.position.clone().sub(target).normalize();
      for (const d of dims) { const on = Math.abs(look.dot(d.u)) < .93; d.parts.forEach(q => q.visible = on); }
      gl.render(scene, cam); };
    const ask = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };
    const size = () => { const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
      gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); fit(); ask(); };
    const fit = () => { const t = Math.tan(cam.fov * Math.PI / 360); dist = fitR / Math.sin(Math.atan(t * Math.min(1, cam.aspect))) * 1.08; };
    const watch = new ResizeObserver(size); watch.observe(box);

    // pointer: one finger or mouse rotates, wheel or pinch zooms
    const pts = new Map(); let pinch = 0;
    cv.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); cv.setPointerCapture(e.pointerId); pinch = 0; });
    cv.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1) { az -= dx * 0.008; el = Math.max(-1.5, Math.min(1.55, el + dy * 0.008)); }
      else { const [a, b] = [...pts.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom = Math.max(.4, Math.min(5, zoom * g / pinch)); pinch = g; }
      ask(); });
    const up = e => { pts.delete(e.pointerId); pinch = 0; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => { e.preventDefault(); zoom = Math.max(.4, Math.min(5, zoom * Math.exp(-e.deltaY * 0.0012))); ask(); }, { passive: false });
    cv.addEventListener('keydown', e => { const m = { ArrowLeft: [-.12, 0], ArrowRight: [.12, 0], ArrowUp: [0, .1], ArrowDown: [0, -.1] }[e.key];
      if (m) { az += m[0]; el = Math.max(-1.5, Math.min(1.55, el + m[1])); e.preventDefault(); ask(); }
      else if (e.key === '+' || e.key === '=') { zoom = Math.min(5, zoom * 1.15); ask(); } else if (e.key === '-') { zoom = Math.max(.4, zoom / 1.15); ask(); } });

    const mat = (c, o = 1, extra) => new THREE.MeshStandardMaterial({ color: c, roughness: .7, metalness: 0, transparent: o < 1, opacity: o, depthWrite: o >= 1, side: o < 1 ? THREE.DoubleSide : THREE.FrontSide, ...extra });
    const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); grp.add(o); return o; };
    const line = (pts, c, dashed) => { const g = new THREE.BufferGeometry().setFromPoints(pts.map(p => new THREE.Vector3(...p)));
      const l = new THREE.Line(g, dashed ? new THREE.LineDashedMaterial({ color: c, dashSize: .5, gapSize: .35 }) : new THREE.LineBasicMaterial({ color: c }));
      if (dashed) l.computeLineDistances(); grp.add(l); return l; };
    const label = (txt, x, y, z, bg, s) => { const c = document.createElement('canvas'), q = c.getContext('2d'), F = '600 44px "Barlow Semi Condensed","Arial Narrow",Arial,sans-serif';
      q.font = F; const w = Math.ceil(q.measureText(txt).width) + 32; c.width = w; c.height = 64; q.font = F;
      q.fillStyle = bg; q.beginPath(); q.roundRect ? q.roundRect(0, 0, w, 64, 12) : q.rect(0, 0, w, 64); q.fill();
      q.fillStyle = '#fff'; q.textBaseline = 'middle'; q.fillText(txt, 16, 34);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false })); o.position.set(x, y, z); o.scale.set(s * w / 64, s, 1); o.renderOrder = 9; grp.add(o); };
    // Skin a list of rectangular rings (each 4 points) into a solid.
    const loft = (rings, color, op) => { const v = [], quad = (a, b, c, d) => v.push(...a, ...b, ...c, ...a, ...c, ...d);
      for (let i = 1; i < rings.length; i++) for (let j = 0; j < 4; j++) quad(rings[i - 1][j], rings[i - 1][(j + 1) % 4], rings[i][(j + 1) % 4], rings[i][j]);
      quad(...rings[0]); quad(...rings[rings.length - 1]);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
      mesh(g, mat(color, op, { polygonOffset: true, polygonOffsetFactor: -1 }));
      for (const r of [rings[0], rings[rings.length - 1]]) line([...r, r[0]], color);
      for (let j = 0; j < 4; j++) line(rings.map(r => r[j]), color); };
    const arrow = (from, dir, len, color, r) => { const D = new THREE.Vector3(...dir), A = new THREE.Vector3(...from), Q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D), m = mat(color);
      const a = mesh(new THREE.CylinderGeometry(r, r, len * .7, 16), m); a.quaternion.copy(Q); a.position.copy(A).addScaledVector(D, len * .35);
      const b = mesh(new THREE.ConeGeometry(r * 2.6, len * .3, 20), m); b.quaternion.copy(Q); b.position.copy(A).addScaledVector(D, len * .85); };
    const clusters = (v, gap) => v.reduce((a, x) => { const c = a[a.length - 1]; if (c && x - c[1] <= gap + 1e-9) c[1] = x; else a.push([x, x]); return a; }, []);

    // One dimension: extension lines from the measured points p, a line offset by `off`, and a slash tick at each point.
    // openAt = 'start' or 'end' marks a side where the concrete carries on: dashed, with no tick there.
    function dim(p, off, text, o) {
      const g = new THREE.Group(), V = q => new THREE.Vector3(...q), O = V(off), v = O.clone().normalize(), P = p.map(V), Q = P.map(q => q.clone().add(O));
      const u = Q[Q.length - 1].clone().sub(Q[0]).normalize(), w = new THREE.Vector3().crossVectors(u, v); if (w.x + w.y + w.z < 0) w.negate();
      const m = new THREE.MeshBasicMaterial({ color: o.col, depthTest: false, transparent: true });
      const rod = (a, b, t) => { const d = b.clone().sub(a), c = new THREE.Mesh(new THREE.CylinderGeometry(t, t, d.length(), 6), m);
        c.position.copy(a).addScaledVector(d, .5); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); c.renderOrder = 7; g.add(c); };
      const t = o.big * .0014, last = Q.length - 1;
      if (o.openAt) { const n = 9, d = Q[last].clone().sub(Q[0]); for (let k = 0; k < n; k++) rod(Q[0].clone().addScaledVector(d, k / n), Q[0].clone().addScaledVector(d, (k + .55) / n), t); }
      else rod(Q[0], Q[last], t);
      const slash = u.clone().add(v).add(w).normalize().multiplyScalar(o.big * .015);
      Q.forEach((q, k) => { if ((o.openAt === 'start' && !k) || (o.openAt === 'end' && k === last)) return;
        rod(P[k], q.clone().addScaledVector(v, o.big * .012), t * .6); rod(q.clone().sub(slash), q.clone().add(slash), t * 2.4); });
      grp.add(g); const n0 = grp.children.length, c = Q[0].clone().lerp(Q[last], .5).addScaledVector(v, o.big * (o.tier || .04));
      label(text, c.x, c.y + (o.lift || 0), c.z, '#2b2820', o.s * 1.12);
      dims.push({ u, parts: [g, grp.children[n0]] });
    }
    function drawDims(i, r, b) {
      const { X, Y, hef } = r, n = v => String(+(+v).toFixed(3)), y = .03, k = b.big * .055, o = { col: b.col, big: b.big, s: b.s };
      const edge = (v, t) => t + (isFinite(v) ? ' = ' + n(v) + '"' : ', no edge');
      const lines = (c, sp, T) => Array.from({ length: c }, (_, a) => -T / 2 + a * sp), gap = (c, sp, t) => t + ' = ' + (c > 2 ? (c - 1) + ' @ ' : '') + n(sp) + '"';
      // Across the shear: behind the back edge
      const za = -Y / 2, bk = [0, 0, b.z0 - za - k], X_ = (...v) => v.map(x => [x, y, za]), run = (pts, off, t, e) => dim(pts, off, t, { ...o, ...e });
      run(X_(b.x0, -X / 2), bk, edge(i.de1, 'de1'), { openAt: isFinite(i.de1) ? '' : 'start' });
      if (i.nx > 1) run(X_(...lines(i.nx, i.sx, X)), bk, gap(i.nx, i.sx, 'sx'), { tier: .095, lift: b.s * .6 });
      run(X_(X / 2, b.x1), bk, edge(i.de2, 'de2'), { openAt: isFinite(i.de2) ? '' : 'end' });
      // Along the shear: outside the left side
      const xa = -X / 2, lf = [b.x0 - xa - k, 0, 0], Z_ = (...v) => v.map(z => [xa, y, z]);
      run(Z_(b.z0, -Y / 2), lf, edge(i.de4, 'de4'), { openAt: isFinite(i.de4) ? '' : 'start' });
      if (i.ny > 1) run(Z_(...lines(i.ny, i.sy, Y)), lf, gap(i.ny, i.sy, 'sy'), { tier: .095, lift: b.s * .6 });
      run(Z_(Y / 2, b.z1), lf, edge(i.de3, 'de3'), { openAt: isFinite(i.de3) ? '' : 'end' });
      // Vertical: member thickness at the right corner, embedment beside the front right stud
      run([[b.x1, 0, b.z0], [b.x1, -b.H, b.z0]], [k, 0, 0], 'h = ' + n(i.h) + '"' + (b.cut ? ' (cut)' : ''), { openAt: b.cut ? 'end' : '', tier: .06 });
      run([[X / 2, 0, Y / 2], [X / 2, -hef, Y / 2]], [Math.max(i.D, b.big * .04), 0, 0], 'hef = ' + hef.toFixed(2) + '"', { tier: .07 });
    }

    function update(i, r, opt) {
      dims = [];
      last = [i, r, opt];
      grp.traverse(o => { o.geometry && o.geometry.dispose(); if (o.material) { o.material.map && o.material.map.dispose(); o.material.dispose(); } });
      scene.remove(grp); grp = new THREE.Group(); scene.add(grp);
      const { X, Y, hef } = r, isN = r.N.id, isV = r.V.id;
      const pad = Math.max(1.5 * hef + 2, 5), e = [i.de1, i.de2, i.de3, i.de4], ext = e.map(v => isFinite(v) ? v : Math.min(pad, 60));
      const x0 = -X / 2 - ext[0], x1 = X / 2 + ext[1], z1 = Y / 2 + ext[2], z0 = -Y / 2 - ext[3];
      const W = x1 - x0, L = z1 - z0, H = Math.min(i.h, Math.max(1.6 * hef, .6 * Math.max(W, L))), cut = H < i.h;
      const big = Math.hypot(W, L, H), s = big * .036;
      fitR = big * (opt.dims ? .56 : .5); target.set((x0 + x1) / 2, -H / 2 + big * .01, (z0 + z1) / 2); fit();

      const C = [[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]], B = C.map(p => [p[0], -H, p[2]]);
      const block = mesh(new THREE.BoxGeometry(W, H, L), mat(0xb9b2a3, .3, { side: THREE.FrontSide }), (x0 + x1) / 2, -H / 2, (z0 + z1) / 2); block.renderOrder = 3;
      mesh(new THREE.PlaneGeometry(W, L), mat(0xa49c8b, .35), (x0 + x1) / 2, -H, (z0 + z1) / 2).rotation.x = -Math.PI / 2;
      // Real edges are solid; edges where the concrete carries on are dashed.
      const real = e.map(isFinite), sides = [[3, 0, 0], [1, 2, 1], [2, 3, 2], [0, 1, 3]];
      const ink = opt.dark ? 0xd8d2c4 : 0x4d483d;
      for (const [a, b, q] of sides) { line([C[a], C[b]], ink, !real[q]); line([B[a], B[b]], ink, !real[q] || cut); }
      const vert = [[0, 3], [3, 1], [1, 2], [2, 0]];
      C.forEach((p, a) => line([p, B[a]], ink, !(real[vert[a][0]] && real[vert[a][1]])));

      // Studs and plate
      const steel = mat(0x596775, 1, { metalness: .55, roughness: .35 }), headM = mat(0x3d4955, 1, { metalness: .55, roughness: .35 });
      const xs = [], zs = []; for (let a = 0; a < i.nx; a++) xs.push(-X / 2 + a * (i.nx > 1 ? i.sx : 0)); for (let a = 0; a < i.ny; a++) zs.push(-Y / 2 + a * (i.ny > 1 ? i.sy : 0));
      const top = i.flush ? -i.tp : 0, sh = hef + top, gS = new THREE.CylinderGeometry(i.d / 2, i.d / 2, sh, 24), gH = new THREE.CylinderGeometry(i.D / 2, i.D / 2, i.th, 28);
      const N = xs.length * zs.length, IS = new THREE.InstancedMesh(gS, steel, N), IH = new THREE.InstancedMesh(gH, headM, N), M = new THREE.Matrix4(); let q = 0;
      for (const x of xs) for (const z of zs) { IS.setMatrixAt(q, M.makeTranslation(x, top - sh / 2, z)); IH.setMatrixAt(q++, M.makeTranslation(x, -hef - i.th / 2, z)); }
      grp.add(IS, IH);
      const over = a => Math.min(Math.max(1, 1.5 * i.d), ext[a]), p = [0, 1, 2, 3].map(over), tp = Math.max(i.tp, .05);
      const pl = mesh(new THREE.BoxGeometry(X + p[0] + p[1], tp, Y + p[2] + p[3]), mat(0x6f7f8e, .72, { metalness: .4, roughness: .45, side: THREE.FrontSide }), (p[1] - p[0]) / 2, i.flush ? -tp / 2 + .01 : tp / 2, (p[2] - p[3]) / 2); pl.renderOrder = 4;

      // Tension breakout: 1.5 : 1 surface from each cluster of heads, clipped at real edges
      const blue = 0x1257d6, red = 0xd8361b;
      if (opt.cone) { const hb = r.hb, gx = clusters(xs, 3 * hb), gz = clusters(zs, 3 * hb);
        gx.forEach((cx, a) => gz.forEach((cz, b) => {
          const lim = [a ? 1e9 : i.de1, a < gx.length - 1 ? 1e9 : i.de2, b < gz.length - 1 ? 1e9 : i.de3, b ? 1e9 : i.de4];
          const lv = [...new Set([hb, 0, ...lim.filter(v => v < 1.5 * hb).map(v => hb - v / 1.5)])].sort((m, n) => n - m);
          loft(lv.map(d => { const o = lim.map(v => Math.min(v, 1.5 * (hb - d))); return [[cx[0] - o[0], -d, cz[0] - o[3]], [cx[1] + o[1], -d, cz[0] - o[3]], [cx[1] + o[1], -d, cz[1] + o[2]], [cx[0] - o[0], -d, cz[1] + o[2]]]; }), blue, isN === 'Ncb' ? .34 : .16); })); }
      // Shear breakout toward the front edge or the side edge
      if (opt.wedge) { const op = /^Vc[13c]/.test(isV) ? .38 : .18;
        const sideRun = /^Vc1/.test(isV) ? +isV.slice(-1) - 1 : -1;
        if (sideRun >= 0) { const sg = sideRun ? 1 : -1, d0 = i['de' + (sideRun + 1)], xe = sg * X / 2;
          const T = [...new Set([0, 1, ...[i.de3, i.de4, i.h].map(v => v / (1.5 * d0)).filter(t => t < 1)])].sort((a, b) => a - b);
          loft(T.map(t => { const x = xe + sg * t * d0, g = 1.5 * t * d0, dn = Math.min(g, H), zb = -Y / 2 - Math.min(g, ext[3]), zf = Y / 2 + Math.min(g, ext[2]); return [[x, .02, zb], [x, .02, zf], [x, -dn, zf], [x, -dn, zb]]; }), red, op);
        } else if (isFinite(i.de3)) { const BED = r.BED;
          const T = [...new Set([0, 1, ...[i.de1, i.de2, i.h].map(v => v / (1.5 * BED)).filter(t => t < 1)])].sort((a, b) => a - b);
          loft(T.map(t => { const z = -Y / 2 + t * BED, g = 1.5 * t * BED, dn = Math.min(g, H), a = -X / 2 - Math.min(g, ext[0]), b = X / 2 + Math.min(g, ext[1]); return [[a, .02, z], [b, .02, z], [b, -dn, z], [a, -dn, z]]; }), red, op); } }

      // Loads at their eccentric positions
      const al = big * .2, rad = big * .0075, y0 = i.flush ? .05 : tp;
      if (opt.loads) { arrow([i.ex, y0, i.ey], [0, 1, 0], al, blue, rad); label(i.Nu ? `Nu ${+i.Nu.toFixed(2)} kip` : 'Tension', i.ex, y0 + al + s, i.ey, '#1257d6', s);
        const zz = Y / 2 + p[2]; arrow([i.ev, y0 + rad * 2.6, zz], [0, 0, 1], al, red, rad); label(i.Vu ? `Vu ${+i.Vu.toFixed(2)} kip` : 'Shear', i.ev, y0 + s * 1.7, zz + al * 1.1, '#d8361b', s); }
      if (opt.dims) drawDims(i, r, { x0, x1, z0, z1, H, cut, big, s, col: opt.dark ? 0xffcf1a : 0x2b2820 });
      ask();
    }
    const views = { iso: [.7, .5], top: [0, 1.55], front: [0, .34], side: [Math.PI / 2, .34] };
    return { update, view(n) { [az, el] = views[n]; zoom = 1; ask(); }, redraw() { last && update(...last); } };
  }
  window.StudViewer = Viewer;
})();
