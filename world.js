/* Monde : chemin, ciel, sol, arbres, herbe, champignons (partie 1) */
const MOON_DIR = new THREE.Vector3(-.3, .5, -.8).normalize();
const FOG_COLOR = 0x0a1230;
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const smooth = (x, a, b) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function buildPath() {
  const pts = [[0, 0, 0], [7, 0, -26], [-6, 0, -56], [9, 0, -86], [-5, 0, -118], [6, 0, -150], [0, 0, -178], [0, 0, -204]];
  const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])), false, 'catmullrom', .5);
  const s = []; for (let i = 0; i <= 400; i++) { const p = curve.getPointAt(i / 400); s.push(p.x, p.z); }
  const dist = (x, z) => { let m = 1e9; for (let i = 0; i < s.length; i += 2) { const dx = x - s[i], dz = z - s[i + 1], d = dx * dx + dz * dz; if (d < m) m = d; } return Math.sqrt(m); };
  return { curve, dist, length: curve.getLength() };
}
let POND = null;
const groundH = (x, z, d) => {
  const pd = POND ? Math.hypot(x - POND.x, z - POND.z) : 99, pr = POND ? POND.r : 0;
  return (Math.sin(x * .07) * Math.cos(z * .06) * 2.2 + Math.sin(x * .16 + z * .11) * .6) * smooth(d, 4, 16) * smooth(pd, pr, pr + 7);
};

function mergeColored(parts) {
  const pos = [], col = [];
  parts.forEach(p => {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo, a = g.attributes.position.array;
    for (let i = 0; i < a.length; i += 3) { pos.push(a[i], a[i + 1], a[i + 2]); const c = p.color(a[i + 1]); col.push(c[0], c[1], c[2]); }
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function buildSky(scene) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTime: { value: 0 }, uMoon: { value: MOON_DIR } },
    vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; uniform vec3 uMoon; varying vec3 vD;
      float h31(vec3 p){ p = fract(p*.3183099+.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      void main(){
        vec3 d = normalize(vD);
        float e = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(vec3(.12,.18,.40), vec3(.015,.025,.09), pow(e, .55));
        col += vec3(.05,.08,.18) * pow(1.0 - e, 6.0);
        vec3 sp = d * 90.0; vec3 id = floor(sp); vec3 f = fract(sp) - .5;
        float hs = h31(id); float star = step(.985, hs) * smoothstep(.35, .0, length(f)) * (.6 + .4*sin(uTime*2.0 + hs*60.0));
        col += vec3(.8,.9,1.0) * star * smoothstep(.02, .25, e);
        float ab = smoothstep(.12,.3,e) * smoothstep(.65,.3,e);
        float wave = sin(d.x*5.0 + uTime*.15 + sin(d.z*3.0+uTime*.1)*2.0)*.5+.5;
        col += mix(vec3(.1,.5,.6), vec3(.45,.25,.7), wave) * ab * wave * .22;
        float md = dot(d, normalize(uMoon));
        col += vec3(.75,.85,1.0) * smoothstep(.9985, .9992, md);
        col += vec3(.25,.35,.7) * pow(max(md,0.0), 90.0) * .8 + vec3(.1,.15,.35) * pow(max(md,0.0), 8.0) * .5;
        gl_FragColor = vec4(col, 1.0);
      }`
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(450, 32, 16), mat); sky.frustumCulled = false; scene.add(sky);
  return { sky, mat };
}

function buildGround(scene, P) {
  const g = new THREE.PlaneGeometry(220, 270, 110, 135); g.rotateX(-Math.PI / 2); g.translate(0, 0, -100);
  const pa = g.attributes.position, col = new Float32Array(pa.count * 3), r = rng(11);
  for (let i = 0; i < pa.count; i++) {
    const x = pa.getX(i), z = pa.getZ(i), d = P.dist(x, z), h = groundH(x, z, d);
    pa.setY(i, h);
    const n = r() * .04, onPath = 1 - smooth(d, 1.6, 3.6), moss = smooth(d, 3, 10);
    let c = lerp3([.05, .10, .17], [.03, .08, .12], moss);
    c = lerp3(c, [.22, .28, .5], onPath);
    c = lerp3(c, [.1, .14, .26], onPath * smooth(d, .6, 1.8) * .5);
    col[i * 3] = c[0] + n; col[i * 3 + 1] = c[1] + n; col[i * 3 + 2] = c[2] + n;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true })));
}

function buildForest(scene, P, mobile) {
  const r = rng(5);
  const pine = mergeColored([
    { geo: new THREE.CylinderGeometry(.22, .3, 1.6, 6).translate(0, .8, 0), color: () => [.03, .04, .09] },
    { geo: new THREE.ConeGeometry(1.7, 3.2, 7).translate(0, 2.9, 0), color: y => lerp3([.03, .06, .15], [.09, .17, .36], smooth(y, 1.4, 4.4)) },
    { geo: new THREE.ConeGeometry(1.3, 2.8, 7).translate(0, 4.5, 0), color: y => lerp3([.04, .08, .19], [.12, .22, .44], smooth(y, 3, 5.9)) },
    { geo: new THREE.ConeGeometry(.9, 2.5, 7).translate(0, 5.9, 0), color: y => lerp3([.05, .1, .22], [.2, .32, .58], smooth(y, 4.7, 7.1)) }
  ]);
  const sak = mergeColored([
    { geo: new THREE.CylinderGeometry(.2, .32, 2.6, 6).translate(0, 1.3, 0), color: () => [.06, .05, .1] },
    { geo: new THREE.SphereGeometry(1.7, 9, 7).translate(0, 3.4, 0), color: y => lerp3([.38, .22, .42], [.72, .5, .78], smooth(y, 2, 5)) },
    { geo: new THREE.SphereGeometry(1.2, 9, 7).translate(1.3, 2.7, .4), color: y => lerp3([.36, .2, .4], [.66, .45, .72], smooth(y, 1.6, 4)) },
    { geo: new THREE.SphereGeometry(1.2, 9, 7).translate(-1.2, 2.9, -.5), color: y => lerp3([.36, .2, .4], [.66, .45, .72], smooth(y, 1.6, 4)) }
  ]);
  const mat = () => new THREE.MeshBasicMaterial({ vertexColors: true });
  const nPine = mobile ? 420 : 700, nSak = 34;
  const pines = new THREE.InstancedMesh(pine, mat(), nPine), saks = new THREE.InstancedMesh(sak, mat(), nSak);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
  let k = 0, tries = 0;
  while (k < nPine && tries++ < 8000) {
    const x = (r() - .5) * 200, z = 12 - r() * 235, d = P.dist(x, z);
    if (d < 6.5 || (z < -184 && Math.hypot(x, z + 204) < 24) || (POND && Math.hypot(x - POND.x, z - POND.z) < POND.r + 2)) continue;
    const sc = .8 + r() * 1.5 + smooth(d, 14, 50) * .9;
    p.set(x, groundH(x, z, d) - .1, z); e.set(0, r() * 6.28, 0); q.setFromEuler(e); s.set(sc, sc * (.9 + r() * .4), sc);
    m.compose(p, q, s); pines.setMatrixAt(k, m); c.setHSL(.6 + r() * .05, .5, .75 + r() * .35); pines.setColorAt(k, c); k++;
  }
  pines.count = k;
  for (let i = 0; i < nSak; i++) {
    const u = .04 + r() * .92, pt = P.curve.getPointAt(u), t = P.curve.getTangentAt(u), side = new THREE.Vector3(-t.z, 0, t.x), sg = r() > .5 ? 1 : -1, off = 8 + r() * 10;
    p.copy(pt).addScaledVector(side, sg * off); p.y = groundH(p.x, p.z, off); e.set(0, r() * 6.28, 0); q.setFromEuler(e); const sc = 1.1 + r() * .7; s.set(sc, sc, sc);
    m.compose(p, q, s); saks.setMatrixAt(i, m);
  }
  scene.add(pines, saks);

  // herbe
  const nG = mobile ? 1400 : 2600;
  const grass = new THREE.InstancedMesh(new THREE.ConeGeometry(.07, .6, 3).translate(0, .3, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), nG);
  for (let i = 0; i < nG; i++) {
    const u = r(), pt = P.curve.getPointAt(u), t = P.curve.getTangentAt(u), side = new THREE.Vector3(-t.z, 0, t.x), off = (r() - .5) * 2 * 15;
    p.copy(pt).addScaledVector(side, off + Math.sign(off || 1) * 1.8); p.y = groundH(p.x, p.z, Math.abs(off) + 2);
    e.set(0, r() * 6.28, (r() - .5) * .4); q.setFromEuler(e); const sc = .6 + r() * 1.1; s.set(sc, sc * (.8 + r() * .8), sc);
    m.compose(p, q, s); grass.setMatrixAt(i, m); c.setHSL(.5 + r() * .12, .5, .16 + r() * .2); grass.setColorAt(i, c);
  }
  scene.add(grass);
}

function buildMushrooms(scene, P, mobile) {
  const r = rng(21), n = mobile ? 40 : 70;
  const cap = new THREE.InstancedMesh(new THREE.SphereGeometry(.3, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xaed4ff }), n);
  const gp = new Float32Array(n * 3), m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const u = r(), pt = P.curve.getPointAt(u), t = P.curve.getTangentAt(u), side = new THREE.Vector3(-t.z, 0, t.x), off = (3 + r() * 9) * (r() > .5 ? 1 : -1);
    p.copy(pt).addScaledVector(side, off); p.y = groundH(p.x, p.z, Math.abs(off));
    const sc = .5 + r() * 1.1; s.set(sc, sc, sc); m.compose(p, q, s); cap.setMatrixAt(i, m);
    gp[i * 3] = p.x; gp[i * 3 + 1] = p.y + .25 * sc; gp[i * 3 + 2] = p.z;
  }
  scene.add(cap);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(gp, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, map: GLOWTEX, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending, color: 0x8fbfff })));
}
