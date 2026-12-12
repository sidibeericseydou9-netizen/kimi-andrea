/* Kimi : renard blanc à 9 queues, rendu cel-shading + lumière de contour, queues à physique */
function makeGlowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.3, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const GLOWTEX = makeGlowTexture();

const KimiShared = {
  uLight: { value: new THREE.Vector3(.4, .8, .5) },
  uTime: { value: 0 },
  uFog: { value: new THREE.Color(0x0a1230) },
  uFogD: { value: .028 }
};
const KIMI_VERT = `
attribute float aU;
varying vec3 vN; varying vec3 vV; varying vec3 vP; varying float vU; varying float vDepth;
void main(){
  vU = aU; vP = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const KIMI_FRAG = `
uniform vec3 uLight; uniform vec3 uBase; uniform vec3 uShade; uniform vec3 uRim;
uniform float uGlow; uniform float uTime; uniform vec3 uFog; uniform float uFogD; uniform float uTail; uniform float uSolid;
varying vec3 vN; varying vec3 vV; varying vec3 vP; varying float vU; varying float vDepth;
void main(){
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  float fr = pow(1.0 - max(dot(n, normalize(vV)), 0.0), 2.2);
  float sh = .82 + .18 * sin(uTime * 2.2 + vP.y * 9.0 + vP.z * 5.0);
  vec3 col; float a;
  if (uTail > .5) {
    float pulse = .5 + .5 * sin(uTime * 1.6 - vU * 6.0);
    vec3 tip = vec3(.62, .8, 1.0);
    col = mix(uBase, tip, smoothstep(.25, 1.0, vU));
    a = (.14 + fr * .95) * (.55 + .6 * vU);
    a += uGlow * (.22 + .3 * pulse) * (.35 + vU);
    col += tip * uGlow * .5;
  } else if (uSolid > .5) {
    float nl = length(uLight) > .01 ? dot(n, normalize(uLight)) * .5 + .5 : .6;
    col = mix(uShade, uBase, smoothstep(.25, .75, nl)) + vec3(.35, .5, .9) * fr * .5;
    a = .55 + fr * .6;
  } else {
    col = mix(uShade, uBase, fr * .7 + .3);
    a = .11 + fr * 1.05;
  }
  a *= sh;
  float f = 1.0 - exp(-uFogD * uFogD * vDepth * vDepth);
  a *= 1.0 - clamp(f, 0.0, 1.0);
  gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
}`;
function kimiMat(base, shade, rim, tail) {
  return new THREE.ShaderMaterial({
    uniforms: Object.assign({
      uBase: { value: new THREE.Color(base) }, uShade: { value: new THREE.Color(shade) },
      uRim: { value: new THREE.Color(rim) }, uGlow: { value: 0 }, uTail: { value: tail ? 1 : 0 }, uSolid: { value: 0 }
    }, KimiShared),
    vertexShader: KIMI_VERT, fragmentShader: KIMI_FRAG, side: tail ? THREE.DoubleSide : THREE.FrontSide,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
}

function createKimi(scene) {
  const V3 = THREE.Vector3;
  const mWhite = kimiMat(0xd6e4ff, 0x5f82d8, 0x9fc0ff);
  const mSilver = kimiMat(0xeaf1ff, 0x7f9fe8, 0x9fc0ff);
  const mDark = kimiMat(0x8fb0ff, 0x4f6fd0, 0x9fc0ff);
  const mEar = kimiMat(0xbdd0ff, 0x6f8fe0, 0x9fc0ff);
  const group = new THREE.Group();
  const add = (geo, mat, x, y, z, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); (parent || group).add(m); return m; };
  const sph = (sx, sy, sz, mat, x, y, z, parent) => { const m = add(new THREE.SphereGeometry(1, 18, 12), mat, x, y, z, parent); m.scale.set(sx, sy, sz); return m; };

  // ---------- corps : profil effilé, sculpté en loft ----------
  function loft(secs, seg, ring) {
    const curve = new THREE.CatmullRomCurve3(secs.map(s => s.p)), pos = [], idx = [];
    for (let i = 0; i <= seg; i++) {
      const u = i / seg, p = curve.getPoint(u), T = curve.getTangent(u).normalize();
      const f = u * (secs.length - 1), a = Math.min(secs.length - 2, Math.floor(f)); let w = f - a; w = w * w * (3 - 2 * w);
      const rx = secs[a].rx + (secs[a + 1].rx - secs[a].rx) * w, ry = secs[a].ry + (secs[a + 1].ry - secs[a].ry) * w;
      const B = new V3(1, 0, 0), Nn = new V3().crossVectors(B, T).normalize();
      for (let k = 0; k < ring; k++) { const th = (k / ring) * Math.PI * 2; pos.push(p.x + B.x * Math.cos(th) * rx + Nn.x * Math.sin(th) * ry, p.y + Nn.y * Math.sin(th) * ry, p.z + Nn.z * Math.sin(th) * ry); }
    }
    for (let i = 0; i < seg; i++) for (let k = 0; k < ring; k++) { const a = i * ring + k, b = i * ring + (k + 1) % ring, c = (i + 1) * ring + k, d = (i + 1) * ring + (k + 1) % ring; idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  const S = (y, z, rx, ry) => ({ p: new V3(0, y, z), rx, ry });
  const torso = new THREE.Mesh(loft([S(.78, -.7, .05, .07), S(.84, -.52, .2, .22), S(.85, -.15, .19, .22), S(.85, .2, .19, .25), S(.89, .48, .225, .3), S(1.0, .68, .15, .2), S(1.2, .8, .09, .14), S(1.3, .86, .07, .1)], 30, 16), mWhite);
  group.add(torso);
  // collerette de fourrure en V sur le poitrail
  for (let layer = 0; layer < 1; layer++) for (let k = -3; k <= 3; k++) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(.045 - layer * .008, .2 - layer * .05, 4), layer ? mWhite : mSilver);
    c.position.set(k * .042, .86 - Math.abs(k) * .012 - layer * .06, .64 + layer * .03 + .05 * (1 - Math.abs(k) / 5)); c.rotation.x = Math.PI - .28; c.rotation.z = k * .1; group.add(c);
  }
  // ---------- tête : crâne, museau pointu ----------
  const head = new THREE.Group(); head.position.set(0, 1.3, .92); head.rotation.x = .08; head.scale.setScalar(1.5); group.add(head);
  const H = (y, z, rx, ry) => ({ p: new V3(0, y, z), rx, ry });
  head.add(new THREE.Mesh(loft([H(0, -.16, .08, .09), H(0, -.1, .15, .15), H(0, .03, .185, .17), H(-.004, .15, .13, .125), H(-.03, .29, .07, .07), H(-.05, .42, .036, .036), H(-.055, .485, .01, .01)], 26, 14), mWhite));
  const nose = new THREE.Mesh(new THREE.SphereGeometry(.026, 10, 8), mDark); nose.position.set(0, -.052, .485); nose.scale.set(1.25, .9, 1); head.add(nose);
  const glowM = c => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide });
  [-1, 1].forEach(s => {
    // oreilles hautes et pointues
    const ear = new THREE.Mesh(new THREE.ConeGeometry(.1, .46, 4), mWhite); ear.scale.z = .45; ear.position.set(s * .115, .22, -.07); ear.rotation.set(-.15, 0, -s * .28); ear.userData.s = s; head.add(ear);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(.058, .35, 4), mEar); inner.scale.z = .4; inner.position.set(s * .115, .2, -.045); inner.rotation.set(-.15, 0, -s * .28); head.add(inner);
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(.02, .26, 4), mDark); tuft.position.set(s * .2, .45, -.09); tuft.rotation.set(-.2, 0, -s * .32); head.add(tuft);
    // joues en mèches
    for (let k = 0; k < 3; k++) {
      const ch = new THREE.Mesh(new THREE.ConeGeometry(.05, .22 - k * .03, 4), k % 2 ? mWhite : mSilver);
      ch.position.set(s * (.17 - k * .005), -.07 - k * .035, -.03 - k * .045); ch.rotation.set(-Math.PI / 2 - .35, 0, -s * .45); head.add(ch);
    }
    // yeux en amande, regard félin
    const eye = new THREE.Group(); eye.position.set(s * .105, .04, .145); eye.rotation.y = s * .45; eye.userData.eye = true; head.add(eye);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(.05, 12, 8), new THREE.MeshBasicMaterial({ color: 0xe6f2ff })); ball.scale.set(1.7, .72, .5); ball.rotation.z = s * .38; eye.add(ball);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(.017, 8, 6), new THREE.MeshBasicMaterial({ color: 0x0a1030 })); pupil.scale.set(.7, 1.3, .6); pupil.position.set(0, 0, .014); pupil.userData.pupil = true; eye.add(pupil);
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .03], 3));
    eye.add(new THREE.Points(eg, new THREE.PointsMaterial({ size: .26, map: GLOWTEX, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xa9d0ff, opacity: .7, fog: false })));
    // marques d'esprit lumineuses
    const m1 = new THREE.Mesh(new THREE.PlaneGeometry(.13, .012), glowM(0x86a8ff)); m1.position.set(s * .165, .04, .09); m1.rotation.set(0, s * 1.0, s * .3); head.add(m1);
    const m2 = new THREE.Mesh(new THREE.PlaneGeometry(.012, .1), glowM(0x86a8ff)); m2.position.set(s * .15, -.04, .12); m2.rotation.set(0, s * .8, s * .25); head.add(m2);
  });
  const crescent = new THREE.Mesh(new THREE.TorusGeometry(.04, .006, 6, 18, Math.PI), glowM(0xa9c8ff)); crescent.position.set(0, .115, .11); crescent.rotation.x = -.5; head.add(crescent);

  // ---------- pattes fines, hanches arrière pliées ----------
  const legs = [];
  const legGeo = (r1, r2, len) => { const g = new THREE.CylinderGeometry(r1, r2, len, 8); g.translate(0, -len / 2, 0); return g; };
  [[.13, .72, .46, 0, true], [-.13, .72, .46, 1, true], [.13, .72, -.4, 1, false], [-.13, .72, -.4, 0, false]].forEach(([x, y, z, ph, front]) => {
    const hip = new THREE.Group(); hip.position.set(x, y, z); group.add(hip);
    add(legGeo(front ? .06 : .075, .042, .38), mWhite, 0, 0, 0, hip);
    const knee = new THREE.Group(); knee.position.set(0, -.38, 0); hip.add(knee);
    add(legGeo(.04, .03, .36), front ? mWhite : mSilver, 0, 0, 0, knee);
    const paw = sph(.05, .035, .08, mDark, 0, -.355, .03, knee);
    for (let k = -1; k <= 1; k++) { const toe = new THREE.Mesh(new THREE.ConeGeometry(.012, .05, 4), mDark); toe.position.set(k * .02, -.36, .1); toe.rotation.x = Math.PI / 2; knee.add(toe); }
    if (!front) { const f = new THREE.Mesh(new THREE.ConeGeometry(.05, .2, 4), mWhite); f.position.set(0, -.05, -.06); f.rotation.x = -2.6; knee.add(f); }
    legs.push({ hip, knee, ph, front, hb: front ? 0 : -.35, kb: front ? .04 : .7 });
  });

  // pivot du buste : permet la pose assise (arrière-train au sol, poitrail relevé)
  const body = new THREE.Group(); body.position.set(0, .4, -.45); group.add(body);
  group.updateMatrixWorld(true);
  const hindHips = legs.filter(l => !l.front).map(l => l.hip);
  [...group.children].forEach(c => { if (c !== body && !hindHips.includes(c)) body.attach(c); });
  const torsoBase = torso.position.clone();
  legs.forEach(l => { l.by = l.hip.position.y; l.bz = l.hip.position.z; });

  // 9 queues : chaînes physiques
  const N = 12, R = 8, tails = [], order = [4, 3, 5, 2, 6, 1, 7, 0, 8];
  const tailGroup = new THREE.Group(); scene.add(tailGroup);
  for (let i = 0; i < 9; i++) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(N * R * 3), nor = new Float32Array(N * R * 3), au = new Float32Array(N * R), idx = [];
    for (let j = 0; j < N; j++) for (let k = 0; k < R; k++) au[j * R + k] = j / (N - 1);
    for (let j = 0; j < N - 1; j++) for (let k = 0; k < R; k++) {
      const a = j * R + k, b = j * R + (k + 1) % R, c = (j + 1) * R + k, d = (j + 1) * R + (k + 1) % R;
      idx.push(a, c, b, b, c, d);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('aU', new THREE.BufferAttribute(au, 1)); geo.setIndex(idx);
    const mat = kimiMat(0xdbe8ff, 0x8398cf, 0xa9c8ff, true);
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; tailGroup.add(mesh);
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const beads = new THREE.Points(bg, new THREE.PointsMaterial({ size: .42, map: GLOWTEX, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xbcd4ff, opacity: .5, fog: false }));
    beads.frustumCulled = false; tailGroup.add(beads);
    tails.push({ mesh, geo, mat, p: Array.from({ length: N }, () => new V3()), q: Array.from({ length: N }, () => new V3()),
      rest: Array.from({ length: N }, () => new V3()), ang: (i - 4) / 4, init: false, glow: 0, target: 0, rank: order.indexOf(i), beads });
  }

  // poussière de lumière qui remplit la silhouette (attachée à chaque partie du corps)
  function sparkles(parent, n, cx, cy, cz, rx, ry, rz, size, op) {
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      let x, y, z; do { x = Math.random() * 2 - 1; y = Math.random() * 2 - 1; z = Math.random() * 2 - 1; } while (x * x + y * y + z * z > 1);
      pos[i * 3] = cx + x * rx; pos[i * 3 + 1] = cy + y * ry; pos[i * 3 + 2] = cz + z * rz;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ size, map: GLOWTEX, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xcfe0ff, opacity: op, fog: false }));
    p.frustumCulled = false; parent.add(p); return p;
  }
  sparkles(torso, 300, 0, .88, .05, .2, .26, .75, .11, .75);
  const mHW = kimiMat(0xe8f0ff, 0x7f9fe8, 0x9fc0ff), mHS = kimiMat(0xf2f6ff, 0x8fb0f0, 0x9fc0ff), mHE = kimiMat(0xcfdcff, 0x7f9fe8, 0x9fc0ff);
  [mHW, mHS, mHE].forEach(m => { m.uniforms.uSolid.value = 1; });
  head.traverse(o => { if (o.isMesh) { if (o.material === mWhite) o.material = mHW; else if (o.material === mSilver) o.material = mHS; else if (o.material === mEar) o.material = mHE; } });
  sparkles(head, 28, 0, .02, -.08, .13, .12, .1, .07, .7);
  legs.forEach(l => { sparkles(l.hip, 26, 0, -.2, 0, .06, .24, .06, .08, .7); sparkles(l.knee, 22, 0, -.18, .02, .04, .2, .05, .07, .7); });

  // flammes d'esprit autour de Kimi
  const fl = new THREE.BufferGeometry(); fl.setAttribute('position', new THREE.BufferAttribute(new Float32Array(15), 3));
  const flames = new THREE.Points(fl, new THREE.PointsMaterial({ size: .5, map: GLOWTEX, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xbcd4ff }));
  flames.frustumCulled = false; scene.add(flames);

  const state = { sit: 0, sitT: 0, phase: 0, headY: 0, headX: 0, spread: 0, spreadT: 0, blink: 0, nextBlink: 2, lit: 0 };
  const tmp = new V3(), up = new V3(0, 1, 0), root = new V3(0, .9, -.55), hw = new V3(), qInv = new THREE.Quaternion();

  function restPose(t, spread) {
    tails.forEach(tl => {
      const a = tl.ang, yaw = a * (1.05 + spread * .5), pitch = .2 + .3 * (1 - Math.abs(a)) + spread * .5;
      const L = (1.8 + (1 - Math.abs(a)) * .4) * (1 + spread * .15);
      const d = new V3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
      const side = new V3(Math.cos(yaw), 0, Math.sin(yaw));
      for (let j = 0; j < N; j++) {
        const s = j / (N - 1);
        tl.rest[j].copy(root).addScaledVector(d, L * s).addScaledVector(up, .5 * L * s * s * (1 + spread * .4)).addScaledVector(side, a * .3 * L * s * s + Math.sin(s * 5 + tl.ang * 3) * .08 * L * s);
      }
    });
  }
  function stepTails(dt, t) {
    group.updateMatrixWorld(true);
    root.set(0, .9 - .42 * state.sit, -.55 - .3 * state.sit);
    restPose(t, state.spread);
    tails.forEach((tl, i) => {
      const w = tl.p, q = tl.q, segLen = [];
      for (let j = 0; j < N; j++) {
        tmp.copy(tl.rest[j]).applyMatrix4(group.matrixWorld);
        if (!tl.init) { w[j].copy(tmp); q[j].copy(tmp); }
        else if (j === 0) { q[0].copy(w[0]); w[0].copy(tmp); }
        else {
          const s = j / (N - 1), k = .32 - .22 * s;
          const vx = (w[j].x - q[j].x) * .9, vy = (w[j].y - q[j].y) * .9, vz = (w[j].z - q[j].z) * .9;
          q[j].copy(w[j]);
          w[j].x += vx + (tmp.x - w[j].x) * k + Math.sin(t * 1.3 + i + j * .5) * .006 * s;
          w[j].y += vy + (tmp.y - w[j].y) * k + Math.sin(t * 1.7 + i * 2 + j * .4) * .008 * s;
          w[j].z += vz + (tmp.z - w[j].z) * k + Math.cos(t * 1.1 + i + j * .6) * .006 * s;
        }
      }
      tl.init = true;
      for (let it = 0; it < 2; it++) for (let j = 1; j < N; j++) {
        const L = tl.rest[j].distanceTo(tl.rest[j - 1]);
        tmp.copy(w[j]).sub(w[j - 1]); const len = tmp.length() || 1e-4;
        w[j].copy(w[j - 1]).addScaledVector(tmp, L / len);
      }
      // maillage
      const pos = tl.geo.attributes.position.array, nor = tl.geo.attributes.normal.array;
      const T = new V3(), B = new V3(), Nn = new V3();
      for (let j = 0; j < N; j++) {
        T.copy(w[Math.min(j + 1, N - 1)]).sub(w[Math.max(j - 1, 0)]).normalize();
        B.crossVectors(T, Math.abs(T.y) > .95 ? new V3(1, 0, 0) : up).normalize(); Nn.crossVectors(B, T).normalize();
        const s = j / (N - 1), r = .3 * Math.pow(Math.sin(Math.PI * (.1 + .8 * Math.pow(s, .8))), .7) * (j === N - 1 ? .15 : 1) * (j === 0 ? .35 : 1);
        for (let k = 0; k < R; k++) {
          const th = (k / R) * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th), o = (j * R + k) * 3;
          const nx = B.x * c + Nn.x * sn, ny = B.y * c + Nn.y * sn, nz = B.z * c + Nn.z * sn;
          nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = nz;
          pos[o] = w[j].x + nx * r; pos[o + 1] = w[j].y + ny * r; pos[o + 2] = w[j].z + nz * r;
        }
      }
      tl.geo.attributes.position.needsUpdate = true; tl.geo.attributes.normal.needsUpdate = true;
      const bp = tl.beads.geometry.attributes.position.array;
      for (let j = 0; j < N; j++) { bp[j * 3] = w[j].x; bp[j * 3 + 1] = w[j].y; bp[j * 3 + 2] = w[j].z; }
      tl.beads.geometry.attributes.position.needsUpdate = true; tl.beads.material.opacity = .35 + .4 * tl.glow;
      tl.glow += (tl.target - tl.glow) * Math.min(1, dt * 1.6); tl.mat.uniforms.uGlow.value = tl.glow;
    });
  }

  return {
    group, tails, state,
    setLit(n) { state.lit = n; tails.forEach(tl => { tl.target = tl.rank < n ? 1 : 0; }); },
    setSpread(v) { state.spreadT = v; },
    setSit(v, instant) { state.sitT = v; if (instant) state.sit = v; },
    update(dt, t, speed, camPos) {
      KimiShared.uTime.value = t;
      state.spread += (state.spreadT - state.spread) * Math.min(1, dt * 1.2);
      const sp = Math.min(1, speed);
      state.phase += dt * (2 + 8 * sp);
      const amp = .65 * sp;
      legs.forEach(l => {
        const a = Math.sin(state.phase + l.ph * Math.PI) * amp;
        l.hip.rotation.x = l.hb + a; l.knee.rotation.x = l.kb + (l.front ? Math.max(0, -a) * 1.0 : Math.max(0, a) * .8);
      });
      state.sit += (state.sitT - state.sit) * Math.min(1, dt * 2.2);
      const sit = state.sit;
      if (sit > .001) legs.forEach(l => {
        if (l.front) { l.hip.rotation.x += (.42 - l.hip.rotation.x) * sit; l.knee.rotation.x += (.03 - l.knee.rotation.x) * sit; }
        else {
          l.hip.rotation.x += (-1.5 - l.hip.rotation.x) * sit; l.knee.rotation.x += (2.4 - l.knee.rotation.x) * sit;
          l.hip.position.y = l.by + (.34 - l.by) * sit; l.hip.position.z = l.bz + (-.62 - l.bz) * sit;
        }
      }); else legs.forEach(l => { if (!l.front) { l.hip.position.y = l.by; l.hip.position.z = l.bz; } });
      body.rotation.x = -.42 * sit; body.position.y = .4 - .37 * sit;
      torso.position.y = torsoBase.y + Math.sin(state.phase * 2) * .02 * sp * (1 - sit) + Math.sin(t * 1.6) * .006;
      torso.scale.y = 1 + Math.sin(t * 1.6) * .008;
      // regard vers la caméra
      if (camPos) {
        head.getWorldPosition(hw); tmp.copy(camPos).sub(hw).applyQuaternion(qInv.copy(group.quaternion).invert());
        const ty = Math.max(-.9, Math.min(.9, Math.atan2(tmp.x, tmp.z))), tx = Math.max(-.4, Math.min(.5, -Math.atan2(tmp.y, Math.hypot(tmp.x, tmp.z))));
        const f = sp > .1 ? .2 : 1; state.headY += (ty * f - state.headY) * Math.min(1, dt * 3); state.headX += (tx * f - state.headX) * Math.min(1, dt * 3);
        head.rotation.y = state.headY; head.rotation.x = state.headX + .42 * state.sit;
      }
      // oreilles et clignements
      head.children.forEach(c => { if (c.userData.s) c.rotation.x = Math.sin(t * 3 + c.userData.s) * .03 * (Math.sin(t * .7) > .85 ? 4 : 1); });
      state.nextBlink -= dt; if (state.nextBlink < 0) { state.blink = .14; state.nextBlink = 2 + Math.random() * 3; }
      state.blink = Math.max(0, state.blink - dt);
      head.children.forEach(c => { if (c.userData.eye) c.scale.y = state.blink > 0 ? .1 : 1; });
      stepTails(dt, t);
      // flammes d'esprit
      const fp = flames.geometry.attributes.position.array;
      for (let i = 0; i < 5; i++) {
        const a = t * (.5 + i * .12) + i * 1.26, r = 1.1 + Math.sin(t * .7 + i) * .25;
        tmp.set(Math.cos(a) * r, 1.4 + Math.sin(t * 1.1 + i * 2) * .35, Math.sin(a) * r).applyMatrix4(group.matrixWorld);
        fp[i * 3] = tmp.x; fp[i * 3 + 1] = tmp.y; fp[i * 3 + 2] = tmp.z;
      }
      flames.geometry.attributes.position.needsUpdate = true;
    }
  };
}
