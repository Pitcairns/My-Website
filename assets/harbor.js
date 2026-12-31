// The harbour and the voyage. One clock, one pose(). `s` is the place on the journey (0 = first stop, 1 = second, ...),
// fed by the page's scroll position; `t` is the timeline of opening a container. Everything on screen is read from
// these two values, so scrolling and opening can be reversed or interrupted at any moment.
import * as T from './vendor/three.min.js?v=3';

const L = 6, W = 1.35, H = 1.45;                 // container size
const BEAM = 7.3, WATER = -1, LEG = 9.4;         // crane beam height, water level, leg distance
const YELLOW = '#f2b51a', STEEL = '#24434d', ROAD = '#31474d';
const CITY = { mersin: 95, krakau: 127, duisburg: 160 }, ARRIVAL = 300;   // x of the three ports, and of the harbour in the morning
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const inOut = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
const step = (t, a, b) => inOut(clamp((t - a) / (b - a)));

// The stops, in the order of [data-stop] in index.html.
// at: what the camera looks at, yaw/el: from where (degrees), w/h: how much must fit, text: which side the page's text is on,
// lift: container on the hook, ship: [x, z, scale], sky: 0 dusk, 1 dawn, 2 morning
const STOPS = [
  { ship: [4.5, 4.7, 1], sky: 0 },                                                                   // hero, see size()
  { at: [0, 3.3, 0], yaw: -16, el: 3, w: 15, h: 8.5, text: 'l', ship: [27, 4.7, 1], sky: 0 },
  { at: [0, 4.3, -1.5], yaw: -24, el: -8, w: 10, h: 7, text: 'l', lift: 'republic', ship: [27, 4.7, 1], sky: 0 },
  { at: [-3.35, 3.5, 0], yaw: 20, el: -5, w: 9.5, h: 7, text: 'r', lift: 'knn', ship: [27, 4.7, 1], sky: 0 },
  { at: [3.35, 3.5, 0], yaw: -22, el: -5, w: 9.5, h: 7, text: 'l', lift: 'devlet', ship: [27, 4.7, 1], sky: 0 },
  { at: [28, .9, 4.7], yaw: 20, el: 7, w: 13, h: 6.5, text: 'r', ship: [27, 4.7, 1], sky: .2 },
  { at: [CITY.mersin, 3, -5], yaw: -9, el: 8, w: 12.5, h: 14, text: 'l', ship: [CITY.mersin + .5, -1.6, .5], sky: 1 },
  { at: [CITY.krakau, 3, -5], yaw: 9, el: 8, w: 11.5, h: 12.6, text: 'r', ship: [CITY.krakau - .5, -1.6, .5], sky: 1.1 },
  { at: [CITY.duisburg, 3, -5], yaw: -9, el: 8, w: 13.5, h: 12.6, text: 'l', ship: [CITY.duisburg - .5, -1.6, .5], sky: 1.25 },
  { at: [212.8, .9, 1], yaw: 24, el: 6, w: 13, h: 6, text: 'r', ship: [213, 1, .5], sky: 1.6 },
  { at: [ARRIVAL, 3.7, 0], yaw: 0, el: 2, w: 22, h: 9.4, text: 'c', ship: [ARRIVAL - 5, 4.7, 1], sky: 2 },
];
const HOLD = { republic: 1.15, knn: 1.05, devlet: 1.05 };   // where on the opening timeline a container hangs while its text is read

const LIGHT = [                                             // dusk, dawn, morning
  { hemi: ['#9cc6d0', '#4a2c22', 1.55], key: ['#d8ecf0', 1.7, -9, 15, 17], back: ['#ff8a4a', 2.6], fog: ['#8a5a52', 34, 105], lamp: 1, near: [.012, .045, .062], far: [.60, .235, .10], deep: [.010, .040, .055] },
  { hemi: ['#cfe0e2', '#6a4a38', 2.1], key: ['#fff0da', 2.5, -14, 18, 16], back: ['#ffc48a', 2.6], fog: ['#d9a88c', 40, 130], lamp: .25, near: [.03, .10, .13], far: [1.12, .64, .33], deep: [.03, .09, .11] },
  { hemi: ['#fff3d0', '#8a7a5a', 2.5], key: ['#fff6e0', 1.7, -9, 15, 17], back: ['#ffd27a', 3.2], fog: ['#ffe2a0', 30, 95], lamp: 0, near: [.10, .30, .36], far: [1.1, .86, .48], deep: [.12, .32, .38] },
];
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
  if (!title) {
    for (let x = 24; x < 1512; x += 32) {
      g.fillStyle = '#0003'; g.fillRect(x, 26, 9, 320);
      g.fillStyle = '#ffffff20'; g.fillRect(x + 12, 26, 7, 320);
    }
    g.fillStyle = '#00000030'; g.fillRect(0, 0, 1536, 20); g.fillRect(0, 352, 1536, 20);
  }
  if (title) {
    g.fillStyle = ink; g.textBaseline = 'alphabetic';
    let px = 270; do g.font = `850 ${px -= 4}px "Sofia XC"`; while (g.measureText(title).width > 1424);
    g.fillText(title, 56, 256);
    g.font = '750 68px "Sofia XC"'; g.fillText(sub, 62, 334, 1400);
  }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.flipY = !title;   // glTF counts v from the top
  return t;
}

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, '#fff'); r.addColorStop(.12, '#ffffffb0'); r.addColorStop(.4, '#ffffff28'); r.addColorStop(1, '#fff0');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(c);
}

// crane, hoist, container and barge come from hafen.glb (built in Blender, see kran.py); colours and names are set here
let kit;
const load = async file => (await new T.GLTFLoader().loadAsync(new URL(file, import.meta.url).href)).scene;
function piece(name, from = kit) {
  const g = new T.Group(), o = from.getObjectByName(name).clone();
  o.traverse(m => { if (m.isMesh) m.castShadow = m.receiveShadow = true; });
  g.add(o); return g;
}

function container(def) {
  const g = piece('container'), tint = o => o.traverse(m => {
    if (!m.isMesh || m.material.name === 'steel') return;
    m.material = m.material.clone();
    if (m.material.name === 'label') m.material.map = sideTexture(def.color, def.title, def.sub, def.ink); else m.material.color.set(def.color);
  });
  g.doors = [-1, 1].map(s => { const d = piece(s > 0 ? 'doorR' : 'doorL'); d.position.set(L / 2, 0, s * W / 2); d.side = s; g.add(d); return d; });
  tint(g);
  g.inner = new T.Mesh(new T.BoxGeometry(L - .16, H - .16, W - .16), new T.MeshBasicMaterial({ color: def.color, side: T.BackSide, fog: false }));
  g.inner.visible = false; g.add(g.inner);
  return g;
}

const waterShader = {
  name: 'Water',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: { value: 0 }, glow: { value: 1 },
    near0: { value: null }, far0: { value: null }, deep: { value: null } },
  vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
    void main(){ vUv = textureMatrix * vec4(position,1.); vW = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time, glow; uniform vec3 near0, far0, deep; varying vec4 vUv; varying vec3 vW;
    float wave(vec2 p){ return sin(p.x*1.1+time*.7+sin(p.y*2.3+time*.5)*1.4)*.5 + sin(p.y*5.2-time*1.3+p.x*.6)*.35 + sin(p.y*11.+time*1.9+sin(p.x*2.1)*2.)*.2; }
    void main(){
      vec2 p = vW.xz; float n = wave(p);
      vec4 q = vUv; q.x += n*.16; q.y += n*.42;
      vec4 r = texture2DProj(tDiffuse, q);
      float far = smoothstep(4., 46., length(cameraPosition.xz - vW.xz));
      vec3 sky = mix(near0, far0*glow, smoothstep(.35,1.,far));
      vec3 c = mix(sky, r.rgb*.78, clamp(r.a,0.,1.));
      c += vec3(.10,.16,.17)*smoothstep(.72,1.,n)*(1.-far)*.55;
      c = mix(c, deep, .22);
      gl_FragColor = vec4(c,1.);
      #include <colorspace_fragment>
    }`,
};

export async function createHarbour(canvas, tagBox, onPick) {
  await Promise.all([document.fonts.load('850 100px "Sofia XC"', 'Aİ'), load('hafen.glb').then(g => { kit = g; })]);
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0, 0);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(); scene.fog = new T.Fog('#8a5a52', 34, 105);
  const camera = new T.PerspectiveCamera(30, 1, .3, 520);
  const rand = rng(81);

  // light: cold sky from the front, the glow of the steelworks from behind
  const hemi = new T.HemisphereLight();
  const key = new T.DirectionalLight(); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0006; key.shadow.normalBias = .03;
  Object.assign(key.shadow.camera, { left: -17, right: 17, top: 14, bottom: -9, near: 1, far: 50 });
  const back = new T.DirectionalLight();
  scene.add(hemi, key, key.target, back, back.target);
  const port = new T.Group(); scene.add(port);       // the harbour itself; it is met twice, at dusk and in the morning

  // quay
  const matte = new T.MeshLambertMaterial();
  const quay = [[60, 3, 40, 0, -1.5, -17.4, ROAD], [60, .22, .3, 0, .11, 2.45, '#c9d3d0'], [60, .02, .12, 0, .012, -2.6, '#8fa3a3'], [60, .02, .12, 0, .012, 1.75, '#8fa3a3']];
  for (let x = -28; x <= 28; x += 3.2) quay.push([.34, .5, .34, x, .25, 2.1, '#1b2b30'], [.3, 1.5, .24, x + 1.4, -.95, 2.7, '#141f23']);
  port.add(boxes(quay, matte));

  // stacks: quiet colours so the two project containers lead
  const dull = ['#6d3b33', '#2f5560', '#49626a', '#7a6a3d', '#39544a', '#5d6f73', '#274754'];
  const stack = [[L, H, W, 0, H / 2, -1.5, '#49626a'], [L, H, W, 0, H * 1.5, -1.5, '#2f5560'], [L, H, W, -3.35, H / 2, 0, '#3b565e'], [L, H, W, 3.35, H / 2, 0, '#5b4038']];
  for (let row = 0; row < 7; row++) for (let i = -5; i <= 5; i++) {
    const n = Math.round(rand() * 1.7 + (Math.abs(i) > 1 ? .8 : .2));
    for (let k = 0; k < n; k++) stack.push([L, H - .05, W, i * 6.6 + (row % 2) * 1.2, H / 2 + k * H, -4.6 - row * 2.6, dull[Math.floor(rand() * dull.length)]]);
  }
  const ribs = new T.MeshLambertMaterial({ map: sideTexture('#ffffff') });
  port.add(boxes(stack, ribs));

  // portal crane, trolley, cables, spreader
  const y = BEAM; port.add(piece('crane'));
  const trolley = piece('trolley'); trolley.position.y = y - .1;
  const cables = boxes([-1.6, 1.6].flatMap(x => [-.4, .4].map(z => [.045, 1, .045, x, -.5, z, '#0d1f25'])), matte, false);
  const spreader = piece('spreader');
  port.add(trolley, cables, spreader);

  // steelworks on the horizon
  const dark = new T.MeshBasicMaterial({ color: '#2b2a31', fog: false });
  const works = [[130, 4.4, 2, 0, .2, -72], [8, 6, 5, -25, 3, -70], [3.6, 9.4, 5, -18, 4.7, -70], [5, 7.4, 5, -13.5, 3.7, -70], [18, 4.6, 4, 13, 2.3, -72], [5, 7.6, 4, 27, 3.8, -72], [14, 4, 4, 41, 2, -72], [16, 4.4, 4, -45, 2.2, -72]].map(d => [...d, '#fff']);
  works.push({ from: [-31, 1, -69], to: [-18.5, 9.6, -69], w: .6 }, { from: [4, 3, -71], to: [13, 7.4, -71], w: .4 });
  port.add(boxes(works, dark, false));
  const chimneys = [[-37, 11], [-34, 12.4], [20, 10], [33.5, 12.6], [36.5, 11], [-8, 9.6], [2, 8.6], [48, 11], [-52, 10]];
  for (const [x, h] of chimneys) { const m = new T.Mesh(new T.CylinderGeometry(.5, .85, h, 10), dark); m.position.set(x, h / 2, -73); port.add(m); }

  const glow = glowTexture(), lamps = [];
  const light = (color, size, x, yy, z, o = 1, fog = false) => {
    const m = new T.Sprite(new T.SpriteMaterial({ map: glow, color, transparent: true, opacity: o, blending: T.AdditiveBlending, depthWrite: false, fog }));
    m.scale.setScalar(size); m.position.set(x, yy, z); m.userData.o = o; lamps.push(m); port.add(m); return m;
  };
  const furnace = light('#ff7a35', 54, -15, 5, -76, .8);
  const beacons = chimneys.map(([x, h]) => light('#ff4a35', 2.4, x, h + .3, -72, .9));
  const smoke = Array.from({ length: 14 }, (_, i) => {
    const m = new T.Sprite(new T.SpriteMaterial({ map: glow, color: '#d98a68', transparent: true, depthWrite: false, fog: false }));
    m.userData = { x: [-34, 33.5][i % 2], p: i / 14 }; port.add(m); return m;
  });
  for (const [x, z] of [[-16, -3], [-6.6, -14], [6.8, -14], [16, -3], [0, -20], [-19, -18], [20, -18]]) {
    port.add(boxes([[.14, 6.4, .14, x, 3.2, z, STEEL], [1.5, .16, .3, x, 6.4, z, STEEL]], matte, false));
    light('#ffe2a8', 3.6, x - .5, 6.35, z + .2, .95); light('#ffe2a8', 3.6, x + .5, 6.35, z + .2, .95);
  }
  const spots = [[-9, 4], [9, 4], [0, 3]].map(([x, z]) => { const p = new T.PointLight('#ffd08a', 26, 14, 1.6); p.position.set(x, 5.6, z); scene.add(p); return p; });
  [-6, 0, 6].forEach(x => light('#fff0c4', 1.5, x, BEAM - .42, 1.2, .9));

  // project containers
  const boxesById = {};
  for (const [id, def] of Object.entries(CARGO)) {
    const m = container(def); m.userData.id = id; boxesById[id] = m;
    if (def.at) { m.home = new T.Vector3(def.at[0], def.at[1] + H / 2 + .02, def.at[2]); m.position.copy(m.home); port.add(m); }
  }
  // in the morning one container is left on the hook
  const letters = { de: container({ color: '#d0402c', title: 'SCHREIB MIR', sub: 'EFEMERTK789@GMAIL.COM' }), en: container({ color: '#d0402c', title: 'WRITE TO ME', sub: 'EFEMERTK789@GMAIL.COM' }) };
  let letter = letters.de;
  for (const m of Object.values(letters)) { m.userData.id = 'mail'; m.visible = false; port.add(m); }

  // the barge with the fourth container
  const barge = piece('barge');
  boxesById.check.position.set(CARGO.check.ship + .6, 1 + H / 2, 0); barge.add(boxesById.check);
  scene.add(barge);

  // water
  const water = new T.Reflector(new T.PlaneGeometry(900, 440), { textureWidth: 1024, textureHeight: 640, shader: waterShader, multisample: 0, clipBias: .002 });
  water.rotation.x = -Math.PI / 2; water.position.set(0, WATER, -180); scene.add(water);
  const U = water.material.uniforms; for (const k of ['near0', 'far0', 'deep']) U[k].value = new T.Color();

  // the three ports load behind the first picture
  const buoys = boxes(Array.from({ length: 52 }, (_, i) => [.14, .14, .14, 72 + i * 3, WATER + .13, 3 + Math.sin(i * .9) * .6, '#ffffff']), new T.MeshBasicMaterial({ color: '#ffc61a' }), false);
  buoys.visible = false; scene.add(buoys);
  const cities = [], steam = [];
  load('staedte.glb').then(g => {
    for (const [name, x] of Object.entries(CITY)) { const c = piece(name, g); c.position.set(x, 0, -7); cities.push(c); scene.add(c); }
    for (let i = 0; i < 6; i++) { const m = new T.Sprite(new T.SpriteMaterial({ map: glow, color: '#e9c3a8', transparent: true, depthWrite: false, fog: false })); m.userData.p = i / 6; steam.push(m); scene.add(m); }
    cities.forEach(c => { c.visible = true; }); renderer.compile(scene, camera);
  }).catch(e => console.warn('The three ports did not load:', e.message));

  // ---- state
  let t = 0, rest = 0, dir = 0, lead = null, from = 0, tx = 2, tz = 0, hoverId = null, raf = 0, last = 0, time = 0, doorDone = null;
  let s = 0, goal = 0, wide = true, arrive = 0, ratio = Math.min(devicePixelRatio, 1.75), slow = 0;
  const aim = new T.Vector2(), look = new T.Vector2(), v = new T.Vector3(), target = new T.Vector3(), endPos = new T.Vector3(0, 5.35 - .1 - H / 2, L / 2 + 1.5), endLook = new T.Vector3(0, endPos.y, 0);
  const lifts = { knn: 0, devlet: 0, republic: 0 };
  const tags = [...tagBox.querySelectorAll('[data-tag]')], skies = [...document.querySelectorAll('.sky i')], root = document.documentElement;
  const homeOf = i => boxesById[STOPS[i].lift]?.home;
  let views = [];                                    // camera per stop, for the current window

  function size() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
    const a = w / h; wide = a > 1.05; camera.aspect = a;
    const tan = Math.tan(15 * Math.PI / 180);
    views = STOPS.map(d => {
      if (!d.at) return wide ? { p: new T.Vector3(0, 7, clamp(33 * 1.72 / a, 33, 44)), q: new T.Vector3(0, 5, 0), x: 0, y: 0 } : { p: new T.Vector3(0, 7, clamp(28.4 / a, 30, 53)), q: new T.Vector3(0, 4.3, 0), x: 0, y: 0 };
      // the part of the window the page's text leaves free: [left, right, top, bottom]
      const [x0, x1, y0, y1] = !wide ? (d.text === 'c' ? [0, 1, .42, .78] : [0, 1, .08, .5]) : { l: [.36, 1, .06, 1], r: [0, .64, .06, 1], c: [0, 1, .47, .88] }[d.text];
      const across = !wide && d.text === 'c' ? 13.5 : d.w;                 // on a phone the morning crane may run out of the picture
      const dist = Math.max(d.h / (y1 - y0) / (2 * tan), across / (x1 - x0) / (2 * tan * a)), yaw = d.yaw * Math.PI / 180, el = d.el * Math.PI / 180, q = new T.Vector3(...d.at); if (across !== d.w) q.x += 3.6;
      const p = new T.Vector3(Math.sin(yaw) * Math.cos(el), Math.sin(el), Math.cos(yaw) * Math.cos(el)).multiplyScalar(dist).add(q);
      p.y = Math.max(p.y, WATER + 1.4);
      return { p, q, x: .5 - (x0 + x1) / 2, y: .5 - (y0 + y1) / 2 };
    });
  }

  const c1 = new T.Color(), c2 = new T.Color();
  const tint = (out, a, b, k) => out.copy(c1.set(a)).lerp(c2.set(b), k);
  function sky(k, x) {                               // time of day, for the light, the water and the page's sky
    const i = Math.min(1, Math.floor(k)), f = k - i, A = LIGHT[i], B = LIGHT[i + 1];
    tint(hemi.color, A.hemi[0], B.hemi[0], f); tint(hemi.groundColor, A.hemi[1], B.hemi[1], f); hemi.intensity = mix(A.hemi[2], B.hemi[2], f);
    tint(key.color, A.key[0], B.key[0], f); key.intensity = mix(A.key[1], B.key[1], f); tint(back.color, A.back[0], B.back[0], f); back.intensity = mix(A.back[1], B.back[1], f);
    x = Math.round(x * 8) / 8;                       // the lights travel along, in steps so shadows do not crawl
    key.position.set(x + mix(A.key[2], B.key[2], f), mix(A.key[3], B.key[3], f), mix(A.key[4], B.key[4], f)); key.target.position.set(x, 0, 0);
    back.position.set(x + 7, 7, -22); back.target.position.set(x, 0, 0);
    tint(scene.fog.color, A.fog[0], B.fog[0], f); scene.fog.near = mix(A.fog[1], B.fog[1], f); scene.fog.far = mix(A.fog[2], B.fog[2], f);
    for (const [u, n] of [['near0', 'near'], ['far0', 'far'], ['deep', 'deep']]) U[u].value.setRGB(...A[n].map((q, j) => mix(q, B[n][j], f)));
    if (skies.length) { skies[1].style.opacity = clamp(k); skies[2].style.opacity = clamp((k - 1) / .6); skies[3].style.opacity = clamp((k - 1.6) / .4); }
    return mix(A.lamp, B.lamp, f);
  }

  function pose(dt = .016) {
    if (!views.length) return;                       // hidden in the list view, no size yet
    const i = Math.min(STOPS.length - 2, Math.floor(s)), f = s - i, e = f * f * (3 - 2 * f), A = STOPS[i], B = STOPS[i + 1];
    const morning = s > 7.5; port.position.x = morning ? ARRIVAL : 0;
    // what the crane does: while reading, a container hangs on the hook; between two stops it is put down and the next one picked up
    let id = lead, tm = t;
    if (!lead && !morning) {
      if (A.lift && f < .36) { id = A.lift; tm = mix(HOLD[id], .3, f / .36); }
      else if (B.lift && f > .64) { id = B.lift; tm = mix(.3, HOLD[id], (f - .64) / .36); }
    }
    const m = id && boxesById[id], home = m && m.home;
    if (lead) {
      tx = mix(from, home.x, step(t, 0, .55)); tx = mix(tx, 0, step(t, 1.2, 1.95));
      tz = home.z * step(t, 0, .55) * (1 - step(t, 1.2, 1.95));   // the hoist follows containers in the back row
    } else if (m) { tx = home.x; tz = home.z; }
    else {
      const over = hoverId && boxesById[hoverId]?.home, a = homeOf(i), b = homeOf(i + 1) || a, g = step(f, .36, .64), idle = over ? over.x : Math.sin(time * .16) * 5.5;
      const wx = i ? mix(a ? a.x : s > 4 ? 3.35 : 0, b ? b.x : s > 4 ? 3.35 : 0, g) : mix(idle, b ? b.x : 0, step(f, 0, .5)), wz = i ? mix(a ? a.z : 0, b ? b.z : 0, g) : over ? over.z : 0;
      const k = i ? 1 : mix(.045, 1, f); tx += (wx - tx) * k; tz += (wz - tz) * k;
    }
    const idle = BEAM - 1.9 + Math.sin(time * .9) * .05;
    let sy = idle, rot = 0;
    if (m) {
      const top = home.y + H / 2 + .1;
      sy = mix(idle, top, step(tm, .3, .8)); sy = mix(sy, 5.35, step(tm, .84, 1.3));
      rot = -Math.PI / 2 * step(tm, 1.15, 1.9);
      const held = tm > .84;
      m.position.set(held ? tx : home.x, held ? sy - .1 - H / 2 : home.y, held ? tz : home.z);
      m.rotation.y = rot;
      const open = step(tm, 1.75, 2.35);
      m.inner.visible = open > 0;
      m.doors.forEach(d => { d.rotation.y = d.side * open * 1.95; });
    }
    if (morning) { tx = 4.6; tz = 0; sy = 4.5 + Math.sin(time * .7) * .06; letter.position.set(tx, sy - .1 - H / 2, 0); }
    letters.de.visible = morning && letter === letters.de; letters.en.visible = morning && letter === letters.en;
    // hovered containers rise a little, as if the crane had them
    for (const k in lifts) {
      lifts[k] += ((hoverId === k && !m ? .28 : 0) - lifts[k]) * .14;
      const o = boxesById[k]; if (k !== id) { o.position.copy(o.home); o.position.y += lifts[k]; }
      o.visible = !morning && !(k === 'republic' && id !== k && m && m.inner.visible);     // republic stands behind and would poke into an open container
    }
    trolley.position.x = tx; trolley.position.z = tz; spreader.position.set(tx, sy, tz); spreader.rotation.y = rot;
    cables.position.set(tx, BEAM - .3, tz); cables.scale.y = BEAM - .3 - sy; cables.rotation.y = rot;

    // camera
    look.lerp(aim, .05);
    const P = views[i], Q = views[i + 1], go = lead ? step(t, 1.45, END) : 0, far = Math.sin(e * Math.PI) * Math.min(1, Math.abs(Q.p.x - P.p.x) / 60);
    v.lerpVectors(P.p, Q.p, e); target.lerpVectors(P.q, Q.q, e);
    v.y += far * 3; v.z += far * 9;                  // long legs: a wider look around on the way
    const near = clamp(v.distanceTo(target) / 33, .3, 1); v.x += look.x * 1.3 * near; v.y -= look.y * .5 * near;
    if (go) { v.lerp(endPos, go); target.lerp(endLook, go); }
    camera.position.copy(v); camera.lookAt(target);
    const w = canvas.clientWidth, h = canvas.clientHeight, ox = mix(P.x, Q.x, e) * (1 - go), oy = mix(P.y, Q.y, e) * (1 - go);
    camera.fov = 30; camera.setViewOffset(w, h, ox * w, oy * h, w, h);
    const cx = camera.position.x;
    const off = Math.abs(cx - port.position.x); port.visible = off < 95; dark.opacity = clamp((74 - off) / 30); dark.transparent = dark.opacity < 1;
    cities.forEach(c => { c.visible = Math.abs(cx - c.position.x) < 75; }); buoys.visible = cx > 40 && cx < 250;
    water.position.x = Math.round(cx);

    // barge
    const [x0, z0, k0] = A.ship, [x1, z1, k1] = B.ship, k = mix(k0, k1, e), first = i ? x0 : (wide ? x0 : -.6) + (1 - arrive) * 16;
    barge.position.set(mix(first, x1, e) + Math.sin(time * .12) * .35 * k, WATER + .1 * k + Math.sin(time * .8) * .035 * k, mix(z0, z1, e));
    barge.scale.setScalar(k); barge.rotation.z = Math.sin(time * .6) * .004;

    // light, glow, smoke
    const back0 = Math.max(0, camera.position.distanceTo(target) - 34);      // narrow windows look from further away
    const lamp = sky(mix(A.sky, B.sky, e), target.x), g = .82 + Math.sin(time * .5) * .1 + Math.sin(time * 1.7) * .04;
    scene.fog.near += back0; scene.fog.far += back0;
    lamps.forEach(l => { l.material.opacity = l.userData.o * lamp; }); spots.forEach(p => { p.intensity = 26 * lamp; });
    furnace.material.opacity = .75 * g * lamp; back.intensity *= g; U.glow.value = g;
    beacons.forEach((b, j) => { b.material.opacity = (.25 + .75 * clamp(Math.sin(time * 1.6 + j) * 2)) * lamp; });
    smoke.forEach(p => { const q = (time * .035 + p.userData.p) % 1; p.position.set(p.userData.x + q * 13, 12 + q * 9, -74); p.scale.setScalar(3 + q * 13); p.material.opacity = .3 * Math.sin(q * Math.PI); });
    steam.forEach(p => { const q = (time * .06 + p.userData.p) % 1; p.visible = cities[2].visible; p.position.set(CITY.duisburg - 3.4 + q * 3.4, 6.7 + q * 2.6, -9.3); p.scale.setScalar(.7 + q * 4); p.material.opacity = .42 * Math.sin(q * Math.PI); });
    U.time.value = time;

    // the page's sky hangs on the real horizon
    camera.updateMatrixWorld(); camera.getWorldDirection(endDir).setY(0).normalize().multiplyScalar(400).add(camera.position).project(camera);
    root.style.setProperty('--horizon', ((1 - endDir.y) / 2 * h).toFixed(1) + 'px');
  }
  const endDir = new T.Vector3();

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
    const raw = (now - last) / 1000 || 0, dt = Math.min(.05, raw); last = now; time += dt;
    arrive += (1 - arrive) * Math.min(1, dt * 1.1);
    if (!lead) { s += (goal - s) * (1 - Math.exp(-dt * 7)); if (Math.abs(goal - s) < .0004) s = goal; }
    if (dir) {
      t = clamp(t + dir * dt, rest, END);
      pose(dt);
      if (dir > 0 && t >= DOOR && doorDone) { const f = doorDone; doorDone = null; f(doorRect()); }
      if (dir > 0 && t >= END) dir = 0;
      if (dir < 0 && t <= rest) { dir = 0; lead = null; root.classList.remove('busy'); canvas.dispatchEvent(new Event('harbour-idle')); }
    } else pose(dt);
    renderer.render(scene, camera);
    if (!lead && s < .3) placeTags();
    // too slow for this graphics card: draw fewer pixels
    if (raw < .25) slow = slow * .95 + raw * .05;
    if (slow > .027 && ratio > .8) { ratio = Math.max(.8, ratio * .82); slow = .016; size(); }
  }

  // ---- pointer
  const ray = new T.Raycaster(), p2 = new T.Vector2();
  const pick = e => {
    const r = canvas.getBoundingClientRect();
    p2.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
    ray.setFromCamera(p2, camera);
    const hit = ray.intersectObjects([...Object.values(boxesById), letter].filter(o => o.visible), true)[0];
    let o = hit && hit.object; while (o && !o.userData.id) o = o.parent;
    return o ? o.userData.id : null;
  };
  // the canvas lies behind the page, so the page listens for it
  const onText = e => e.target.closest('a,button,input,dialog,.plate,h2,p');
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || lead || !raf) return;
    aim.set(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1);
    hoverId = onText(e) ? null : pick(e); document.body.style.cursor = hoverId ? 'pointer' : '';
  });
  addEventListener('click', e => { if (!raf || lead || onText(e)) return; const id = pick(e); if (id) onPick(id); });

  const api = {
    // can this container be opened with the crane from here? Otherwise the page opens it directly.
    can: id => s < .3 || (Math.abs(s - STOPS.findIndex(d => d.lift === id)) < .02) || (id === 'check' && Math.abs(s - 5) < .1),
    open(id, atDoor) { if (lead && lead !== id) return;
      if (!boxesById[id].home) return atDoor(doorRect(boxesById[id], -L / 2));   // on the barge, out of the crane's reach
      lead = id; from = tx; rest = s < .3 ? 0 : HOLD[id]; t = rest; dir = 1; doorDone = atDoor; hoverId = null; aim.set(0, 0); document.body.style.cursor = ''; root.classList.add('busy'); },
    go(to, now) { goal = to; if (now) s = to; },
    lang(l) { letter = letters[l] || letters.de; },
    skip() { if (dir > 0) t = Math.max(t, DOOR); },
    close() { if (!lead) return; doorDone = null; dir = -2.4; },
    hover(id) { if (!lead) hoverId = id; },
    get opening() { return dir > 0 && !!doorDone; },
    run() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } },
    pause() { cancelAnimationFrame(raf); raf = 0; },
    size,
    still(tt = 0, id = null, sec = 9, at = 0) { api.pause(); s = goal = at; time = sec; arrive = 1; t = tt; rest = 0; lead = id; from = tx = -.2; tz = 0; look.set(0, 0); aim.set(0, 0); size(); pose(); renderer.render(scene, camera); placeTags(); return doorRect && id ? doorRect() : ''; },
    info: () => ({ ...renderer.info.render, ratio, s, slow }),
    png: () => { api.still(); return canvas.toDataURL('image/png'); },   // used to make the still pictures
  };
  size(); pose(); renderer.compile(scene, camera);
  return api;
}
