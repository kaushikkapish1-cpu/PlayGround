import * as THREE from 'three';

const $ = (s) => document.querySelector(s);
const canvas = $('#arena');
const scene = new THREE.Scene();
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
renderer.setClearColor(0x11151e, 1);
const camera = new THREE.PerspectiveCamera(43, window.innerWidth / window.innerHeight, 0.1, 120);
const clock = new THREE.Clock();
scene.fog = new THREE.FogExp2(0x11151e, 0.021);
scene.background = new THREE.Color(0x11151e);

const mats = {};
function mat(name, color, roughness = .72, metalness = 0, extra = {}) {
  if (!mats[name]) mats[name] = new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  return mats[name];
}
const stone = mat('stone', 0x4d4647), stoneLight = mat('stoneLight', 0x71605a), stoneDark = mat('stoneDark', 0x27282f), floorMat = mat('floor', 0x55463c, .86), gold = mat('gold', 0xd8a54e, .35, .72), goldLight = mat('goldLight', 0xf0cd7a, .3, .62), leather = mat('leather', 0x5c3024), skin = mat('skin', 0xa86847), darkSkin = mat('darkSkin', 0x75442f), cloth = mat('cloth', 0x8e292b), tealCloth = mat('tealCloth', 0x276d68), blueCloth = mat('blueCloth', 0x344c79), ivory = mat('ivory', 0xd7c9a9), steel = mat('steel', 0x89949c, .28, .8), steelDark = mat('steelDark', 0x343b43, .32, .75), redGlow = new THREE.MeshBasicMaterial({ color: 0xff5238 });
scene.add(new THREE.HemisphereLight(0x99b1d1, 0x251915, 1.75));
const moonLight = new THREE.DirectionalLight(0xb7cef4, 3.1); moonLight.position.set(-5, 13, 7); moonLight.castShadow = true; moonLight.shadow.mapSize.set(2048, 2048); moonLight.shadow.camera.left = -13; moonLight.shadow.camera.right = 13; moonLight.shadow.camera.top = 13; moonLight.shadow.camera.bottom = -13; moonLight.shadow.bias = -.00015; moonLight.shadow.normalBias = .018; scene.add(moonLight);
const warmFill = new THREE.PointLight(0xff9a53, 38, 16, 2); warmFill.position.set(1, 3.2, 1); scene.add(warmFill);
const stage = new THREE.Group(); scene.add(stage);
let arenaKey = 'amber', fighters = [], selectedCharacter = 'veer', selectedWeapon = 'talwar', gameStarted = false, paused = false, gameOver = false, elapsed = 0, shake = 0, soundOn = true, audioContext = null;
let particleGroup = new THREE.Group(); scene.add(particleGroup);
const keys = Object.create(null), touch = { left: false, right: false, attack: false, block: false };
const weaponData = { talwar: { name: 'TALWAR', damage: 13, reach: 1.65, cooldown: .58, mass: 1, icon: '⚔' }, spear: { name: 'SPEAR', damage: 17, reach: 2.18, cooldown: .94, mass: 1.35, icon: '⟋' }, gada: { name: 'GADA', damage: 23, reach: 1.7, cooldown: 1.12, mass: 1.9, icon: '✦' } };
const characterData = {
  veer: { name: 'VEER SINGH', title: 'THE WARDEN', color: cloth, trim: gold, skin, speed: 4.25, power: 1, icon: 'V' },
  tara: { name: 'TARA DEVI', title: 'THE FALCON', color: tealCloth, trim: goldLight, skin: mat('taraSkin', 0xb7775a), speed: 5.2, power: .88, icon: 'T' },
  arjun: { name: 'ARJUN RATHORE', title: 'THE IRON WALL', color: blueCloth, trim: ivory, skin: darkSkin, speed: 3.8, power: 1.17, icon: 'A' },
  raana: { name: 'RAANA KESAR', title: 'THE RIVAL', color: mat('rivalCloth', 0x422b3d), trim: mat('rivalTrim', 0xb8895b), skin: darkSkin, speed: 4.08, power: 1.04, icon: 'R' }
};

function box(parent, size, material, pos, opts = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...pos); mesh.castShadow = opts.shadow !== false; mesh.receiveShadow = true;
  if (opts.rotation) mesh.rotation.set(...opts.rotation);
  parent.add(mesh); return mesh;
}
function sphere(parent, radius, material, pos, scale = [1, 1, 1], seg = 16) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, seg, Math.max(8, seg >> 1)), material);
  mesh.position.set(...pos); mesh.scale.set(...scale); mesh.castShadow = true; parent.add(mesh); return mesh;
}
function cylinder(parent, rt, rb, h, material, pos, seg = 12, rotation) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material); mesh.position.set(...pos); if (rotation) mesh.rotation.set(...rotation); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
}
function makeFloor() {
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(11.6, 12.2, .5, 96), floorMat); floor.position.y = -.36; floor.receiveShadow = true; floor.castShadow = true; stage.add(floor);
  const inset = new THREE.Mesh(new THREE.CylinderGeometry(8.7, 8.7, .035, 64), mat('inset', 0x594a41, .5)); inset.position.y = -.09; inset.receiveShadow = true; stage.add(inset);
  const edge = new THREE.Mesh(new THREE.TorusGeometry(8.45, .045, 8, 96), gold); edge.rotation.x = Math.PI / 2; edge.position.y = -.06; stage.add(edge);
  for (let r = 0; r < 2; r++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(5.7 + r * .38, .018, 6, 96), mat(`ring${r}`, r ? 0x8e6d49 : 0x846947)); ring.rotation.x = Math.PI / 2; ring.position.y = -.055 + r * .002; stage.add(ring);
  }
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8, r = 6.35;
    const mark = box(stage, [.36, .018, .035], mat(`inlay${i}`, 0x8f704f, .4, .2), [Math.cos(a) * r, -.05, Math.sin(a) * r], { shadow: false }); mark.rotation.y = -a;
  }
}
function addTorch(x, z, scale = 1) {
  const holder = new THREE.Group(); holder.position.set(x, 0, z); holder.scale.setScalar(scale); stage.add(holder);
  cylinder(holder, .08, .11, 1.25, steelDark, [0, .66, 0]);
  cylinder(holder, .24, .12, .13, gold, [0, 1.3, 0]);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xff9a43 });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(.15, .55, 7), flameMat); flame.position.y = 1.62; holder.add(flame);
  const inner = new THREE.Mesh(new THREE.ConeGeometry(.075, .32, 6), new THREE.MeshBasicMaterial({ color: 0xffdd8a })); inner.position.set(0, 1.57, .025); holder.add(inner);
  const light = new THREE.PointLight(0xff8a42, 3.4, 8, 2); light.position.set(0, 1.55, .1); holder.add(light);
  return { holder, flame, light, phase: Math.random() * 6 };
}
const torches = [];
function makeArchitecture(key) {
  const palette = key === 'amber' ? [0x685044, 0x423633, 0x9a704e] : key === 'moon' ? [0x747178, 0x393a46, 0xa29ba0] : [0x455b70, 0x242d43, 0x7889a0];
  const wallMat = mat(`wall_${key}`, palette[0], .9), trimMat = mat(`trim_${key}`, palette[2], .67), darkMat = mat(`dark_${key}`, palette[1], .92);
  box(stage, [32, 10, .8], wallMat, [0, 4.3, -9]);
  box(stage, [32, 1.3, .8], trimMat, [0, 9.5, -9]);
  for (let i = -5; i <= 5; i++) {
    const x = i * 2.85;
    cylinder(stage, .12, .16, 5.2, trimMat, [x, 2.6, -8.46], 10);
    cylinder(stage, .23, .23, .22, trimMat, [x, .16, -8.46], 10);
    cylinder(stage, .22, .22, .24, trimMat, [x, 5.2, -8.46], 10);
    const arch = new THREE.Mesh(new THREE.TorusGeometry(1.28, .15, 8, 24, Math.PI), trimMat);
    arch.position.set(x, 5.05, -8.46); arch.rotation.z = Math.PI; arch.castShadow = true; stage.add(arch);
    box(stage, [.14, 1.4, .25], darkMat, [x, 6.1, -8.51]);
    const slit = box(stage, [.08, .55, .16], gold, [x, 6.15, -8.34], { shadow: false }); slit.material = new THREE.MeshBasicMaterial({ color: key === 'blue' ? 0x97b9ff : 0xffb05c });
  }
  for (const x of [-14.5, 14.5]) {
    box(stage, [3, 12, 3], darkMat, [x, 5, -8]);
    box(stage, [3.6, .5, 3.6], trimMat, [x, 11.2, -8]);
    cylinder(stage, .78, 1.2, 2, trimMat, [x, 12.15, -8], 8);
    cylinder(stage, .09, .09, 2.5, gold, [x, 14, -8], 8);
    const pennant = new THREE.Mesh(new THREE.ConeGeometry(.48, 1.5, 4), key === 'blue' ? blueCloth : cloth); pennant.position.set(x, 15, -8); pennant.rotation.y = Math.PI / 4; stage.add(pennant);
  }
  for (let side of [-1, 1]) {
    box(stage, [1.2, 5, 17], wallMat, [side * 11.2, 2.5, -.8]);
    for (let z of [-6, -2, 2, 6]) {
      box(stage, [1.5, .25, 1.2], trimMat, [side * 11.2, 5.2, z]);
      cylinder(stage, .12, .16, 3.8, trimMat, [side * 10.5, 1.9, z], 10);
    }
  }
  // Carved stone rosettes and shield-shaped heraldry lend a lived-in fort silhouette.
  for (let i = -4; i <= 4; i += 2) {
    const shield = new THREE.Mesh(new THREE.OctahedronGeometry(.42, 0), i % 4 ? gold : trimMat); shield.position.set(i * 1.35, 3.3, -8.38); shield.scale.set(.8, 1.2, .35); stage.add(shield);
  }
  torches.length = 0;
  for (const x of [-8, -4, 4, 8]) torches.push(addTorch(x, -6.9, .88));
  for (const x of [-10.2, 10.2]) torches.push(addTorch(x, 1.1, .9));
}
function setArena(key) {
  arenaKey = key;
  while (stage.children.length) { const o = stage.children.pop(); if (o.geometry) o.geometry.dispose(); }
  torches.length = 0;
  makeFloor(); makeArchitecture(key);
  const hues = { amber: [0x11151e, 0x283244], moon: [0x101521, 0x303447], blue: [0x0b1020, 0x1e2b50] }[key];
  scene.background.setHex(hues[0]); scene.fog.color.setHex(hues[0]);
  warmFill.color.setHex(key === 'blue' ? 0x6e9dff : key === 'moon' ? 0xffb96e : 0xff9a53);
  moonLight.color.setHex(key === 'amber' ? 0xa6c8ff : key === 'moon' ? 0xd0d5ff : 0x92b7ff);
  if (!scene.getObjectByName('stars')) {
    const pos = new Float32Array(660);
    for (let i = 0; i < 220; i++) { pos[i * 3] = (Math.random() - .5) * 70; pos[i * 3 + 1] = 10 + Math.random() * 24; pos[i * 3 + 2] = -24 + Math.random() * 23; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const star = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xd6d9e8, size: .075, transparent: true, opacity: .8 })); star.name = 'stars'; scene.add(star);
  }
  buildMoon();
}
function buildMoon() {
  let moon = scene.getObjectByName('moon');
  if (moon) { scene.remove(moon); moon.geometry.dispose(); }
  const oldHalo = scene.getObjectByName('moon-halo'); if (oldHalo) scene.remove(oldHalo);
  moon = new THREE.Mesh(new THREE.SphereGeometry(1.4, 24, 16), new THREE.MeshBasicMaterial({ color: arenaKey === 'blue' ? 0xabc5ff : 0xd6d0c2 })); moon.position.set(-8, 13.2, -20); moon.name = 'moon'; scene.add(moon);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(1.8, 20, 12), new THREE.MeshBasicMaterial({ color: 0x829cc6, transparent: true, opacity: .1, side: THREE.BackSide })); halo.position.copy(moon.position); halo.name = 'moon-halo'; scene.add(halo);
}
function createWeapon(parent, type, trim) {
  const weapon = new THREE.Group();
  if (type === 'spear') {
    cylinder(weapon, .045, .05, 2.35, leather, [0, .48, 0], 8);
    cylinder(weapon, .16, 0, .66, steel, [0, 1.97, 0], 8);
    cylinder(weapon, 0, .14, .3, gold, [0, 1.49, 0], 8);
    sphere(weapon, .07, trim, [0, -.72, 0], [1, .7, 1], 10);
  } else if (type === 'gada') {
    cylinder(weapon, .06, .07, 1.24, leather, [0, .16, 0], 10);
    cylinder(weapon, .17, .14, .16, gold, [0, .64, 0], 10);
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(.38, 1), steel); head.position.set(0, .98, 0); head.scale.set(.82, 1.08, .82); head.castShadow = true; weapon.add(head);
    sphere(weapon, .095, goldLight, [0, 1.37, 0], [1, .7, 1]);
    cylinder(weapon, .12, .12, .12, gold, [0, -.48, 0], 10);
  } else {
    cylinder(weapon, .055, .065, .43, leather, [0, -.28, 0], 10);
    cylinder(weapon, .075, .075, .08, gold, [0, -.49, 0], 10);
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(-.035, -.05); bladeShape.lineTo(-.09, .12); bladeShape.quadraticCurveTo(-.15, .95, -.02, 1.72); bladeShape.lineTo(.11, 1.83); bladeShape.lineTo(.09, 1.05); bladeShape.quadraticCurveTo(.12, .42, .035, .12); bladeShape.closePath();
    const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(bladeShape, { depth: .035, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: .025, bevelThickness: .018 }), steel); blade.position.z = -.02; blade.castShadow = true; weapon.add(blade);
    box(weapon, [.43, .065, .13], gold, [0, -.04, 0]); sphere(weapon, .095, goldLight, [0, -.04, 0], [1, .85, .8]);
  }
  parent.add(weapon); weapon.rotation.z = -.14; return weapon;
}
function buildFighter(character, weaponType, isPlayer) {
  const data = characterData[character], root = new THREE.Group(); root.position.set(isPlayer ? -.2 : .35, 0, isPlayer ? 2.55 : -2.55); root.rotation.y = isPlayer ? 0 : Math.PI; stage.add(root);
  const body = new THREE.Group(); root.add(body);
  const robe = cylinder(body, .48, .34, .82, data.color, [0, 1.22, 0], 12); robe.scale.x = 1.05;
  cylinder(body, .42, .47, .12, data.trim, [0, 1.63, 0], 12);
  cylinder(body, .5, .37, .13, mat(`belt_${character}`, 0x34251e, .82), [0, 1.39, 0], 12);
  box(body, [.54, .1, .54], data.trim, [0, 1.39, 0]);
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(.31, .45, .68, 8), steelDark); chest.position.set(0, 2.02, 0); chest.castShadow = true; body.add(chest);
  box(body, [.13, .52, .035], data.trim, [0, 2.02, -.325]);
  for (let side of [-1, 1]) {
    const plate = new THREE.Mesh(new THREE.SphereGeometry(.29, 12, 8), steel); plate.position.set(side * .42, 2.27, 0); plate.scale.set(1, .62, .8); plate.castShadow = true; body.add(plate);
    const medallion = new THREE.Mesh(new THREE.OctahedronGeometry(.14), data.trim); medallion.position.set(side * .44, 2.28, -.21); medallion.scale.set(1, .55, .28); body.add(medallion);
  }
  const neck = cylinder(body, .14, .16, .22, data.skin, [0, 2.36, 0]);
  const head = sphere(body, .29, data.skin, [0, 2.65, 0], [.88, 1.08, .82], 28);
  // Subtle modeled facial features give the figures distinct, readable silhouettes.
  sphere(body, .047, mat(`nose_${character}`, 0x8d4f39, .62), [0, 2.63, -.275], [.75, 1.25, .7], 12);
  box(body, [.22, .018, .025], mat(`mouth_${character}`, 0x542a27), [0, 2.48, -.247]);
  sphere(body, .034, mat(`brow_${character}`, 0x241713), [0, 2.81, -.245], [1.5, .48, .6], 10);
  for (let side of [-1, 1]) {
    sphere(body, .038, mat(`ear_${character}`, 0x9b6248), [side * .263, 2.66, -.02], [.45, 1, .7], 12);
  }
  for (let side of [-1, 1]) {
    const eyelid = sphere(body, .055, mat(`eyeWhite_${character}`, 0xd8c8b3), [side * .105, 2.68, -.25], [1.15, .7, .38], 12);
    eyelid.rotation.z = side * .08;
    sphere(body, .026, mat(`pupil_${character}`, 0x171314), [side * .105, 2.68, -.287], [1, 1, .55], 10);
  }
  const turbanBase = sphere(body, .34, data.color, [0, 2.94, .015], [1, .48, .98], 24);
  for (let i = 0; i < 5; i++) {
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(.255 - i * .012, .035, 8, 24), i % 2 ? data.color : data.trim);
    wrap.position.set(0, 2.91 + i * .055, -.01); wrap.scale.z = .76; wrap.rotation.x = -.08 + i * .025; body.add(wrap);
  }
  const turbanBand = new THREE.Mesh(new THREE.TorusGeometry(.25, .052, 8, 20), data.trim); turbanBand.position.set(0, 2.91, -.02); body.add(turbanBand);
  sphere(body, .09, goldLight, [0, 3.08, -.16], [1, 1.15, .55], 12);
  sphere(body, .055, new THREE.MeshBasicMaterial({ color: 0x85d4d0 }), [0, 3.11, -.185], [1, 1, .6], 10);
  for (let side of [-1, 1]) {
    box(body, [.13, .035, .035], mat(`browLine_${character}`, 0x241713), [side * .105, 2.75, -.246]);
  }
  const sash = box(body, [.11, .77, .05], data.trim, [.24, 1.94, -.325]); sash.rotation.z = -.34;
  const arms = [], legs = [];
  for (let side of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(side * .55, 2.22, 0); body.add(arm); arms.push(arm);
    sphere(arm, .24, steelDark, [side * .02, -.12, 0], [1, 1.15, .95]);
    const upper = cylinder(arm, .15, .18, .48, data.color, [side * .03, -.43, 0]); upper.rotation.z = -side * .08;
    sphere(arm, .18, data.trim, [side * .02, -.72, 0], [1, .52, 1]);
    cylinder(arm, .105, .13, .43, steelDark, [side * .02, -.95, 0]);
    const hand = sphere(arm, .12, data.skin, [side * .02, -1.2, -.015], [1, .85, 1]);
    if (side === 1) { const weapon = createWeapon(arm, weaponType, data.trim); weapon.position.set(.03, -1.22, -.04); }
    const leg = new THREE.Group(); leg.position.set(side * .23, .95, 0); body.add(leg); legs.push(leg);
    cylinder(leg, .12, .16, .47, data.color, [0, -.23, 0]);
    cylinder(leg, .105, .12, .42, steelDark, [0, -.66, 0]);
    box(leg, [.26, .15, .42], leather, [0, -.92, -.08]);
    box(leg, [.27, .055, .44], data.trim, [0, -.84, -.08]);
  }
  const cape = new THREE.Mesh(new THREE.ConeGeometry(.48, .92, 4), character === 'tara' ? tealCloth : data.color); cape.position.set(0, 1.88, .3); cape.rotation.x = -.14; cape.scale.set(1, 1, .55); cape.castShadow = true; body.add(cape);
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { root, body, arms, legs, hp: 100, maxHp: 100, vx: 0, vz: 0, vy: 0, grounded: true, attackTimer: 0, cooldown: 0, attackHit: false, block: false, hitFlash: 0, stun: 0, dodge: 0, character, weaponType, isPlayer, data, anim: Math.random() * 4, alive: true };
}
function resetFighters() {
  for (const f of fighters) stage.remove(f.root);
  fighters = [buildFighter(selectedCharacter, selectedWeapon, true), buildFighter('raana', 'talwar', false)];
  fighters[0].root.position.set(-.35, 0, 1.95); fighters[1].root.position.set(.35, 0, -1.95);
  fighters[1].hp = 100; fighters[0].hp = 100; gameOver = false;
}
const arenaNames = { amber: 'AMBER FORT', moon: 'MOON GATE', blue: 'BLUE PALACE' };
function updateHud() {
  const p = fighters[0], e = fighters[1]; if (!p || !e) return;
  $('#player-health').style.width = `${Math.max(0, p.hp)}%`; $('#enemy-health').style.width = `${Math.max(0, e.hp)}%`;
  $('#player-health-text').textContent = Math.ceil(p.hp); $('#enemy-health-text').textContent = Math.ceil(e.hp);
  $('#player-name').textContent = p.data.name; $('#player-icon').textContent = p.data.icon; $('#enemy-name').textContent = e.data.name;
  $('#weapon-label').textContent = weaponData[p.weaponType].name; $('#weapon-icon').textContent = weaponData[p.weaponType].icon;
}
function showToast(message) {
  const toast = $('#toast'); toast.textContent = message; toast.classList.add('show'); clearTimeout(showToast.timer); showToast.timer = setTimeout(() => toast.classList.remove('show'), 1150);
}
function sound(freq = 180, duration = .1, type = 'triangle', volume = .035) {
  if (!soundOn) return;
  try {
    audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioContext.createOscillator(), gain = audioContext.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, audioContext.currentTime); osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * .53), audioContext.currentTime + duration);
    gain.gain.setValueAtTime(volume, audioContext.currentTime); gain.gain.exponentialRampToValueAtTime(.001, audioContext.currentTime + duration);
    osc.connect(gain); gain.connect(audioContext.destination); osc.start(); osc.stop(audioContext.currentTime + duration);
  } catch { /* Audio is an optional flourish; combat never depends on it. */ }
}
function burstAt(position, color, count = 12, size = .06, speed = 3) {
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(size * (.5 + Math.random()), 0), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .95 }));
    mesh.position.copy(position); mesh.userData.velocity = new THREE.Vector3((Math.random() - .5) * speed, Math.random() * speed * .72, (Math.random() - .5) * speed);
    mesh.userData.life = .28 + Math.random() * .32; particleGroup.add(mesh);
  }
}
function slashArc(fighter, blocked = false) {
  const pos = fighter.root.position.clone(); pos.y += 2.05; pos.z += fighter.isPlayer ? -.72 : .72; pos.x += fighter.isPlayer ? .42 : -.42;
  const color = blocked ? 0xffd989 : fighter.weaponType === 'gada' ? 0xff9b58 : 0xe7f3ff;
  const curve = new THREE.EllipseCurve(0, 0, .72, .42, -.85, 1.35, false, 0);
  const points = curve.getPoints(22).map(p => new THREE.Vector3(p.x, p.y, 0));
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color, transparent: true, opacity: .95 })); line.position.copy(pos); line.rotation.y = fighter.isPlayer ? -.2 : Math.PI + .2; line.userData.life = .19; line.userData.arc = true; particleGroup.add(line);
}
function beginAttack(fighter) {
  if (!fighter || fighter.cooldown > 0 || fighter.stun > 0 || fighter.dodge > 0 || !fighter.alive) return;
  fighter.attackTimer = fighter.weaponType === 'gada' ? .74 : fighter.weaponType === 'spear' ? .63 : .52;
  fighter.cooldown = weaponData[fighter.weaponType].cooldown; fighter.attackHit = false; fighter.block = false;
  sound(fighter.weaponType === 'gada' ? 115 : 270, .12, 'sawtooth', .018);
}
function beginDodge(fighter, direction = 0) {
  if (!fighter || fighter.dodge > 0 || fighter.stun > 0 || fighter.cooldown > .3 || !fighter.grounded) return;
  fighter.dodge = .36; fighter.vx = direction ? direction * 7.3 : (fighter.isPlayer ? 1 : -1) * 5.2; fighter.vz = fighter.isPlayer ? 2.7 : -2.7; fighter.cooldown = Math.max(fighter.cooldown, .36);
  sound(120, .12, 'triangle', .016);
}
function applyHit(attacker, target) {
  const weapon = weaponData[attacker.weaponType], dist = Math.hypot(target.root.position.x - attacker.root.position.x, target.root.position.z - attacker.root.position.z);
  const reach = weapon.reach + (attacker.weaponType === 'spear' ? 0 : .12);
  if (dist > reach || !target.alive || target.dodge > 0) return;
  const isFacing = Math.abs(target.root.position.x - attacker.root.position.x) < 1.8;
  if (!isFacing) return;
  const damage = weapon.damage * attacker.data.power * (target.block ? .23 : 1) * (target.block && target.stun < .2 ? .54 : 1);
  target.hp = Math.max(0, target.hp - damage); target.stun = target.block ? .12 : .3; target.hitFlash = .2;
  const dx = Math.sign(target.root.position.x - attacker.root.position.x) || (attacker.isPlayer ? 1 : -1);
  target.vx += dx * (target.block ? 1.2 : 3.1 * weapon.mass); target.vz += attacker.isPlayer ? -1.0 : 1.0;
  const impact = target.root.position.clone().add(new THREE.Vector3(0, 2, 0));
  burstAt(impact, target.block ? 0xffd27a : 0xb92836, target.block ? 7 : 16, .055, target.block ? 2.5 : 3.8);
  slashArc(attacker, target.block); shake = target.block ? .12 : .2;
  sound(target.block ? 105 : 82, .18, target.block ? 'square' : 'sawtooth', .035);
  if (target.block) showToast('STEEL ON STEEL');
  else showToast(attacker.weaponType === 'gada' ? 'CRUSHING BLOW' : 'CLEAN STRIKE');
  if (target.hp <= 0) finishDuel(attacker.isPlayer);
  updateHud();
}
function finishDuel(playerWon) {
  if (gameOver) return; gameOver = true;
  const overlay = $('#result-overlay');
  $('#result-kicker').textContent = playerWon ? 'THE DUEL IS DECIDED' : 'THE FORTRESS FALLS SILENT';
  $('#result-title').innerHTML = playerWon ? 'Victory <em>is yours.</em>' : 'Defeat <em>is a teacher.</em>';
  $('#result-copy').textContent = playerWon ? 'The fortress remembers your name.' : 'Rise again. The night is not yet over.';
  $('#duel-time').textContent = `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(Math.floor(elapsed % 60)).padStart(2, '0')}`;
  $('#result-arena').textContent = arenaNames[arenaKey]; overlay.classList.remove('hidden');
}
function animateFighter(f, dt, now) {
  f.cooldown = Math.max(0, f.cooldown - dt); f.stun = Math.max(0, f.stun - dt); f.hitFlash = Math.max(0, f.hitFlash - dt); f.dodge = Math.max(0, f.dodge - dt);
  f.attackTimer = Math.max(0, f.attackTimer - dt);
  f.block = f.isPlayer ? (keys.KeyK || keys.ShiftLeft || keys.ShiftRight || touch.block) : f.block;
  f.vy -= 17 * dt; f.root.position.y += f.vy * dt;
  if (f.root.position.y <= 0) { f.root.position.y = 0; f.vy = 0; f.grounded = true; } else f.grounded = false;
  f.root.position.x += f.vx * dt; f.root.position.z += f.vz * dt;
  f.vx *= Math.exp(-5.3 * dt); f.vz *= Math.exp(-5.3 * dt);
  f.root.position.x = THREE.MathUtils.clamp(f.root.position.x, -7, 7);
  f.root.position.z = f.isPlayer ? THREE.MathUtils.clamp(f.root.position.z, -.25, 4.5) : THREE.MathUtils.clamp(f.root.position.z, -4.5, .25);
  if (f.root.position.y > 0) f.root.rotation.z = Math.sin(now * 12) * .035;
  else f.root.rotation.z *= .8;
  const moving = Math.abs(f.vx) + Math.abs(f.vz) > .3;
  const stride = moving ? Math.sin(now * 9 + f.anim) * .48 : Math.sin(now * 2 + f.anim) * .035;
  f.legs[0].rotation.x = stride; f.legs[1].rotation.x = -stride;
  const attackDuration = f.weaponType === 'gada' ? .74 : f.weaponType === 'spear' ? .63 : .52;
  const attackProgress = f.attackTimer > 0 ? 1 - f.attackTimer / attackDuration : 0;
  if (f.attackTimer > 0) {
    const swing = Math.sin(Math.min(1, attackProgress) * Math.PI);
    f.arms[1].rotation.x = -.25 - swing * 1.18; f.arms[1].rotation.z = -.35 - swing * .58;
    if (!f.attackHit && attackProgress > .44) { f.attackHit = true; applyHit(f, fighters[f.isPlayer ? 1 : 0]); }
  } else if (f.block) { f.arms[1].rotation.x = -.66; f.arms[1].rotation.z = -.54; f.arms[0].rotation.x = -.62; f.arms[0].rotation.z = .5; }
  else { f.arms[1].rotation.x += (Math.sin(now * 2 + f.anim) * .04 - f.arms[1].rotation.x) * .12; f.arms[1].rotation.z *= .82; f.arms[0].rotation.x *= .82; f.arms[0].rotation.z *= .82; }
  f.body.position.y = (f.grounded ? 0 : .1) + Math.sin(now * 3 + f.anim) * (moving ? .025 : .012);
  if (f.hitFlash > 0) f.body.scale.setScalar(1 + Math.sin(now * 40) * .025);
  else f.body.scale.lerp(new THREE.Vector3(1, 1, 1), .2);
}
function updateCombat(dt, now) {
  const player = fighters[0], enemy = fighters[1]; if (!player || !enemy || gameOver) return;
  if (!paused) {
    const ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    const iz = (keys.KeyS || keys.ArrowDown || touch.right ? 1 : 0) - (keys.KeyW || keys.ArrowUp || touch.left ? 1 : 0);
    if (player.stun <= 0 && player.dodge <= 0 && !player.block) {
      player.vx += ix * player.data.speed * dt * 5.5; player.vz += iz * player.data.speed * dt * 4.1;
      player.vx = THREE.MathUtils.clamp(player.vx, -player.data.speed, player.data.speed); player.vz = THREE.MathUtils.clamp(player.vz, -player.data.speed * .72, player.data.speed * .72);
    }
    if (touch.attack) { beginAttack(player); touch.attack = false; }
    const distance = Math.hypot(enemy.root.position.x - player.root.position.x, enemy.root.position.z - player.root.position.z);
    enemy.block = false;
    if (enemy.stun <= 0 && enemy.dodge <= 0) {
      const lane = player.root.position.x - enemy.root.position.x;
      if (distance > 1.78) { enemy.vz += Math.sign(player.root.position.z - enemy.root.position.z) * enemy.data.speed * dt * 2.6; enemy.vx += THREE.MathUtils.clamp(lane, -1.1, 1.1) * dt * 2.6; }
      if (distance < 2.2 && enemy.cooldown > .25 && Math.random() < dt * 1.1) enemy.block = true;
      if (enemy.cooldown <= 0 && distance < 2.05 && Math.random() < dt * 1.8) beginAttack(enemy);
      if (distance < 1.45 && enemy.cooldown <= .2 && Math.random() < dt * .7) beginDodge(enemy, -Math.sign(lane));
      enemy.vx = THREE.MathUtils.clamp(enemy.vx, -enemy.data.speed * .7, enemy.data.speed * .7);
      enemy.vz = THREE.MathUtils.clamp(enemy.vz, -enemy.data.speed * .7, enemy.data.speed * .7);
    }
  }
  animateFighter(player, dt, now); animateFighter(enemy, dt, now);
  if (Math.abs(player.root.position.x - enemy.root.position.x) < .64 && Math.abs(player.root.position.z - enemy.root.position.z) < 1) { const push = Math.sign(player.root.position.x - enemy.root.position.x) || 1; player.root.position.x += push * dt * .45; enemy.root.position.x -= push * dt * .45; }
}
function updateParticles(dt) {
  for (let i = particleGroup.children.length - 1; i >= 0; i--) {
    const p = particleGroup.children[i]; p.userData.life -= dt;
    if (p.userData.arc) { p.material.opacity = Math.max(0, p.userData.life / .19); }
    else { p.userData.velocity.y -= 9 * dt; p.position.addScaledVector(p.userData.velocity, dt); p.scale.multiplyScalar(1 - dt * 1.3); p.material.opacity = Math.max(0, p.userData.life * 2.2); }
    if (p.userData.life <= 0) { particleGroup.remove(p); p.geometry.dispose(); p.material.dispose(); }
  }
}

const cameraTarget = new THREE.Vector3(0, 1.45, 0);
let cameraYaw = 0, cameraPitch = .31, cameraDistance = 13.8, dragging = false, pointerX = 0, pointerY = 0;
function updateCamera(dt) {
  const player = fighters[0], enemy = fighters[1];
  if (gameStarted && player && enemy) {
    cameraTarget.x = THREE.MathUtils.damp(cameraTarget.x, (player.root.position.x + enemy.root.position.x) * .34, 3.2, dt);
    cameraTarget.z = THREE.MathUtils.damp(cameraTarget.z, (player.root.position.z + enemy.root.position.z) * .2, 2.4, dt);
  } else {
    cameraTarget.x = THREE.MathUtils.damp(cameraTarget.x, 0, 2, dt);
    cameraTarget.z = THREE.MathUtils.damp(cameraTarget.z, 0, 2, dt);
  }
  const horizontalDistance = Math.cos(cameraPitch) * cameraDistance;
  const horizontal = Math.sin(cameraYaw) * horizontalDistance;
  const depth = Math.cos(cameraYaw) * horizontalDistance;
  const desired = new THREE.Vector3(cameraTarget.x + horizontal, cameraTarget.y + Math.sin(cameraPitch) * cameraDistance, cameraTarget.z + depth);
  camera.position.lerp(desired, 1 - Math.exp(-4.5 * dt));
  camera.lookAt(cameraTarget);
}
function startDuel() {
  resetFighters(); elapsed = 0; gameOver = false; paused = false; gameStarted = true;
  $('#intro').classList.add('hidden'); $('#hud').classList.remove('hidden');
  $('#pause-overlay').classList.add('hidden'); $('#result-overlay').classList.add('hidden');
  updateHud(); showToast('WASD MOVE · J STRIKE · K GUARD · SPACE DODGE');
  if (audioContext?.state === 'suspended') audioContext.resume();
}
function returnToCourtyard() {
  gameStarted = false; paused = false; gameOver = false;
  $('#pause-overlay').classList.add('hidden'); $('#result-overlay').classList.add('hidden');
  $('#hud').classList.add('hidden'); $('#intro').classList.remove('hidden');
  resetFighters(); elapsed = 0; updateHud();
}
function togglePause(force) {
  if (!gameStarted || gameOver) return;
  paused = typeof force === 'boolean' ? force : !paused;
  $('#pause-overlay').classList.toggle('hidden', !paused);
}
function bindChoiceButtons(container, attribute, onChoose) {
  const parent = $(container);
  parent.addEventListener('click', (event) => {
    const button = event.target.closest(`button[${attribute}]`);
    if (!button) return;
    parent.querySelectorAll('button').forEach((item) => item.classList.toggle('active', item === button));
    onChoose(button.getAttribute(attribute));
  });
}
bindChoiceButtons('#character-picks', 'data-character', (value) => { selectedCharacter = value; resetFighters(); updateHud(); });
bindChoiceButtons('#weapon-picks', 'data-weapon', (value) => { selectedWeapon = value; resetFighters(); updateHud(); });
bindChoiceButtons('#arena-picks', 'data-arena', (value) => { setArena(value); resetFighters(); updateHud(); });
$('#enter-arena').addEventListener('click', startDuel);
$('#rematch-button').addEventListener('click', startDuel);
$('#resume-button').addEventListener('click', () => togglePause(false));
$('#pause-button').addEventListener('click', () => togglePause());
$('#leave-button').addEventListener('click', returnToCourtyard);
$('#loadout-button').addEventListener('click', returnToCourtyard);
$('#sound-toggle').addEventListener('click', () => {
  soundOn = !soundOn; $('#sound-toggle').classList.toggle('muted', !soundOn);
  $('#sound-toggle').textContent = soundOn ? '♪' : '×';
  if (soundOn) sound(440, .08, 'sine', .02);
});
window.addEventListener('keydown', (event) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
  keys[event.code] = true;
  if (event.repeat) return;
  if (event.code === 'KeyJ' || event.code === 'Enter') beginAttack(fighters[0]);
  if (event.code === 'Space') beginDodge(fighters[0]);
  if (event.code === 'Escape' || event.code === 'KeyP') togglePause();
});
window.addEventListener('keyup', (event) => { keys[event.code] = false; });
window.addEventListener('blur', () => { for (const key of Object.keys(keys)) keys[key] = false; dragging = false; });
$('#mobile-controls').addEventListener('pointerdown', (event) => {
  const button = event.target.closest('[data-control]'); if (!button) return;
  event.preventDefault(); button.setPointerCapture?.(event.pointerId);
  const control = button.dataset.control;
  if (control === 'attack') { touch.attack = true; beginAttack(fighters[0]); }
  else if (control === 'dodge') beginDodge(fighters[0]);
  else touch[control] = true;
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  $('#mobile-controls').addEventListener(type, (event) => {
    const control = event.target.closest('[data-control]')?.dataset.control;
    if (control && control !== 'attack' && control !== 'dodge') touch[control] = false;
  });
}
canvas.addEventListener('pointerdown', (event) => {
  if (event.target !== canvas || (gameStarted && !paused)) return;
  dragging = true; pointerX = event.clientX; pointerY = event.clientY; canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', (event) => {
  if (!dragging) return;
  const dx = event.clientX - pointerX, dy = event.clientY - pointerY;
  pointerX = event.clientX; pointerY = event.clientY;
  cameraYaw -= dx * .006; cameraPitch = THREE.MathUtils.clamp(cameraPitch - dy * .0035, .12, .72);
});
canvas.addEventListener('pointerup', () => { dragging = false; });
canvas.addEventListener('pointercancel', () => { dragging = false; });
canvas.addEventListener('wheel', (event) => { cameraDistance = THREE.MathUtils.clamp(cameraDistance + event.deltaY * .012, 9.5, 19); }, { passive: true });
window.addEventListener('resize', () => {
  const width = window.innerWidth, height = window.innerHeight;
  camera.aspect = width / height; camera.updateProjectionMatrix(); renderer.setSize(width, height);
});

setArena(arenaKey);
resetFighters();
updateHud();
const loading = $('#loading');
requestAnimationFrame(() => { loading.classList.add('done'); setTimeout(() => loading.remove(), 850); });
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), .04), now = clock.elapsedTime;
  if (gameStarted && !paused && !gameOver) { elapsed += dt; updateCombat(dt, now); }
  for (const torch of torches) {
    torch.flame.scale.y = .88 + Math.sin(now * 12 + torch.phase) * .18;
    torch.light.intensity = 3.1 + Math.sin(now * 9 + torch.phase) * .55;
  }
  if (shake > 0) {
    shake = Math.max(0, shake - dt);
    camera.position.x += (Math.random() - .5) * shake * .13;
    camera.position.y += (Math.random() - .5) * shake * .1;
  }
  updateParticles(dt); updateCamera(dt); renderer.render(scene, camera);
}
frame();
