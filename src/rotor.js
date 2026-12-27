// Hero: one turbo compressor wheel shown three ways (CAD, simulation, finished metal). Source for Assets/rotor.js.
// Rebuild: npx esbuild src/rotor.js --bundle --minify --format=iife --outfile=Assets/rotor.js   (needs: npm i three)
// A concept model drawn in code. The simulation colours are illustrative, not solver results.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, LineSegments, BufferGeometry, Float32BufferAttribute, BoxGeometry,
  MeshStandardMaterial, MeshBasicMaterial, ShaderMaterial, DirectionalLight, HemisphereLight, Color, DoubleSide,
  PMREMGenerator, ACESFilmicToneMapping, PCFShadowMap, MathUtils, AdditiveBlending
} from 'three';
import './models.js';

const { clamp, lerp } = MathUtils;
const hero = document.querySelector('.hero');
const canvas = document.getElementById('rotor');
const tabs = [...document.querySelectorAll('[data-view]')];
const still = matchMedia('(prefers-reduced-motion: reduce)');
const wide = matchMedia('(min-width: 861px)');
const TAU = Math.PI * 2;

/* ---------- wheel geometry ---------- */
// s runs from inlet (0) to exit (1), t from hub (0) to blade tip (1).
const R = 3, Y = 2.3;
const along = (s, t) => {
  const c = 1 - Math.cos(s * Math.PI / 2), d = 1 - Math.sin(s * Math.PI / 2);
  return [lerp(.62 + (R - .62) * c, 2.08 + (R - 2.08) * c, t), lerp(Y * d, .42 + (Y - .42) * d, t)];
};
// Leading edge leans into the rotation, exit sweeps back, as on a real compressor wheel.
const wrap = s => 1.02 * Math.pow(1 - s, 1.9) - .5 * Math.pow(s, 2.2);

// Collects grids of points: g = position on the CAD mesh (lines fall on whole numbers), f = field value 0 to 1.
class Sheet {
  p = []; g = []; f = []; i = [];
  grid(nu, nv, at) {
    const base = this.p.length / 3;
    for (let u = 0; u <= nu; u++) for (let v = 0; v <= nv; v++) {
      const [x, y, z, a, b, f] = at(u / nu, v / nv);
      this.p.push(x, y, z); this.g.push(a, b); this.f.push(f);
    }
    for (let u = 0; u < nu; u++) for (let v = 0; v < nv; v++) {
      const a = base + u * (nv + 1) + v, b = a + nv + 1;
      this.i.push(a, b, a + 1, b, b + 1, a + 1);
    }
    return this;
  }
  build() {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.p, 3));
    g.setAttribute('aG', new Float32BufferAttribute(this.g, 2));
    g.setAttribute('aF', new Float32BufferAttribute(this.f, 1));
    g.setIndex(this.i); g.computeVertexNormals();
    return g;
  }
}
const polar = (r, y, a) => [r * Math.cos(a), y, r * Math.sin(a)];
const load = s => .1 + .74 * Math.pow(clamp(s, 0, 1), 1.25);

const blades = () => {
  const sheet = new Sheet(), N = 7;
  for (let k = 0; k < N * 2; k++) {
    const from = k % 2 ? .34 : 0, turn = k * Math.PI / N;
    const point = (u, t, side) => {
      const e = Math.pow(u, 1.35), s = lerp(from, 1, e), [r, y] = along(s, t);
      const half = (.085 - .05 * t) * Math.min(1, Math.sqrt(e * 11));
      const f = clamp(load(s) + side * .17 * Math.sin(Math.PI * Math.pow(e, .6)) * (.45 + .55 * t), 0, 1);
      return [...polar(r, y - .015, turn + wrap(s) + side * half / r), s * 14, t * 5, f];
    };
    sheet.grid(44, 10, (u, v) => point(u, v, 1)).grid(44, 10, (u, v) => point(u, v, -1));
    sheet.grid(44, 1, (u, v) => { const q = point(u, 1, v * 2 - 1); q[4] = 5; return q; });
    sheet.grid(1, 10, (u, v) => { const q = point(1, v, u * 2 - 1); q[3] = 14; return q; });
  }
  return sheet.build();
};

// Everything that is a solid of revolution: list of [r, y, field], split where edges must stay sharp.
const turned = (runs, segments = 128) => {
  const sheet = new Sheet();
  runs.forEach(run => sheet.grid(segments, run.length - 1, (u, v) => {
    const [r, y, f] = run[Math.round(v * (run.length - 1))];
    return [...polar(r, y, u * TAU), u * 28, v * (run.length > 12 ? 14 : 1), f];
  }));
  return sheet.build();
};
const arc = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));

const hubRuns = [
  arc(26, s => [...along(s, 0), load(s)]),
  [[R, 0, .84], [R + .03, -.03, .84], [R + .03, -.13, .82], [R, -.16, .8]],
  arc(14, k => [lerp(R, .62, k), -.16 - .5 * Math.pow(k, 1.6), lerp(.8, .5, k)]),
  [[.62, -.66, .5], [.62, -1.05, .45]], [[.62, -1.05, .45], [.4, -1.05, .42]], [[.4, -1.05, .4], [.4, -4.2, .3]],
  // shoulder, washer and rounded nose at the inlet
  [[.62, Y, .1], [.62, Y + .1, .1]], [[.62, Y + .1, .1], [.5, Y + .1, .1]],
  [[.5, Y + .1, .08], [.5, Y + .34, .08]],
  arc(13, k => [.5 * Math.cos(k * Math.PI / 2), Y + .34 + .3 * Math.sin(k * Math.PI / 2), .06])
];

// Scroll housing, cut open so the wheel stays visible. The two cut faces are drawn separately in orange.
const A0 = .55, SWEEP = 4.15, WALL = .13;
const scroll = u => { const rc = lerp(.42, 1.05, u), gap = Math.asin(.27 / rc); return { rc, gap, r: R + .22 + rc * Math.cos(gap), a: A0 + u * SWEEP }; };
const rim = (u, v, w) => { const { rc, gap, r, a } = scroll(u), q = lerp(-Math.PI + gap, Math.PI - gap, v), k = rc + w; return polar(r + k * Math.cos(q), .21 + k * Math.sin(q), a); };
const housing = () => {
  const sheet = new Sheet(), f = (u, v) => .46 + .42 * u + .1 * Math.cos((v - .5) * Math.PI * 2);
  [WALL, 0].forEach(w => sheet.grid(120, 36, (u, v) => [...rim(u, v, w), u * 20, v * 12, f(u, v)]));
  [0, 1].forEach(v => sheet.grid(120, 1, (u, k) => [...rim(u, v, k * WALL), u * 20, .5, f(u, v)]));
  return sheet.build();
};
const cuts = () => { const s = new Sheet(); [0, 1].forEach(u => s.grid(48, 1, (v, k) => [...rim(u, v, k * WALL), 0, 0, 0])); return s.build(); };

/* ---------- the three looks ---------- */
const look = { uFrom: { value: 3 }, uTo: { value: 0 }, uWipe: { value: 0 } };
const HEAD = `
  varying vec2 vG; varying float vF; varying vec3 vO; uniform float uFrom, uTo, uWipe;
  float lines(vec2 p, float w) { vec2 f = max(fwidth(p), 1e-5), g = abs(fract(p - .5) - .5) / f; vec2 l = (1. - min(g / w, 1.)) * (1. - smoothstep(.25, .6, f)); return max(l.x, l.y); }
  vec3 ramp(float x) {
    vec3 c = mix(vec3(.10, .17, .36), vec3(.10, .47, .62), smoothstep(.0, .25, x));
    c = mix(c, vec3(.36, .72, .52), smoothstep(.22, .45, x));
    c = mix(c, vec3(.96, .80, .34), smoothstep(.42, .65, x));
    c = mix(c, vec3(1., .42, .12), smoothstep(.62, .82, x));
    return mix(c, vec3(.80, .10, .08), smoothstep(.82, 1., x));
  }
  vec3 view(float m, vec3 metal, vec3 n, vec3 e) {
    float rim = pow(1. - abs(dot(n, e)), 3.);
    if (m < .5) return mix(vec3(.082, .078, .072) + rim * vec3(.42, .38, .32), vec3(.93, .90, .84), lines(vG, 1.15) * .78);
    if (m < 1.5) {
      float q = vF * 15., d = max(fwidth(q), 1e-4), step_ = floor(q) + smoothstep(1. - min(d, 1.), 1., fract(q));
      float lit = .5 + .5 * clamp(dot(n, normalize(vec3(-.35, .75, .6))), 0., 1.) + rim * .12;
      return ramp(step_ / 15.) * lit;
    }
    return metal;
  }`;
const TAIL = `
  #include <dithering_fragment>
  { vec3 e = normalize(vViewPosition), n = normalize(normal);
    float w = length(vO.xz) / 5.8 + vO.y * .02, k = uWipe - w;
    float m = k > 0. ? uTo : uFrom;
    if (m > 2.5) discard;
    gl_FragColor.rgb = view(m, gl_FragColor.rgb, n, e) + vec3(1., .36, .12) * exp(-abs(k) * 55.) * step(.001, uWipe) * step(uWipe, 1.12); }`;
const alloy = (color, roughness, brushed) => {
  const m = new MeshStandardMaterial({ color, roughness, metalness: 1, side: DoubleSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, look);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aG;attribute float aF;varying vec2 vG;varying float vF;varying vec3 vO;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvG=aG;vF=aF;vO=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD)
      // Fine tool marks, faded where they would be thinner than a pixel.
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nfloat tq=${brushed};roughnessFactor+=(fract(sin(floor(tq)*91.7)*43758.5)-.5)*.16*(1.-smoothstep(.3,1.,fwidth(tq)));`)
      .replace('#include <dithering_fragment>', TAIL);
  };
  m.customProgramCacheKey = () => brushed;
  return m;
};

/* ---------- flow streaks for the simulation view ---------- */
const streaks = n => {
  const seed = [], end = [];
  for (let i = 0; i < n; i++) {
    const s = [(Math.floor(Math.random() * 14) + .2 + Math.random() * .6) * Math.PI / 7, .15 + Math.random() * .75, Math.random(), .7 + Math.random() * .6];
    seed.push(...s, ...s); end.push(0, 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(new Float32Array(n * 6), 3));
  g.setAttribute('aSeed', new Float32BufferAttribute(seed, 4)); g.setAttribute('aEnd', new Float32BufferAttribute(end, 1));
  const m = new LineSegments(g, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uT: { value: 0 }, uA: { value: 0 } },
    vertexShader: `
      attribute vec4 aSeed; attribute float aEnd; uniform float uT; varying float vA;
      void main() {
        float s = fract(aSeed.z + uT * .22 * aSeed.w) * 1.75 - .6 - aEnd * .085, q = clamp(s, 0., 1.);
        float c = 1. - cos(q * 1.5708), d = 1. - sin(q * 1.5708), t = aSeed.y;
        float r = mix(.62 + ${(R - .62).toFixed(2)} * c, 2.08 + ${(R - 2.08).toFixed(2)} * c, t), y = mix(${Y.toFixed(2)} * d, .42 + ${(Y - .42).toFixed(2)} * d, t);
        y += max(0., -s) * 5.; r += max(0., -s) * .5 + max(0., s - 1.) * 5.;
        float a = aSeed.x + 1.02 * pow(1. - q, 1.9) - .5 * pow(q, 2.2) - max(0., s - 1.) * 1.4 + max(0., -s) * .9;
        vA = (1. - aEnd) * smoothstep(-.6, -.25, s) * (1. - smoothstep(1., 1.14, s));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(r * cos(a), y, r * sin(a), 1.);
      }`,
    fragmentShader: 'uniform float uA;varying float vA;void main(){gl_FragColor=vec4(1.,.94,.84,vA*uA*.85);}'
  }));
  m.frustumCulled = false;
  return m;
};

function start() {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene(), camera = new PerspectiveCamera(26, 1, 1, 120);

  // A dark product studio baked into reflections: long softboxes, one orange strip.
  const room = new Scene(); room.background = new Color(0x0c0b0a);
  const lamp = (w, h, d, x, y, z, color, power) => {
    const m = new Mesh(new BoxGeometry(w, h, d), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) }));
    m.position.set(x, y, z); room.add(m);
  };
  lamp(10, .3, 3, -2, 9, 3, '#fff6ea', 10); lamp(.3, 9, 3, -10, 2, 2, '#ffffff', 7); lamp(3, 6, .3, 4, 4, 10, '#efe6da', 2.4);
  lamp(.3, 6, 7, 10, -1, 0, '#ff5b1f', 8); lamp(9, 1.4, .3, 0, 5, -10, '#ffffff', 4); lamp(6, .3, 6, 2, -9, 2, '#6f675c', 1.2);
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room, .02).texture; pmrem.dispose();
  scene.add(new HemisphereLight(0xfff4e6, 0x1a1512, .3));
  const sun = new DirectionalLight(0xfff3e4, 2.1);
  sun.position.set(-5, 8, 9); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 4; sun.shadow.bias = -.0008; sun.shadow.normalBias = .04;
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 2, far: 26 });
  scene.add(sun);

  const pose = new Group(), tilt = new Group(), wheel = new Group();
  scene.add(pose); pose.add(tilt); tilt.add(wheel);
  tilt.rotation.set(.98, 0, -.3, 'ZXY');
  const add = (geo, mat, to) => { const m = new Mesh(geo, mat); m.castShadow = m.receiveShadow = true; to.add(m); return m; };
  // Depth first, so overlapping blades are lit once per pixel instead of several times.
  const mask = new MeshBasicMaterial({ colorWrite: false, side: DoubleSide }), pre = [];
  const solid = (geo, mat, to) => { const m = add(geo, mat, to), d = new Mesh(geo, mask); d.renderOrder = -1; to.add(d); pre.push(d); return m; };
  solid(blades(), alloy('#dcd8d2', .27, 'length(vO.xz)*38.'), wheel);
  solid(turned(hubRuns), alloy('#cfcac3', .24, 'length(vO.xz)*30.+vO.y*30.'), wheel);
  solid(housing(), alloy('#77726b', .46, '0.'), tilt);
  const face = add(cuts(), new MeshBasicMaterial({ color: '#ff5b1f', side: DoubleSide, toneMapped: false }), tilt); face.castShadow = false;
  const flow = streaks(520); wheel.add(flow);

  /* ---------- views ---------- */
  const HOLD = 5200, WIPE = 1500;
  let from = 3, to = still.matches ? 2 : 0, wipe = still.matches ? 1.3 : 0, since = 0, auto = !still.matches, queued = null;
  const mark = () => tabs.forEach((b, i) => { b.setAttribute('aria-pressed', String(i === to)); if (i !== to) b.style.setProperty('--k', 0); });
  const show = i => {
    if (i === to) { queued = null; return; }
    if (wipe < 1.2 && !still.matches) { queued = i; return; }
    from = to; to = i; since = 0; wipe = still.matches ? 1.3 : 0; queued = null; mark();
  };
  tabs.forEach((b, i) => {
    const choose = () => { auto = false; tabs.forEach(t => t.style.setProperty('--k', 0)); b.style.setProperty('--k', 1); show(i); };
    b.addEventListener('click', choose);
    b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') choose(); });
  });
  mark(); if (still.matches) tabs[to].style.setProperty('--k', 1);

  /* ---------- size and loop ---------- */
  let vw = 0, vh = 0, quality = 1, slow = 0, seen = 0, dist = 20;
  const size = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || (w === vw && h === vh)) return;
    vw = w; vh = h;
    renderer.setPixelRatio(Math.max(.8, Math.min(devicePixelRatio, 1.5) * quality)); renderer.setSize(w, h, false);
    camera.aspect = w / h;
    dist = wide.matches ? Math.max(20.5, 33 / camera.aspect) : Math.max(27, 19.5 / camera.aspect);
    camera.setViewOffset(w, h, ...(wide.matches ? [-w * .2, h * .035] : [-w * .05, h * .2]), w, h);
  };
  let on = false, raf = 0, last = 0, turn = 0, yaw = 0, vel = 0, drag = null, clock = 0, rate = .3;
  const glance = { x: 0, y: 0 }, goal = { x: 0, y: 0 };
  if (!still.matches) addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { goal.x = e.clientX / innerWidth * 2 - 1; goal.y = e.clientY / innerHeight * 2 - 1; } }, { passive: true });

  const tick = now => {
    raf = 0; if (!on) return;
    const dt = Math.min(50, now - last || 16); last = now;
    // Below about 26 frames a second, draw fewer pixels (two steps at most).
    if (++seen > 40 && quality > .6) { slow = slow * .92 + (dt > 38 ? .08 : 0); if (slow > .6) { quality *= .75; vw = 0; slow = 0; seen = 0; } }
    size();
    if (!still.matches) {
      clock += dt / 1000; since += dt;
      const p = clamp(since / WIPE, 0, 1); wipe = 1.3 * (p * p * (3 - 2 * p));
      if (queued !== null && wipe >= 1.2) show(queued);
      if (auto) { tabs[to].style.setProperty('--k', clamp(since / HOLD, 0, 1)); if (since > HOLD) show((to + 1) % 3); }
      rate += ((to === 1 ? 1.1 : to === 0 ? .16 : .42) - rate) * (1 - Math.exp(-dt / 700));
      turn += rate * dt / 1000;
      const k = 1 - Math.exp(-dt / 280); glance.x += (goal.x - glance.x) * k; glance.y += (goal.y - glance.y) * k;
      if (drag === null) { vel *= Math.exp(-dt / 450); yaw += vel * dt; yaw *= Math.exp(-dt / 9000); }
    }
    look.uFrom.value = from; look.uTo.value = to; look.uWipe.value = wipe;
    pre.forEach(d => { d.visible = from !== 3 || wipe > 1.25; });
    face.visible = from !== 3 || wipe > .85;
    const sim = clamp(wipe, 0, 1);
    flow.material.uniforms.uA.value = to === 1 ? sim : from === 1 ? 1 - sim : 0; flow.visible = flow.material.uniforms.uA.value > .01 && !still.matches;
    flow.material.uniforms.uT.value = clock;
    wheel.rotation.y = -turn;
    pose.rotation.set(glance.y * .07, yaw + glance.x * .13, 0);
    scene.environmentRotation.y = glance.x * .35;
    camera.position.set(0, 0, dist); camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(tick);
  };
  const wake = () => { if (on && !raf) { last = 0; raf = requestAnimationFrame(tick); } };
  new IntersectionObserver(e => { on = e[e.length - 1].isIntersecting && !document.hidden; wake(); }).observe(hero);
  document.addEventListener('visibilitychange', () => { const r = hero.getBoundingClientRect(); on = !document.hidden && r.bottom > 0 && r.top < innerHeight; wake(); });

  // Drag to turn. Vertical swipes still scroll the page (touch-action: pan-y).
  const grip = document.querySelector('.grip');
  grip.addEventListener('pointerdown', e => { drag = e.clientX; grip.setPointerCapture(e.pointerId); });
  grip.addEventListener('pointermove', e => { if (drag === null) return; const d = (e.clientX - drag) * .006; drag = e.clientX; yaw += d; vel = d / 16; });
  ['pointerup', 'pointercancel'].forEach(n => grip.addEventListener(n, () => { drag = null; }));
  grip.addEventListener('keydown', e => { const d = { ArrowLeft: -.2, ArrowRight: .2 }[e.key]; if (d) { yaw += d; e.preventDefault(); } });
  document.documentElement.classList.add('has-3d');
}

try { start(); } catch (err) { document.documentElement.classList.add('no-3d'); console.warn('3D view unavailable, showing a still image.', err); }
