/* Monde (partie 2) : particules, lanternes, étang, torii, cadeau, cœur d'étoiles, assemblage */
const AddMat = (o) => Object.assign({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }, o);

function buildDrift(scene, count, kind) {
  const r = rng(kind === 'fly' ? 3 : 8), pos = new Float32Array(count * 3), seed = new Float32Array(count), spd = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (r() - .5) * 44; pos[i * 3 + 1] = kind === 'fly' ? .4 + r() * 4 : r() * 16; pos[i * 3 + 2] = (r() - .5) * 44;
    seed[i] = r(); spd[i] = .4 + r() * .7;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1)); g.setAttribute('aSpd', new THREE.BufferAttribute(spd, 1));
  const fly = kind === 'fly';
  const mat = new THREE.ShaderMaterial(AddMat({
    uniforms: { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uScale: { value: 400 }, uSize: { value: fly ? .55 : .5 }, uColor: { value: new THREE.Color(fly ? 0xffeeaa : 0xffc9de) } },
    vertexShader: `
      attribute float aSeed; attribute float aSpd; uniform float uTime; uniform vec3 uCenter; uniform float uScale; uniform float uSize; varying float vA;
      void main(){
        vec3 p = position;
        ${fly ? `p.x += sin(uTime*.4 + aSeed*20.)*1.6; p.y += sin(uTime*.6 + aSeed*13.)*.6; p.z += cos(uTime*.35 + aSeed*17.)*1.6;`
              : `p.y = mod(p.y - uTime*aSpd, 16.); p.x += sin(uTime*.7 + aSeed*30.)*1.4 + uTime*.3; p.z += cos(uTime*.5 + aSeed*20.)*1.2;`}
        p.xz = mod(p.xz - uCenter.xz + 22., 44.) - 22. + uCenter.xz;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * uScale / max(-mv.z, .1);
        vA = ${fly ? `(.3 + .7*abs(sin(uTime*(.8+aSeed) + aSeed*40.)))` : `.85`} * smoothstep(40., 8., -mv.z);
      }`,
    fragmentShader: `
      uniform vec3 uColor; varying float vA;
      void main(){ float d = length(gl_PointCoord - .5); float a = ${fly ? `smoothstep(.5, .0, d)` : `smoothstep(.5, .15, d)`}; gl_FragColor = vec4(uColor, a * vA); }`
  }));
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; scene.add(pts);
  return mat;
}

function buildLantern(scene, pos, scale) {
  const g = new THREE.Group(), dark = new THREE.MeshBasicMaterial({ color: 0x151c45 }), silver = new THREE.MeshBasicMaterial({ color: 0x9fb0d6 });
  const part = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; g.add(m); return m; };
  part(new THREE.CylinderGeometry(.5, .6, .3, 8), dark, .15);
  part(new THREE.CylinderGeometry(.13, .16, .95, 8), dark, .75);
  part(new THREE.BoxGeometry(1, .12, 1), dark, 1.25);
  const lamp = part(new THREE.BoxGeometry(.7, .7, .7), new THREE.MeshBasicMaterial({ color: 0x1c2658 }), 1.66);
  const roof = part(new THREE.ConeGeometry(.9, .55, 4), dark, 2.3); roof.rotation.y = Math.PI / 4;
  part(new THREE.SphereGeometry(.08, 8, 6), silver, 2.65);
  g.position.copy(pos); g.scale.setScalar(scale); scene.add(g);
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute([pos.x, pos.y + 1.66 * scale, pos.z], 3));
  const gm = new THREE.PointsMaterial(AddMat({ size: .01, map: GLOWTEX, color: 0xbcd4ff, opacity: 0 }));
  scene.add(new THREE.Points(gg, gm));
  return { group: g, lamp, glowMat: gm, top: new THREE.Vector3(pos.x, pos.y + 1.66 * scale, pos.z), lit: 0, target: 0 };
}

function buildPond(scene, POND) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uMoon: { value: MOON_DIR }, uFog: { value: new THREE.Color(FOG_COLOR) }, uFogD: { value: .028 }, uC: { value: new THREE.Vector2(POND.x, POND.z) }, uR: { value: POND.r } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform float uTime; uniform vec3 uMoon; uniform vec3 uFog; uniform float uFogD; uniform vec2 uC; uniform float uR; varying vec3 vW;
      void main(){
        vec3 V = normalize(cameraPosition - vW);
        vec2 q = vW.xz - uC; float rr = length(q);
        float rip = sin(rr*2.4 - uTime*1.2)*.5 + sin(q.x*1.7 + uTime*.7)*.3 + sin(q.y*2.1 - uTime*.9)*.3;
        vec3 n = normalize(vec3(rip*.06, 1.0, cos(rr*3.0 - uTime)*.05));
        vec3 R = reflect(-V, n);
        float fr = pow(1.0 - max(dot(V, n), 0.0), 3.0);
        vec3 col = mix(vec3(.01,.03,.09), vec3(.07,.12,.3), clamp(R.y*1.2, 0., 1.)) + vec3(.1,.18,.4)*fr;
        float md = max(dot(R, normalize(uMoon)), 0.0);
        col += vec3(.8,.9,1.0) * pow(md, 260.0) * 2.0 + vec3(.2,.3,.6) * pow(md, 18.0) * .7;
        float dist = length(cameraPosition - vW); col = mix(col, uFog, clamp(1.0 - exp(-uFogD*uFogD*dist*dist), 0., 1.));
        float edge = smoothstep(uR, uR - 1.6, rr);
        gl_FragColor = vec4(col, edge * .92);
      }`
  });
  const m = new THREE.Mesh(new THREE.CircleGeometry(POND.r, 48), mat); m.rotation.x = -Math.PI / 2; m.position.set(POND.x, .05, POND.z); scene.add(m);
  return mat;
}

function buildTorii(scene, pos, T) {
  const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: 0xc8d3f2 }), dk = new THREE.MeshBasicMaterial({ color: 0x8fa0d4 });
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
  add(new THREE.CylinderGeometry(.34, .42, 8.4, 10), mat, -4, 4.2, 0); add(new THREE.CylinderGeometry(.34, .42, 8.4, 10), mat, 4, 4.2, 0);
  add(new THREE.BoxGeometry(12.4, .65, .9), mat, 0, 8.5, 0); const top = add(new THREE.BoxGeometry(13.6, .35, 1.1), dk, 0, 9.05, 0);
  add(new THREE.BoxGeometry(9, .38, .55), mat, 0, 6.6, 0);
  g.position.copy(pos); g.rotation.y = Math.atan2(T.x, T.z); scene.add(g);
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute([pos.x, 5, pos.z, pos.x, 8.6, pos.z], 3));
  scene.add(new THREE.Points(gg, new THREE.PointsMaterial(AddMat({ size: 16, map: GLOWTEX, color: 0x9fbfff, opacity: .35 }))));
}

function buildGift(scene) {
  const g = new THREE.Group(), body = new THREE.MeshBasicMaterial({ color: 0x1b2766 }), rib = new THREE.MeshBasicMaterial({ color: 0xcfe0ff });
  const add = (geo, m, x, y, z, p) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); (p || g).add(o); return o; };
  add(new THREE.BoxGeometry(1, .6, 1), body, 0, .3, 0); add(new THREE.BoxGeometry(.18, .62, 1.02), rib, 0, .3, 0); add(new THREE.BoxGeometry(1.02, .62, .18), rib, 0, .3, 0);
  const lid = new THREE.Group(); lid.position.set(0, .62, -.5); g.add(lid);
  add(new THREE.BoxGeometry(1.1, .2, 1.1), body, 0, .1, .5, lid); add(new THREE.BoxGeometry(.18, .22, 1.12), rib, 0, .1, .5, lid);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.5, 1.3, 11, 20, 1, true), new THREE.MeshBasicMaterial(AddMat({ color: 0xbcd4ff, opacity: 0, side: THREE.DoubleSide })));
  beam.position.y = 6; g.add(beam);
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute([0, .9, 0], 3)); const gm = new THREE.PointsMaterial(AddMat({ size: .01, map: GLOWTEX, color: 0xdbe8ff, opacity: .9 }));
  g.add(new THREE.Points(gg, gm)); scene.add(g);
  return { group: g, lid, beam, glow: gm, open: 0, target: 0 };
}

function buildHeart(scene) {
  const n = 280, r = rng(77), tg = new Float32Array(n * 3), cur = new Float32Array(n * 3), delay = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const th = (i / n) * Math.PI * 2, k = i % 2 ? 1 : .62;
    const x = 16 * Math.pow(Math.sin(th), 3), y = 13 * Math.cos(th) - 5 * Math.cos(2 * th) - 2 * Math.cos(3 * th) - Math.cos(4 * th);
    tg[i * 3] = x * .42 * k + (r() - .5) * .25; tg[i * 3 + 1] = y * .42 * k + (r() - .5) * .25; tg[i * 3 + 2] = (r() - .5) * .3; delay[i] = r() * .5;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(cur, 3));
  const mat = new THREE.PointsMaterial(AddMat({ size: 1.25, map: GLOWTEX, color: 0xcfe0ff, opacity: 0 }));
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; scene.add(pts);
  return { pts, mat, tg, cur, delay, n, t: 0, target: 0, origin: new THREE.Vector3(), center: new THREE.Vector3(), side: new THREE.Vector3() };
}

function buildBurst(scene) {
  const n = 500, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), vel = new Float32Array(n * 3), life = new Float32Array(n), base = new Float32Array(n * 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial(AddMat({ size: .55, map: GLOWTEX, vertexColors: true }))); pts.frustumCulled = false; scene.add(pts);
  let head = 0;
  const pal = [[1, .9, .6], [.84, .88, .94], [.66, .77, 1], [1, .84, .9], [1, 1, 1]];
  return {
    emit(o, count, speed, mix) {
      for (let k = 0; k < count; k++) {
        const i = head++ % n, a = Math.random() * 6.28, b = Math.random() * 2 - .4, s = (.3 + Math.random()) * speed, c = pal[mix ? (Math.random() * 5) | 0 : 0];
        pos[i * 3] = o.x; pos[i * 3 + 1] = o.y; pos[i * 3 + 2] = o.z;
        vel[i * 3] = Math.cos(a) * s; vel[i * 3 + 1] = b * s + speed * .3; vel[i * 3 + 2] = Math.sin(a) * s; life[i] = 1;
        base[i * 3] = c[0]; base[i * 3 + 1] = c[1]; base[i * 3 + 2] = c[2];
      }
    },
    update(dt) {
      for (let i = 0; i < n; i++) {
        if (life[i] <= 0) { col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 0; continue; }
        life[i] -= dt * .35; vel[i * 3 + 1] -= dt * 2.2; const d = Math.pow(.2, dt);
        vel[i * 3] *= d; vel[i * 3 + 1] *= d; vel[i * 3 + 2] *= d;
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        const l = Math.max(0, life[i]); col[i * 3] = base[i * 3] * l; col[i * 3 + 1] = base[i * 3 + 1] * l; col[i * 3 + 2] = base[i * 3 + 2] * l;
      }
      g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
    }
  };
}
