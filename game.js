/* Boucle de jeu : contrôles tactiles, caméra, dialogues, scénario */
(function () {
  const $ = s => document.querySelector(s);
  const CONFIG = {
    welcome: "Salut Miss Andréa. Je suis Kimi, ce monde et moi-même avons été créés par mon maître en prévision de ce jour. Il a passé énormément de temps pour nous créer, j'espère que nous serons à la hauteur de tes attentes. Je t'ouvre les portes vers notre monde aujourd'hui. Tu es ici pour une raison spéciale. Viens, je te montre.",
    messages: [
      "Dans ce monde créé par mon maître, rien ne brille autant que toi. Ta présence est la lumière qui guide mes queues dans l'obscurité. Tu as cette capacité unique de transformer une simple journée en une légende.",
      "Les esprits de cette forêt murmurent ton nom quand le vent se lève. Ils disent que ton sourire fait fleurir les cerisiers hors saison, et que même la lune ralentit pour mieux te regarder.",
      "On raconte qu'un kitsune gagne une queue de plus à chaque siècle de sagesse. Pour toi, j'en aurais gagné neuf d'un coup : ta douceur et ta force valent mille ans de magie.",
      "Certaines personnes passent comme des étoiles filantes. Toi, tu es de celles qui restent allumées longtemps après la nuit. Garde cette lumière en toi, elle éclaire plus de chemins que tu ne le crois."
    ],
    finaleTitle: "Joyeux Anniversaire, Miss Andréa.",
    finaleText: "Tu es la lumière de ce monde. Que cette nouvelle année t'apporte autant de magie que tu en apportes dans la mienne.",
    signature: "[Eric]",
    typeMs: 62
  };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const ease = x => x * x * (3 - 2 * x);
  const fail = () => { $('#intro').style.display = 'none'; $('#err').style.display = 'flex'; };
  if (typeof THREE === 'undefined') return fail();

  const mobile = matchMedia('(pointer:coarse)').matches || innerWidth < 800;
  let renderer, scene, camera, world, kimi;
  try { renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: true, powerPreference: 'high-performance' }); } catch (e) { return fail(); }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.6 : 2));
  scene = new THREE.Scene(); scene.background = new THREE.Color(FOG_COLOR); scene.fog = new THREE.FogExp2(FOG_COLOR, .028);
  camera = new THREE.PerspectiveCamera(60, 1, .1, 700);
  function resize() {
    renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 1 ? 74 : 58; camera.updateProjectionMatrix();
    if (world) world.setScale(renderer.domElement.height);
  }

  // ---- état ----
  let mode = 'boot', u = 0, speed = 0, yawOff = 0, pitchOff = 0, blend = 0, blendTarget = 0, t = 0;
  let pDown = false, lx = 0, ly = 0, dragged = 0, downT = 0, fwdKey = false;
  let awaiting = null, awaitT = 0, stationsDone = 0, finaleReady = false, giftOpened = false, kYaw = 0, camInit = false;
  const lookCur = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), desired = new THREE.Vector3();
  const MOVE = 6.5, LEAD = 7.5; let lead = LEAD;

  // ---- HUD ----
  const tailsEl = $('#tails');
  for (let i = 0; i < 9; i++) { const el = document.createElement('i'); el.style.setProperty('--r', ((i - 4) * 16) + 'deg'); tailsEl.appendChild(el); }
  const setTails = n => {
    tailsEl.querySelectorAll('i').forEach((c, i) => {
      const was = c.classList.contains('on'); c.classList.toggle('on', i < n);
      if (i < n && !was) { c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); }
    });
    $('#tcount').textContent = n + ' / 9 queues';
  };
  const hint = txt => { const h = $('#hint'); if (txt) { h.textContent = txt; h.classList.add('on'); } else h.classList.remove('on'); };
  let muted = false;
  $('#mute').addEventListener('click', e => { e.stopPropagation(); muted = Music.toggle(); $('#mute').textContent = muted ? '✕' : '♪'; });

  // ---- machine à écrire ----
  const typers = new WeakMap();
  function typeInto(el, text, ms, done, blip) {
    const ty = { i: 0, skipped: false }; typers.set(el, ty); el.textContent = ''; el.classList.add('t');
    ty.skip = () => { ty.skipped = true; };
    (function step() {
      if (typers.get(el) !== ty) return;
      if (ty.skipped || ty.i >= text.length) {
        if (ty.i < text.length) { el.appendChild(document.createTextNode(text.slice(ty.i))); ty.i = text.length; }
        el.classList.remove('t'); ty.finished = true; if (done) done(); return;
      }
      const ch = text[ty.i++], sp = document.createElement('span'); sp.className = 'c'; sp.textContent = ch; el.appendChild(sp);
      if (blip && ty.i % 3 === 0 && ch !== ' ') Music.blip();
      setTimeout(step, ms + (',.:;…!?'.includes(ch) ? 260 : 0));
    })();
    return ty;
  }
  let dlgResolve = null, dlgTyper = null, dialogOn = false;
  function say(text, label) {
    return new Promise(res => {
      dlgResolve = res; dialogOn = true; const d = $('#dlg'); d.querySelector('.pg').textContent = label || ''; d.classList.remove('hidden', 'done'); d.classList.add('fade');
      dlgTyper = typeInto(d.querySelector('p'), text, CONFIG.typeMs, () => d.classList.add('done'), true);
    });
  }
  function dlgTap() {
    if (!dlgTyper) return;
    if (!dlgTyper.finished) { dlgTyper.skip(); return; }
    $('#dlg').classList.add('hidden'); dialogOn = false; const r = dlgResolve; dlgResolve = null; dlgTyper = null; if (r) r();
  }
  const wait = ms => new Promise(r => setTimeout(r, ms));

  // ---- entrées ----
  addEventListener('pointerdown', e => { if (e.target.id === 'mute' || e.target.id === 'start') return; pDown = true; lx = e.clientX; ly = e.clientY; dragged = 0; downT = performance.now(); });
  addEventListener('pointermove', e => {
    if (!pDown) return; const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY; dragged += Math.abs(dx) + Math.abs(dy);
    yawOff = clamp(yawOff - dx * .006, -1.2, 1.2); pitchOff = clamp(pitchOff + dy * .004, -.4, .7);
  });
  addEventListener('pointerup', e => {
    if (!pDown) return; pDown = false;
    const tap = dragged < 14 && performance.now() - downT < 380; if (tap) onTap(e);
  });
  addEventListener('pointercancel', () => { pDown = false; });
  addEventListener('keydown', e => {
    if (['ArrowUp', 'KeyW', 'Space'].includes(e.code)) { fwdKey = true; if (dialogOn) dlgTap(); else if (mode === 'await') onTap({ clientX: -999, clientY: -999, key: true }); else if (mode === 'finale') onTap({ clientX: -999, clientY: -999, key: true }); }
    if (e.code === 'ArrowLeft') yawOff = clamp(yawOff - .2, -1.2, 1.2); if (e.code === 'ArrowRight') yawOff = clamp(yawOff + .2, -1.2, 1.2);
  });
  addEventListener('keyup', e => { if (['ArrowUp', 'KeyW', 'Space'].includes(e.code)) fwdKey = false; });
  addEventListener('contextmenu', e => e.preventDefault());

  function screenOf(v) { tmp2.copy(v).project(camera); return { x: (tmp2.x * .5 + .5) * innerWidth, y: (-tmp2.y * .5 + .5) * innerHeight }; }
  function onTap(e) {
    if (dialogOn) return dlgTap();
    if (mode === 'await' && awaiting) {
      const s = screenOf(awaiting.top), near = Math.hypot(e.clientX - s.x, e.clientY - s.y) < 170;
      if (near || awaitT > 7 || e.key) lightStation(awaiting);
    } else if (mode === 'finale' && finaleReady && !giftOpened) openGift();
  }

  // ---- scénario ----
  async function lightStation(s) {
    const idx = world.stations.indexOf(s); mode = 'dialog'; hint(null);
    world.lightStation(idx); Music.chime(86); stationsDone++; kimi.setLit(1 + stationsDone); setTails(1 + stationsDone);
    await wait(1200); await say(CONFIG.messages[idx], 'Message ' + (idx + 1) + ' / 4');
    s.done = true; awaiting = null; mode = 'walk'; hint(stationsDone < 4 ? 'Maintiens ton doigt pour avancer' : 'Suis Kimi jusqu\'au sanctuaire');
    setTimeout(() => { if (mode === 'walk') hint(null); }, 5000);
  }
  function enterAwait(s) { mode = 'await'; awaiting = s; awaitT = 0; hint('Touche la lanterne qui brille'); }
  async function enterFinale() {
    mode = 'finale'; hint(null); kimi.setSit(1); await wait(2200); finaleReady = true; hint('Touche la boîte');
  }
  async function openGift() {
    giftOpened = true; hint(null); world.openGift(); kimi.setLit(9); kimi.setSpread(1); setTails(9);
    Music.chime(81); setTimeout(() => Music.chime(86), 500); setTimeout(() => Music.chime(90), 1000);
    await wait(5200);
    const f = $('#fin'); f.classList.remove('hidden'); f.classList.add('fade');
    typeInto(f.querySelector('h1'), CONFIG.finaleTitle, 90, () => {
      setTimeout(() => typeInto(f.querySelector('p'), CONFIG.finaleText, CONFIG.typeMs, () => {
        setTimeout(() => { const s = f.querySelector('.sg'); s.textContent = CONFIG.signature; s.classList.add('on'); world.burst.emit(world.heart.center, 120, 7, true); }, 900);
      }, true), 600);
    }, true);
  }
  async function beginAdventure() {
    mode = 'intro'; Music.start();
    const intro = $('#intro'); intro.style.transition = 'opacity 2.2s'; intro.style.opacity = 0; intro.style.pointerEvents = 'none'; setTimeout(() => { intro.style.display = 'none'; }, 2400);
    kimi.setLit(1); setTails(1);
    await wait(3000); await say(CONFIG.welcome);
    mode = 'walk'; kimi.setSit(0); blendTarget = 1; hint('Maintiens ton doigt pour avancer · glisse pour regarder'); setTimeout(() => { if (mode === 'walk') hint(null); }, 7000);
  }

  // ---- boucle ----
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - (frame.last || now)) / 1000 || .016); frame.last = now; t += dt;
    if (!world) return;
    const L = world.P.length, curve = world.P.curve;
    const uEnd = .955 - 6 / L;

    // avancée du joueur
    let want = (mode === 'walk' && (pDown || fwdKey)) ? 1 : 0;
    speed += (want - speed) * (1 - Math.exp(-3 * dt));
    if (speed < .004) speed = 0;
    u += speed * MOVE / L * dt;
    const next = world.stations.find(s => !s.done);
    if (mode === 'walk') {
      if (next) { const stopU = next.u - 3.4 / L; if (u >= stopU) { u = stopU; speed = 0; enterAwait(next); } }
      else if (u >= uEnd) { u = uEnd; speed = 0; enterFinale(); }
    }
    if (mode === 'await') awaitT += dt;
    if (!pDown) { yawOff *= Math.exp(-.7 * dt); pitchOff *= Math.exp(-.6 * dt); }
    blend += (blendTarget - blend) * (1 - Math.exp(-.9 * dt));

    // Kimi
    const finale = mode === 'finale';
    lead += ((mode === 'await' || mode === 'dialog' ? 3.8 : LEAD) - lead) * (1 - Math.exp(-1.4 * dt));
    const uK = finale ? .955 : Math.min(u + lead / L, .955);
    const kp = curve.getPointAt(uK), kt = curve.getTangentAt(uK);
    kimi.group.position.set(kp.x, 0, kp.z);
    let yawT = Math.atan2(kt.x, kt.z);
    const talk = mode === 'await' || mode === 'dialog';
    if (finale || talk || mode === 'intro') { tmp.copy(camera.position).sub(kimi.group.position); if (finale || talk || blend < .5) yawT = Math.atan2(tmp.x, tmp.z); }
    let dy = yawT - kYaw; while (dy > Math.PI) dy -= 6.2832; while (dy < -Math.PI) dy += 6.2832; kYaw += dy * Math.min(1, dt * 3.5);
    kimi.group.rotation.y = kYaw; kimi.group.updateMatrixWorld(true);
    kimi.update(dt, t, speed, camera.position);

    // caméra
    const pp = curve.getPointAt(u), pt = curve.getTangentAt(u);
    const bx = -pt.x * 6.2, bz = -pt.z * 6.2, c = Math.cos(yawOff), s = Math.sin(yawOff);
    const open = giftOpened ? ease(clamp(world.heart.t * 1.5, 0, 1)) : 0;
    const follow = tmp.set(pp.x + bx * c + bz * s, 3.0 + pitchOff * 3.2 + open * 3.5, pp.z - bx * s + bz * c);
    const kHead = tmp2.set(kimi.group.position.x, 1.15, kimi.group.position.z);
    const sd = Math.sin(t * .25) * .5;
    const intro = new THREE.Vector3(kimi.group.position.x + kt.x * 1.5 - kt.z * (2.9 + sd * .5), 1.25 + sd * .2, kimi.group.position.z + kt.z * 1.5 + kt.x * (2.9 + sd * .5));
    const b = ease(clamp(blend, 0, 1));
    desired.copy(intro).multiplyScalar(1 - b).addScaledVector(follow, b);
    desired.y = Math.max(.9, desired.y);
    if (!camInit) { camera.position.copy(desired); camInit = true; }
    camera.position.lerp(desired, 1 - Math.exp(-5 * dt));
    const look = new THREE.Vector3().copy(kHead);
    if (mode === 'await' || mode === 'dialog') { if (awaiting) look.lerp(awaiting.top, .55); }
    if (giftOpened) look.lerp(world.heart.center, open * .6);
    lookCur.lerp(look, camInit ? 1 - Math.exp(-4 * dt) : 1);
    camera.lookAt(lookCur);
    camera.updateMatrixWorld();

    // lumière vue par le renard : lune + remplissage depuis la caméra
    KimiShared.uLight.value.copy(MOON_DIR).transformDirection(camera.matrixWorldInverse).multiplyScalar(.6).add(new THREE.Vector3(.25, .5, .85)).normalize();

    world.update(t, dt, pp, camera.position);
    if (mode === 'await' && awaiting) { awaiting.glowMat.size = 5 + Math.sin(t * 3) * 1.2; awaiting.glowMat.opacity = .5 + Math.sin(t * 3) * .2; }
    renderer.render(scene, camera);
  }

  // ---- démarrage ----
  addEventListener('resize', resize);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    try {
      resize(); kimi = createKimi(scene); world = createWorld(scene, renderer, mobile); resize();
      kimi.group.position.set(0, 0, -LEAD); scene.add(kimi.group); kimi.setSit(1, true);
    } catch (err) { console.error(err); return fail(); }
    $('#load').style.display = 'none'; const st = $('#start'); st.classList.add('ready'); st.style.display = 'block';
    st.addEventListener('click', () => { if (mode === 'boot') beginAdventure(); });
    requestAnimationFrame(frame);
  }));
})();
