// The harbour. One clock, one pose(): crane, container, doors and camera are all read from a single
// timeline value `t`, so opening can be reversed or interrupted at any moment.
import * as T from './vendor/three.min.js';

const L = 6, W = 1.35, H = 1.45;                 // container size
const BEAM = 7.3, WATER = -1, LEG = 9.4;         // crane beam height, water level, leg distance
const YELLOW = '#f2b51a', STEEL = '#24434d', ROAD = '#31474d';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const inOut = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
const step = (t, a, b) => inOut(clamp((t - a) / (b - a)));
export const DOOR = 2.15, END = 2.6;             // seconds: page starts to open, timeline ends

const CARGO = {
  knn:      { color: '#c93a27', title: 'TUMOR KNN', sub: 'PYTHON  /  SCIKIT-LEARN', at: [-3.35, H, 0] },
  devlet:   { color: '#147a78', title: 'DEVLET-İ ALİYYE', sub: 'JAVASCRIPT  /  THREE.JS', at: [3.35, H, 0] },
  republic: { color: '#1f6cab', title: 'POLITICAL REPUBLIC', sub: 'THREE.JS', at: [0, H * 2, -1.5] },
  check:    { color: '#dfe5e3', title: 'ARBEITSPLATZ-CHECK', sub: 'C#  /  WINDOWS', ship: 0, ink: '#12313b' },
};

function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

function boxes(list, material, shadow = true) {
  const mesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), material, list.length);
  const o = new T.Object3D(), up = new T.Vector3(0, 1, 0), a = new T.Vector3(), b = new T.Vector3();
  list.forEach((d, i) => {
    o.rotation.set(0, 0, 0);
    if (d.from) {                                // a strut between two points
      a.fromArray(d.from); b.fromArray(d.to);
      o.position.lerpVectors(a, b, .5);
      o.scale.set(d.w, a.distanceTo(b), d.w);
      o.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
    } else { o.position.set(d[3], d[4], d[5]); o.scale.set(d[0], d[1], d[2]); }
    o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
    mesh.setColorAt(i, new T.Color(d.c || d[6] || '#ffffff'));
  });
  mesh.castShadow = mesh.receiveShadow = shadow;
  return mesh;
}

function sideTexture(color, title, sub, ink = '#ffffff') {
  const c = document.createElement('canvas'); c.width = 1536; c.height = 372;
  const g = c.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, 1536, 372);
  for (let x = 24; x < 1512; x += 32) {
    g.fillStyle = '#0003'; g.fillRect(x, 26, 9, 320);
    g.fillStyle = '#ffffff20'; g.fillRect(x + 12, 26, 7, 320);
  }
  g.fillStyle = '#00000030'; g.fillRect(0, 0, 1536, 20); g.fillRect(0, 352, 1536, 20);
  if (title) {
    g.fillStyle = ink; g.textBaseline = 'alphabetic';
    let px = 270; do g.font = `850 ${px -= 4}px "Sofia XC"`; while (g.measureText(title).width > 1424);
    g.fillText(title, 56, 236);
    g.font = '750 74px "Sofia XC"'; g.fillText(sub, 62, 322, 1400);
  }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, '#fff'); r.addColorStop(.12, '#ffffffb0'); r.addColorStop(.4, '#ffffff28'); r.addColorStop(1, '#fff0');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(c);
}

function container(def) {
  const g = new T.Group(), th = .06;
  const paint = new T.MeshLambertMaterial({ color: def.color });
  const side = new T.MeshLambertMaterial({ map: sideTexture(def.color, def.title, def.sub, def.ink) });
  const add = (w, h, d, x, y, z, m = paint) => {
    const b = new T.Mesh(new T.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; g.add(b); return b;
  };
  add(L, th, W, 0, -H / 2, 0); add(L, th, W, 0, H / 2, 0);
  const six = m => [paint, paint, paint, paint, m, m];
  add(L, H, th, 0, 0, W / 2, six(side)); add(L, H, th, 0, 0, -W / 2, six(side));
  add(th, H, W, -L / 2, 0, 0);
  const inner = new T.Mesh(new T.BoxGeometry(L - .1, H - .1, W - .1), new T.MeshBasicMaterial({ color: def.color, side: T.BackSide, fog: false }));
  inner.visible = false; g.add(inner);
  g.doors = [-1, 1].map(s => {
    const hinge = new T.Group(); hinge.position.set(L / 2, 0, s * W / 2);
    const leaf = new T.Mesh(new T.BoxGeometry(th, H, W / 2), paint); leaf.position.z = -s * W / 4; leaf.castShadow = true;
    const rods = boxes([[.03, H * .92, .035, .05, 0, -s * W * .16, '#dfe7e4'], [.03, H * .92, .035, .05, 0, -s * W * .36, '#dfe7e4'], [.03, .06, W * .3, .06, -.1, -s * W / 4, '#dfe7e4']], new T.MeshLambertMaterial());
    hinge.add(leaf, rods); hinge.side = s; g.add(hinge); return hinge;
  });
  g.inner = inner;
  return g;
}

const waterShader = {
  name: 'Water',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: { value: 0 }, glow: { value: 1 } },
  vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
    void main(){ vUv = textureMatrix * vec4(position,1.); vW = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time, glow; varying vec4 vUv; varying vec3 vW;
    float wave(vec2 p){ return sin(p.x*1.1+time*.7+sin(p.y*2.3+time*.5)*1.4)*.5 + sin(p.y*5.2-time*1.3+p.x*.6)*.35 + sin(p.y*11.+time*1.9+sin(p.x*2.1)*2.)*.2; }
    void main(){
      vec2 p = vW.xz; float n = wave(p);
      vec4 q = vUv; q.x += n*.16; q.y += n*.42;
      vec4 r = texture2DProj(tDiffuse, q);
      float far = smoothstep(4., 46., cameraPosition.z - vW.z);
      vec3 sky = mix(vec3(.012,.045,.062), vec3(.60,.235,.10)*glow, smoothstep(.35,1.,far));
      vec3 c = mix(sky, r.rgb*.78, clamp(r.a,0.,1.));
      c += vec3(.10,.16,.17)*smoothstep(.72,1.,n)*(1.-far)*.55;
      c = mix(c, vec3(.010,.040,.055), .22);
      gl_FragColor = vec4(c,1.);
      #include <colorspace_fragment>
    }`,
};

export async function createHarbour(canvas, tagBox, onPick) {
  await document.fonts.load('850 100px "Sofia XC"', 'Aİ');
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0, 0);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(); scene.fog = new T.Fog('#8a5a52', 34, 105);
  const camera = new T.PerspectiveCamera(30, 1, .1, 200);
  const rand = rng(81);

  // light: cold sky from the front, the glow of the steelworks from behind
  scene.add(new T.HemisphereLight('#9cc6d0', '#4a2c22', 1.55));
  const key = new T.DirectionalLight('#d8ecf0', 1.7); key.position.set(-9, 15, 17); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0006; key.shadow.normalBias = .03;
  Object.assign(key.shadow.camera, { left: -17, right: 17, top: 14, bottom: -9, near: 1, far: 50 });
  const back = new T.DirectionalLight('#ff8a4a', 2.6); back.position.set(7, 7, -22);
  scene.add(key, back);

  // quay
  const matte = new T.MeshLambertMaterial();
  const quay = [[60, 3, 40, 0, -1.5, -17.4, ROAD], [60, .22, .3, 0, .11, 2.45, '#c9d3d0'], [60, .02, .12, 0, .012, -2.6, '#8fa3a3'], [60, .02, .12, 0, .012, 1.75, '#8fa3a3']];
  for (let x = -28; x <= 28; x += 3.2) quay.push([.34, .5, .34, x, .25, 2.1, '#1b2b30'], [.3, 1.5, .24, x + 1.4, -.95, 2.7, '#141f23']);
  scene.add(boxes(quay, matte));

  // stacks: quiet colours so the two project containers lead
  const dull = ['#6d3b33', '#2f5560', '#49626a', '#7a6a3d', '#39544a', '#5d6f73', '#274754'];
  const stack = [[L, H, W, 0, H / 2, -1.5, '#49626a'], [L, H, W, 0, H * 1.5, -1.5, '#2f5560'], [L, H, W, -3.35, H / 2, 0, '#3b565e'], [L, H, W, 3.35, H / 2, 0, '#5b4038']];
  for (let row = 0; row < 7; row++) for (let i = -5; i <= 5; i++) {
    const n = Math.round(rand() * 1.7 + (Math.abs(i) > 1 ? .8 : .2));
    for (let k = 0; k < n; k++) stack.push([L, H - .05, W, i * 6.6 + (row % 2) * 1.2, H / 2 + k * H, -4.6 - row * 2.6, dull[Math.floor(rand() * dull.length)]]);
  }
  const ribs = new T.MeshLambertMaterial({ map: sideTexture('#ffffff') });
  scene.add(boxes(stack, ribs));

  // portal crane
  const c = [], y = BEAM, s = (from, to, w = .12) => c.push({ from, to, w, c: YELLOW });
  for (const z of [-.75, .75]) {
    c.push([27, .26, .2, 0, y, z, YELLOW], [27, .16, .16, 0, y + 1.25, z, YELLOW]);
    for (let x = -13.2; x < 13; x += 1.65) { s([x, y, z], [x + .825, y + 1.25, z], .08); s([x + .825, y + 1.25, z], [x + 1.65, y, z], .08); }
  }
  for (let x = -13.4; x <= 13.5; x += 3.35) c.push([.12, .12, 1.6, x, y + 1.25, 0, YELLOW]);
  for (const x of [-LEG, LEG]) {
    for (const z of [-1, 1]) { s([x, .5, z * 2.1], [x, y, z * .8], .34); c.push([1.1, .5, .5, x, .3, z * 2.1, '#1b2b30']); }
    c.push([.26, .26, 3.4, x, 2.6, 0, YELLOW]); s([x, 2.6, 1.6], [x, 5.4, -1], .12); s([x, 2.6, -1.6], [x, 5.4, 1], .12);
  }
  c.push([1.7, 1.15, 1.7, LEG - .1, y - 1.1, 1.75, '#dfe7e4'], [1.72, .5, 1.72, LEG - .1, y - .98, 1.76, '#16313a']);
  scene.add(boxes(c, matte));

  // trolley, cables, spreader
  const trolley = new T.Group(); trolley.position.y = y - .1;
  trolley.add(boxes([[2.2, .4, 1.9, 0, -.12, 0, '#16313a'], [1.2, .5, 1.1, 0, .25, 0, '#dfe7e4']], matte));
  const cables = boxes([-1.6, 1.6].flatMap(x => [-.4, .4].map(z => [.045, 1, .045, x, -.5, z, '#0d1f25'])), matte, false);
  const spreader = new T.Group();
  spreader.add(boxes([[4.6, .16, .3, 0, 0, 0, YELLOW], [.24, .2, W, -L / 2 + .2, -.04, 0, YELLOW], [.24, .2, W, L / 2 - .2, -.04, 0, YELLOW], [L - .3, .12, .16, 0, 0, 0, YELLOW], [3.4, .3, .8, 0, .16, 0, '#16313a']], matte));
  scene.add(trolley, cables, spreader);

  // steelworks on the horizon
  const dark = new T.MeshBasicMaterial({ color: '#2b2a31', fog: false });
  const works = [[130, 2.4, 2, 0, 1.2, -72], [8, 6, 5, -25, 3, -70], [3.6, 9.4, 5, -18, 4.7, -70], [5, 7.4, 5, -13.5, 3.7, -70], [18, 4.6, 4, 13, 2.3, -72], [5, 7.6, 4, 27, 3.8, -72], [14, 4, 4, 41, 2, -72], [16, 4.4, 4, -45, 2.2, -72]].map(d => [...d, '#fff']);
  works.push({ from: [-31, 1, -69], to: [-18.5, 9.6, -69], w: .6 }, { from: [4, 3, -71], to: [13, 7.4, -71], w: .4 });
  scene.add(boxes(works, dark, false));
  const chimneys = [[-37, 11], [-34, 12.4], [20, 10], [33.5, 12.6], [36.5, 11], [-8, 9.6], [2, 8.6], [48, 11], [-52, 10]];
  for (const [x, h] of chimneys) { const m = new T.Mesh(new T.CylinderGeometry(.5, .85, h, 10), dark); m.position.set(x, h / 2, -73); scene.add(m); }

  const glow = glowTexture();
  const light = (color, size, x, yy, z, o = 1, fog = false) => {
    const m = new T.Sprite(new T.SpriteMaterial({ map: glow, color, transparent: true, opacity: o, blending: T.AdditiveBlending, depthWrite: false, fog }));
    m.scale.setScalar(size); m.position.set(x, yy, z); scene.add(m); return m;
  };
  const furnace = light('#ff7a35', 54, -15, 5, -76, .8);
  const beacons = chimneys.map(([x, h]) => light('#ff4a35', 2.4, x, h + .3, -72, .9));
  const smoke = Array.from({ length: 14 }, (_, i) => {
    const m = new T.Sprite(new T.SpriteMaterial({ map: glow, color: '#d98a68', transparent: true, depthWrite: false, fog: false }));
    m.userData = { x: [-34, 33.5][i % 2], p: i / 14 }; scene.add(m); return m;
  });
  for (const [x, z] of [[-16, -3], [-6.6, -14], [6.8, -14], [16, -3], [0, -20], [-19, -18], [20, -18]]) {
    scene.add(boxes([[.14, 6.4, .14, x, 3.2, z, STEEL], [1.5, .16, .3, x, 6.4, z, STEEL]], matte, false));
    light('#ffe2a8', 3.6, x - .5, 6.35, z + .2, .95); light('#ffe2a8', 3.6, x + .5, 6.35, z + .2, .95);
  }
  for (const [x, z] of [[-9, 4], [9, 4], [0, 3]]) { const p = new T.PointLight('#ffd08a', 26, 14, 1.6); p.position.set(x, 5.6, z); scene.add(p); }
  const craneLamps = [-6, 0, 6].map(x => light('#fff0c4', 1.5, x, BEAM - .25, .95, .9));

  // project containers
  const boxesById = {};
  for (const [id, def] of Object.entries(CARGO)) {
    const m = container(def); m.userData.id = id; boxesById[id] = m;
    if (def.at) { m.home = new T.Vector3(def.at[0], def.at[1] + H / 2 + .02, def.at[2]); m.position.copy(m.home); scene.add(m); }
  }
  // the barge with the fourth container
  const barge = new T.Group();
  const hull = new T.Shape(); hull.moveTo(-9, 1.05); hull.lineTo(-8.2, -.5); hull.lineTo(9.6, -.5); hull.lineTo(11.4, 1.25); hull.lineTo(9.4, 1.05); hull.closePath();
  const hullMesh = new T.Mesh(new T.ExtrudeGeometry(hull, { depth: 2.5, bevelEnabled: false }), new T.MeshLambertMaterial({ color: '#15323c' }));
  hullMesh.position.z = -1.25; hullMesh.castShadow = hullMesh.receiveShadow = true;
  barge.add(hullMesh, boxes([[17.6, .12, 2.52, .1, .98, 0, '#d3dcd9'], [2, 1.5, 1.9, -7.6, 1.75, 0, '#dfe7e4'], [2.3, .12, 2.1, -7.6, 2.55, 0, '#d0402c'], [.07, .7, .07, -8.3, 2.9, 0, '#dfe7e4']], matte));
  barge.add(boxes([[2.05, .46, 1.95, -7.6, 2, 0]], new T.MeshBasicMaterial({ color: '#ffd58a' }), false), boxes([-.62, 0, .62].map(x => [.08, .5, 2, -7.6 + x, 2, 0, '#15323c']), matte, false));
  boxesById.check.position.set(CARGO.check.ship + .6, 1.04 + H / 2 - .12, 0); barge.add(boxesById.check);
  scene.add(barge);

  // water
  const water = new T.Reflector(new T.PlaneGeometry(260, 130), { textureWidth: 1024, textureHeight: 640, shader: waterShader, multisample: 0, clipBias: .002 });
  water.rotation.x = -Math.PI / 2; water.position.set(0, WATER, -20); scene.add(water);
  const U = water.material.uniforms;

  // ---- state
  let t = 0, dir = 0, lead = null, from = 0, tx = 2, tz = 0, hoverId = null, raf = 0, last = 0, time = 0, doorDone = null;
  let wide = true, aim = new T.Vector2(), look = new T.Vector2(), arrive = 0;
  const base = new T.Vector3(), target = new T.Vector3(), v = new T.Vector3(), endPos = new T.Vector3(), endLook = new T.Vector3();
  const lifts = { knn: 0, devlet: 0, republic: 0 };
  const tags = [...tagBox.querySelectorAll('[data-tag]')];

  function size() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); renderer.setSize(w, h, false);
    const a = w / h; wide = a > 1.05; camera.aspect = a;
    if (wide) { camera.fov = 30; base.set(0, 7, clamp(33 * 1.72 / a, 33, 44)); target.set(0, 5, 0); }
    else { camera.fov = 34; base.set(0, 7, clamp(24.8 / a, 26, 46)); target.set(0, 4.3, 0); }
    camera.updateProjectionMatrix();
    U.time.value = time;
  }

  function pose() {
    const id = lead, m = id && boxesById[id], home = m && m.home;
    // trolley
    if (m) {
      tx = mix(from, home.x, step(t, 0, .55)); tx = mix(tx, 0, step(t, 1.2, 1.95));
      tz = home.z * step(t, 0, .55) * (1 - step(t, 1.2, 1.95));   // the hoist follows containers in the back row
    } else {
      const want = hoverId && boxesById[hoverId].home ? boxesById[hoverId].home.x : Math.sin(time * .16) * 5.5;
      tx += (want - tx) * .045;
      tz += ((hoverId && boxesById[hoverId].home ? boxesById[hoverId].home.z : 0) - tz) * .045;
    }
    const idle = BEAM - 1.9 + Math.sin(time * .9) * .05;
    let sy = idle, rot = 0;
    if (m) {
      const top = home.y + H / 2 + .1;
      sy = mix(idle, top, step(t, .3, .8)); sy = mix(sy, 5.35, step(t, .88, 1.6));
      rot = -Math.PI / 2 * step(t, 1.15, 1.9);
      const held = t > .84;
      m.position.set(held ? tx : home.x, held ? sy - .1 - H / 2 : home.y, held ? tz : home.z);
      m.rotation.y = rot;
      const open = step(t, 1.75, 2.35);
      m.inner.visible = open > 0;
      m.doors.forEach(d => { d.rotation.y = d.side * open * 1.95; });
    }
    trolley.position.x = tx; trolley.position.z = tz; spreader.position.set(tx, sy, tz); spreader.rotation.y = rot;
    cables.position.set(tx, BEAM - .3, tz); cables.scale.y = BEAM - .3 - sy; cables.rotation.y = rot;
    // hovered containers rise a little, as if the crane had them
    for (const k in lifts) {
      lifts[k] += ((hoverId === k && !m ? .28 : 0) - lifts[k]) * .14;
      if (k !== id) boxesById[k].position.y = boxesById[k].home.y + lifts[k];
    }
    // camera
    look.lerp(aim, .05);
    v.set(base.x + look.x * 1.3, base.y - look.y * .5, base.z);
    const go = step(t, 1.45, END);
    if (go) {
      endPos.set(0, 5.35 - .1 - H / 2, L / 2 + 1.5); endLook.set(0, endPos.y, 0);
      v.lerp(endPos, go); camera.position.copy(v); camera.lookAt(v.copy(target).lerp(endLook, go));
    } else { camera.position.copy(v); camera.lookAt(target); }
    // barge, glow, smoke
    barge.position.set((wide ? 4.5 : -.6) + (1 - arrive) * 16 + Math.sin(time * .12) * .35, WATER + .1 + Math.sin(time * .8) * .035, 4.7);
    barge.rotation.z = Math.sin(time * .6) * .004;
    const g = .82 + Math.sin(time * .5) * .1 + Math.sin(time * 1.7) * .04;
    furnace.material.opacity = .75 * g; back.intensity = 2.6 * g; U.glow.value = g;
    beacons.forEach((b, i) => { b.material.opacity = .25 + .75 * clamp(Math.sin(time * 1.6 + i) * 2); });
    smoke.forEach(p => { const k = (time * .035 + p.userData.p) % 1; p.position.set(p.userData.x + k * 13, 12 + k * 9, -74); p.scale.setScalar(3 + k * 13); p.material.opacity = .3 * Math.sin(k * Math.PI); });
    U.time.value = time;
  }

  function placeTags() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    for (const el of tags) {
      const m = boxesById[el.dataset.tag]; m.getWorldPosition(v);
      const left = el.dataset.tag === 'knn'; v.x += (left ? -1 : 1) * (L / 2 - .1); v.y += H / 2; v.z += W / 2; v.project(camera);
      el.style.transform = `translate(${((v.x + 1) / 2 * w).toFixed(1)}px,${((1 - v.y) / 2 * h).toFixed(1)}px) translate(${left ? 0 : -100}%,-100%)`;
    }
  }

  function doorRect(m = boxesById[lead], x0 = L / 2) {   // where the open door is on screen, for the page's clip-path
    const w = innerWidth, r = canvas.getBoundingClientRect(); let a = 1e9, b = 1e9, c2 = -1e9, d = -1e9;
    for (const xx of [x0, L / 2]) for (const zz of [-1, 1]) for (const yy of [-1, 1]) {
      m.localToWorld(v.set(xx, yy * H / 2, zz * W / 2)).project(camera);
      const X = r.left + (v.x + 1) / 2 * r.width, Y = r.top + (1 - v.y) / 2 * r.height;
      a = Math.min(a, X); c2 = Math.max(c2, X); b = Math.min(b, Y); d = Math.max(d, Y);
    }
    const p = n => Math.max(0, n).toFixed(0) + 'px';
    return `inset(${p(b)} ${p(w - c2)} ${p(innerHeight - d)} ${p(a)})`;
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now; time += dt;
    arrive += (1 - arrive) * Math.min(1, dt * 1.1);
    if (dir) {
      t = clamp(t + dir * dt, 0, END);
      pose();
      if (dir > 0 && t >= DOOR && doorDone) { const f = doorDone; doorDone = null; f(doorRect()); }
      if (dir > 0 && t >= END) dir = 0;
      if (dir < 0 && t <= 0) { dir = 0; lead = null; document.documentElement.classList.remove('busy'); canvas.dispatchEvent(new Event('harbour-idle')); }
    } else pose();
    renderer.render(scene, camera);
    if (!lead) placeTags();
  }

  // ---- pointer
  const ray = new T.Raycaster(), p2 = new T.Vector2();
  const pick = e => {
    const r = canvas.getBoundingClientRect();
    p2.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
    ray.setFromCamera(p2, camera);
    const hit = ray.intersectObjects(Object.values(boxesById), true)[0];
    let o = hit && hit.object; while (o && !o.userData.id) o = o.parent;
    return o ? o.userData.id : null;
  };
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || lead) return;
    aim.set(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1);
    hoverId = pick(e); canvas.style.cursor = hoverId ? 'pointer' : '';
  });
  canvas.addEventListener('pointerleave', () => { hoverId = null; });
  canvas.addEventListener('click', e => { const id = pick(e); if (id) onPick(id); });

  const api = {
    open(id, atDoor) { if (lead && lead !== id) return;
      if (!boxesById[id].home) return atDoor(doorRect(boxesById[id], -L / 2));   // on the barge, out of the crane's reach
      lead = id; from = tx; dir = 1; doorDone = atDoor; hoverId = null; aim.set(0, 0); document.documentElement.classList.add('busy'); },
    skip() { if (dir > 0) t = Math.max(t, DOOR); },
    close() { if (!lead) return; doorDone = null; dir = -2.4; },
    hover(id) { if (!lead) hoverId = id; },
    get opening() { return dir > 0 && !!doorDone; },
    run() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } },
    pause() { cancelAnimationFrame(raf); raf = 0; },
    size,
    still(tt = 0, id = null, sec = 9) { api.pause(); time = sec; arrive = 1; t = tt; lead = id; from = tx = -.2; tz = 0; look.set(0, 0); aim.set(0, 0); size(); pose(); renderer.render(scene, camera); placeTags(); return doorRect && id ? doorRect() : ''; },
    info: () => renderer.info.render,
    png: () => { api.still(); return canvas.toDataURL('image/png'); },   // used to make the still pictures
  };
  size(); pose(); renderer.compile(scene, camera);
  return api;
}
