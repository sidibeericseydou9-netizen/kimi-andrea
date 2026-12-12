/* Assemblage du monde + mise à jour par image */
function createWorld(scene, renderer, mobile) {
  const V3 = THREE.Vector3, P = buildPath();
  let pu = .4, pt = P.curve.getPointAt(pu), tn = P.curve.getTangentAt(pu);
  POND = { x: pt.x + tn.z * 17, z: pt.z - tn.x * 17, r: 8 };   // côté gauche du chemin
  const sky = buildSky(scene);
  buildGround(scene, P); buildForest(scene, P, mobile); buildMushrooms(scene, P, mobile);
  const pondMat = buildPond(scene, POND);
  const fly = buildDrift(scene, mobile ? 110 : 200, 'fly'), petals = buildDrift(scene, mobile ? 70 : 130, 'petal');

  // 4 lanternes-messages
  const stations = [.2, .4, .6, .8].map((u, i) => {
    const p = P.curve.getPointAt(u), t = P.curve.getTangentAt(u), sg = i % 2 ? -1 : 1;
    const lp = new V3(p.x - t.z * 3.6 * sg, 0, p.z + t.x * 3.6 * sg);
    const L = buildLantern(scene, lp, 1.3);
    L.u = u; L.pathPos = p.clone(); L.done = false; return L;
  });

  // sanctuaire
  const sU = .955, sC = P.curve.getPointAt(sU), sT = P.curve.getTangentAt(sU); sT.y = 0; sT.normalize();
  const endP = P.curve.getPointAt(1), endT = P.curve.getTangentAt(1);
  buildTorii(scene, endP, endT);
  const disk = new THREE.Mesh(new THREE.CircleGeometry(13, 40), new THREE.MeshBasicMaterial(AddMat({ map: GLOWTEX, color: 0x7fa6ff, opacity: .45 })));
  disk.rotation.x = -Math.PI / 2; disk.position.set(sC.x, .08, sC.z); scene.add(disk);
  [-1, 1].forEach(sg => { const lp = new V3(sC.x - sT.z * 7 * sg, 0, sC.z + sT.x * 7 * sg); const L = buildLantern(scene, lp, 1.6); L.target = 1; L.lit = 1; L.glowMat.size = 9; L.glowMat.opacity = .8; L.lamp.material.color.set(0xe6efff); });
  const gift = buildGift(scene); gift.group.position.set(sC.x - sT.x * 3.4, 0, sC.z - sT.z * 3.4);
  const heart = buildHeart(scene);
  heart.center.set(sC.x + sT.x * 16, 15, sC.z + sT.z * 16); heart.side.set(-sT.z, 0, sT.x); heart.fwd = sT.clone();
  heart.origin.set(gift.group.position.x, 1, gift.group.position.z);
  const burst = buildBurst(scene);

  const col = new THREE.Color(), litCol = new THREE.Color(0xe6efff), darkCol = new THREE.Color(0x1c2658), tmp = new V3();
  return {
    P, stations, sanc: { center: sC, tangent: sT }, gift, burst, heart,
    setScale(h) { fly.uniforms.uScale.value = h * .5; petals.uniforms.uScale.value = h * .5; },
    lightStation(i) { const s = stations[i]; s.target = 1; burst.emit(s.top, 60, 3.2, false); },
    openGift() {
      gift.target = 1; heart.target = 1;
      tmp.set(gift.group.position.x, 1.2, gift.group.position.z);
      burst.emit(tmp, 220, 7, true); setTimeout(() => burst.emit(tmp, 160, 9, true), 700); setTimeout(() => burst.emit(tmp, 160, 6, true), 1500);
    },
    update(t, dt, center, camPos) {
      sky.sky.position.copy(camPos); sky.mat.uniforms.uTime.value = t; pondMat.uniforms.uTime.value = t;
      fly.uniforms.uTime.value = t; petals.uniforms.uTime.value = t; fly.uniforms.uCenter.value.copy(center); petals.uniforms.uCenter.value.copy(center);
      stations.forEach(s => {
        s.lit += (s.target - s.lit) * Math.min(1, dt * 2.2);
        s.lamp.material.color.copy(darkCol).lerp(litCol, s.lit);
        s.glowMat.size = 9 * s.lit * (1 + Math.sin(t * 3 + s.u * 20) * .05); s.glowMat.opacity = .85 * s.lit;
      });
      gift.open += (gift.target - gift.open) * Math.min(1, dt * 1.6);
      gift.lid.rotation.x = -gift.open * 1.9; gift.beam.material.opacity = gift.open * .22; gift.glow.size = 1 + gift.open * 9; gift.glow.opacity = .5 + gift.open * .5;
      if (heart.target) {
        heart.t = Math.min(1, heart.t + dt * .17);
        const pa = heart.pts.geometry.attributes.position.array, c = heart.center, sd = heart.side, f = heart.fwd, o = heart.origin;
        for (let i = 0; i < heart.n; i++) {
          const u = Math.max(0, Math.min(1, (heart.t - heart.delay[i] * .5) / .5)), e = u * u * (3 - 2 * u);
          const tx = c.x + sd.x * heart.tg[i * 3] + f.x * heart.tg[i * 3 + 2], ty = c.y + heart.tg[i * 3 + 1], tz = c.z + sd.z * heart.tg[i * 3] + f.z * heart.tg[i * 3 + 2];
          const w = Math.sin(e * Math.PI) * 3, ph = i * .7 + t;
          pa[i * 3] = o.x + (tx - o.x) * e + Math.cos(ph) * w * (1 - e + .02); pa[i * 3 + 1] = o.y + (ty - o.y) * e + Math.sin(ph * 1.3) * (e > .99 ? .06 : w * .5); pa[i * 3 + 2] = o.z + (tz - o.z) * e + Math.sin(ph) * w * (1 - e + .02);
        }
        heart.pts.geometry.attributes.position.needsUpdate = true;
        heart.mat.opacity = Math.min(1, heart.t * 3); heart.mat.size = 1.15 + Math.sin(t * 2.4) * .12;
      }
      burst.update(dt);
    }
  };
}
