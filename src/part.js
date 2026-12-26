// Scroll-driven 3D part. Source for Assets/part.js.
// Rebuild: npx esbuild src/part.js --bundle --minify --format=iife --outfile=Assets/part.js   (needs: npm i three)
// The shape is a simplified redraw of Assets/model2.png, not the original SolidWorks file.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Shape, Path, ExtrudeGeometry, CylinderGeometry, ConeGeometry,
  EdgesGeometry, BufferGeometry, Float32BufferAttribute, Mesh, LineSegments, MeshStandardMaterial, MeshBasicMaterial,
  LineBasicMaterial, HemisphereLight, DirectionalLight, Plane, Vector3, Color, BackSide, FrontSide, PlaneGeometry,
  ShaderMaterial, GridHelper, MathUtils, Vector2, Raycaster
} from 'three';

const { clamp, lerp, smoothstep } = MathUtils;
const stage = document.querySelector('.stage');
const canvas = document.getElementById('part');
const steps = [...document.querySelectorAll('.step')];
const still = matchMedia('(prefers-reduced-motion: reduce)');
const wide = matchMedia('(min-width: 861px)');

function start() {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.localClippingEnabled = true;
  const scene = new Scene();
  const camera = new PerspectiveCamera(26, 1, 1, 100);
  const part = new Group();
  scene.add(part);
  scene.add(new HemisphereLight(0xffffff, 0x5b6cb8, 1.7));
  const sun = new DirectionalLight(0xffffff, 2.6);
  sun.position.set(-3, 9, 7);
  scene.add(sun);

  /* ---------- materials ---------- */
  const cutY = new Plane(new Vector3(0, -1, 0), 99);
  const cutX = new Plane(new Vector3(1, 0, 0), 99);
  const clippingPlanes = [cutY, cutX];
  const shared = { uFlat: { value: 0 }, uLayers: { value: 0 }, uBg: { value: new Color() } };
  const NAVY = new Color('#15143a'), WHITE = new Color('#ffffff'), ORANGE = new Color('#ff5b1f'), STEEL = new Color('#c3c9de');

  const skin = () => {
    const m = new MeshStandardMaterial({ color: STEEL.clone(), roughness: .55, metalness: .12, clippingPlanes, side: FrontSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, shared);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vWY;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvWY=(modelMatrix*vec4(transformed,1.)).y;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWY;uniform float uFlat,uLayers;uniform vec3 uBg;')
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\nfloat l=smoothstep(.25,.5,abs(fract(vWY*15.+.5)-.5));gl_FragColor.rgb*=1.-l*.3*uLayers;gl_FragColor.rgb=mix(gl_FragColor.rgb,uBg,uFlat);');
    };
    return m;
  };
  const inside = new MeshBasicMaterial({ color: ORANGE, side: BackSide, clippingPlanes, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -4 });
  const line = new LineBasicMaterial({ color: NAVY.clone(), clippingPlanes });
  const caps = [];

  /* ---------- geometry ---------- */
  const W = 3.1, BACK = -2.4, FACE = .1, FRONT = 2.7, HZ = 1.4, MID = .22, TOP = .6, WALL = -1.2, P0 = .6, P1 = 2.3;

  const edges = (geo, seam) => {
    const e = new EdgesGeometry(geo, 25).getAttribute('position').array, keep = [];
    for (let i = 0; i < e.length; i += 6) {
      const a = [e[i], e[i + 1], e[i + 2]], b = [e[i + 3], e[i + 4], e[i + 5]];
      if (!seam || !seam(a, b, a.map((v, k) => (v + b[k]) / 2))) keep.push(...a, ...b);
    }
    return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(keep, 3));
  };
  const solid = (geo, group, mat, seam) => {
    const cap = new Mesh(geo, inside);
    caps.push(cap);
    group.add(new Mesh(geo, mat), cap, new LineSegments(edges(geo, seam), line));
  };
  const near = (a, b) => Math.abs(a - b) < 1e-3;
  const slotPath = (P, half, r) => {
    const s = new P();
    s.moveTo(-half, -HZ - r); s.lineTo(half, -HZ - r); s.absarc(half, -HZ, r, -Math.PI / 2, Math.PI / 2, false);
    s.lineTo(-half, -HZ + r); s.absarc(-half, -HZ, r, Math.PI / 2, Math.PI * 1.5, false);
    return s;
  };
  const circle = (P, x, r) => { const p = new P(); p.absarc(x, -HZ, r, 0, Math.PI * 2, false); return p; };
  // Plan shapes are drawn in (x, -z) and turned flat, so height runs up +y.
  const flat = (shape, y0, y1) => new ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false, curveSegments: 28 }).rotateX(-Math.PI / 2).translate(0, y0, 0);
  const plan = (grow) => {
    const s = new Shape();
    [[-W, -BACK], [-W, -FACE], [-W, -FRONT + .55], [-W + .55, -FRONT], [W - .55, -FRONT], [W, -FRONT + .55], [W, -FACE], [W, -BACK]]
      .forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y));
    s.closePath();
    s.holes.push(circle(Path, -2.05, .3 + grow), circle(Path, 2.05, .3 + grow), slotPath(Path, .72, .2 + grow));
    return s;
  };

  const plate = new Group(), block = new Group(), pinA = new Group(), pinB = new Group();
  part.add(plate, block, pinA, pinB);
  const plateMat = skin(), blockMat = skin(), pinMat = skin();
  const bore = m => Math.abs(m[2] - HZ) < .55 && Math.abs(m[0]) < 2.6;
  solid(flat(plan(0), 0, MID), plate, plateMat, (a, b, m) => near(a[1], MID) && near(b[1], MID) && !bore(m));
  solid(flat(plan(.14), MID, TOP), plate, plateMat, (a, b, m) =>
    (near(a[1], MID) && near(b[1], MID) && !bore(m)) || (near(a[1], TOP) && near(b[1], TOP) && m[2] < FACE - .01) ||
    (near(a[0], b[0]) && near(Math.abs(m[0]), W) && near(m[2], FACE)));

  // Block: side profiles (z, y) extruded along x, with a pocket between P0 and P1.
  const H = 1.75;
  const full = [[BACK, 0], [-.35, 0], [-.35, .55], [FACE, .55], [FACE, H - .45], [FACE, H], [BACK + .9, H], [BACK, H - .55]];
  const wall = [[BACK, 0], [WALL, 0], [WALL, H], [BACK + .9, H], [BACK, H - .55]];
  const prism = (pts, x0, x1) => {
    const s = new Shape();
    pts.forEach(([z, y], i) => i ? s.lineTo(-z, y) : s.moveTo(-z, y));
    s.closePath();
    return new ExtrudeGeometry(s, { depth: x1 - x0, bevelEnabled: false }).rotateY(Math.PI / 2).translate(x0, 0, 0);
  };
  const seamX = x => (a, b, m) => near(a[0], x) && near(b[0], x) && m[2] < WALL - .01;
  const foot = (a, b, m) => near(a[1], 0) && near(b[1], 0) && (near(m[2], BACK) || near(Math.abs(m[0]), W));
  const any = (...f) => (...p) => f.some(g => g(...p));
  solid(prism(full, -W, P0), block, blockMat, any(seamX(P0), foot));
  solid(prism(wall, P0, P1), block, blockMat, any(seamX(P0), seamX(P1), foot));
  solid(prism(full, P1, W), block, blockMat, any(seamX(P1), foot));
  block.position.y = TOP;

  const pin = (x0, x1, g) => solid(new CylinderGeometry(.27, .27, x1 - x0, 40).rotateZ(Math.PI / 2).translate((x0 + x1) / 2, 0, 0), g, pinMat);
  pin(-W - .25, P0 + .1, pinA);
  pin(P1 - .05, W + .45, pinB);

  // Previous revision outline, used in the last step.
  const ghostMat = new LineBasicMaterial({ color: ORANGE, transparent: true, opacity: 0 });
  const ghost = new Group();
  block.children.filter(c => c.isLineSegments).forEach(c => ghost.add(new LineSegments(c.geometry, ghostMat)));
  ghost.position.y = TOP;
  part.add(ghost);

  // Orange liners that light up when a feature is picked.
  const hot = new MeshBasicMaterial({ color: ORANGE });
  const liner = (outer, inner) => { outer.holes.push(inner); const m = new Mesh(flat(outer, .02, TOP + .025), hot); m.visible = false; plate.add(m); return m; };
  const marks = {
    slot: [liner(slotPath(Shape, .72, .42), slotPath(Path, .72, .335))],
    holes: [liner(circle(Shape, -2.05, .53), circle(Path, -2.05, .435)), liner(circle(Shape, 2.05, .53), circle(Path, 2.05, .435))]
  };

  /* ---------- printer and ground ---------- */
  // Soft contact shadow, computed per pixel with a little noise so it never bands.
  const shade = new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { k: { value: 1 } },
    vertexShader: 'varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec2 p;uniform float k;void main(){float d=1.-smoothstep(.3,1.,length(p));float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.99,78.23)))*43758.5);gl_FragColor=vec4(.03,.03,.16,d*.55*k+(n-.5)*.012*step(.001,d));}'
  });
  const shadow = new Mesh(new PlaneGeometry(10.4, 9), shade);
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = -.03; part.add(shadow);
  const bed = new GridHelper(9, 18, 0x8f9cf0, 0x5561b8);
  bed.material.transparent = true; bed.position.y = -.02; part.add(bed);
  const nozzle = new Group();
  const tip = new Mesh(new ConeGeometry(.26, .5, 28).rotateX(Math.PI).translate(0, .25, 0), new MeshStandardMaterial({ color: ORANGE, roughness: .4 }));
  const body = new Mesh(new CylinderGeometry(.34, .34, .75, 28).translate(0, .87, 0), new MeshStandardMaterial({ color: '#e9ecf7', roughness: .5 }));
  nozzle.add(tip, body); part.add(nozzle);

  /* ---------- reactive sheet ---------- */
  // A mesh surface under the part, coloured like a stress plot. The pointer presses into it; clicks send ripples.
  const sheet = new Mesh(new PlaneGeometry(64, 64, 120, 120).rotateX(-Math.PI / 2), new ShaderMaterial({
    uniforms: {
      uT: { value: 0 }, uP: { value: new Vector2(40, 40) }, uPress: { value: 0 }, uShow: { value: 1 }, uBg: shared.uBg,
      uRip: { value: [0, 1, 2].map(() => new Vector3(0, 0, -99)) }, uRes: { value: new Vector2(1, 1) }, uWide: { value: 1 }
    },
    vertexShader: `
      uniform float uT, uPress, uShow; uniform vec2 uP; uniform vec3 uRip[3];
      varying vec2 vG; varying float vH, vHot;
      void main() {
        vec2 g = position.xz; float r = length(g), h, d = distance(g, uP);
        h = .55 * sin(g.x * .42 + uT * .5) * cos(g.y * .36 - uT * .38) + .3 * sin((g.x + g.y) * .3 - uT * .62);
        vHot = exp(-d * d * .16) * uPress;
        h -= vHot * 1.9;
        for (int i = 0; i < 3; i++) {
          float a = uT - uRip[i].z, x = distance(g, uRip[i].xy) - a * 6.5;
          float w = exp(-x * x * .55) * exp(-a * .85) * step(0., a);
          h += w * 1.15; vHot += w * .55;
        }
        h *= smoothstep(3.4, 7.5, r);
        vG = g; vH = h;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(g.x, h * uShow - .1, g.y, 1.);
      }`,
    fragmentShader: `
      uniform vec3 uBg; uniform vec2 uRes; uniform float uShow, uWide;
      varying vec2 vG; varying float vH, vHot;
      float grid(vec2 p, float w) { vec2 f = fwidth(p), g = abs(fract(p - .5) - .5) / f; return 1. - min(min(g.x, g.y) / w, 1.); }
      void main() {
        vec2 s = gl_FragCoord.xy / uRes;
        float text = uWide > .5 ? 1. - smoothstep(.3, .56, s.x) : 1. - smoothstep(.42, .62, s.y);
        float hot = clamp(vHot, 0., 1.) * mix(1., .44, text);
        vec3 c = mix(uBg, vec3(.02, .2, .62), smoothstep(.0, -.95, vH) * .8);
        c = mix(c, vec3(.13, .52, 1.), smoothstep(.0, 1., vH) * mix(.75, .12, text));
        c = mix(c, vec3(.36, .2, .78), smoothstep(.1, .45, hot) * .85);
        c = mix(c, vec3(1., .357, .122), smoothstep(.36, .82, hot));
        float line = grid(vG, 1.1) * .3 + grid(vG / 4., 1.4) * .22;
        c = mix(c, vec3(1.), line * mix(1., .3, text) * (.75 + hot));
        gl_FragColor = vec4(mix(uBg, c, uShow), 1.);
      }`
  }));
  sheet.renderOrder = 1; // after the part, so hidden pixels are skipped
  scene.add(sheet);
  const su = sheet.material.uniforms;
  const ray = new Raycaster(), ground = new Plane(new Vector3(0, 1, 0), .1), hit = new Vector3(), aim = new Vector2(), goal = new Vector2(40, 40);
  let press = 0, clock = 0, slot = 0, landed = false;
  const find = e => {
    const r = canvas.getBoundingClientRect();
    aim.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
    ray.setFromCamera(aim, camera);
    return ray.ray.intersectPlane(ground, hit);
  };
  const ripple = (x, z) => { su.uRip.value[slot++ % 3].set(x, z, clock); };
  if (!still.matches) {
    stage.addEventListener('pointermove', e => { if (find(e)) { if (press < .02) su.uP.value.set(hit.x, hit.z); goal.set(hit.x, hit.z); press = 1; } }, { passive: true });
    stage.addEventListener('pointerleave', () => { press = 0; });
    stage.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') press = 0; });
    stage.addEventListener('pointercancel', () => { press = 0; });
    stage.addEventListener('pointerdown', e => { if (!e.target.closest('a, button') && find(e)) ripple(hit.x, hit.z); });
  }

  /* ---------- size ---------- */
  let vw = 0, vh = 0, quality = 1, slow = 0, seen = 0;
  const size = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || (w === vw && h === vh)) return;
    vw = w; vh = h;
    renderer.setPixelRatio(Math.max(.8, Math.min(devicePixelRatio, 1.75) * quality));
    renderer.setSize(w, h, false);
    renderer.getDrawingBufferSize(su.uRes.value); su.uWide.value = wide.matches ? 1 : 0;
    camera.aspect = w / h;
    const fit = wide.matches ? Math.max(20.5, 33 / camera.aspect) : Math.max(34, 17.6 / camera.aspect);
    camera.position.set(-.62, .62, .72).normalize().multiplyScalar(fit);
    camera.lookAt(0, .75, 0);
    if (wide.matches) camera.setViewOffset(w, h, -w * .235, -h * .02, w, h);
    else camera.setViewOffset(w, h, 0, h * .225, w, h);
    camera.updateProjectionMatrix();
  };

  /* ---------- scroll state ---------- */
  // pos counts steps: 0 hero, 1 model, 2 fit, 3 print, 4 revise. q is progress inside each step.
  const read = () => {
    const H = innerHeight;
    let pos = 0; const q = [];
    steps.forEach((s, i) => {
      const r = s.getBoundingClientRect();
      q[i] = clamp(-r.top / Math.max(1, r.height - H), 0, 1);
      if (i) pos += clamp(1 - r.top / H, 0, 1);
    });
    return { pos, q };
  };
  const at = (pos, i, reach = .55) => smoothstep(1 - Math.abs(pos - i), 1 - reach, .95);
  const bgs = ['#0d5be1', '#0d5be1', '#0d5be1', '#15143a', '#0d5be1'].map(c => new Color().setStyle(c, 'srgb-linear'));

  let spin = 0, vel = 0, drag = null, picked = null, pos = 0, q = steps.map(() => 0), intro = still.matches ? 1 : 0, first = 0;
  const bg = new Color(), tint = new Color();
  const out = t => 1 - (1 - t) ** 3;

  const draw = now => {
    const model = at(pos, 1), fit = at(pos, 2), print = at(pos, 3), revise = at(pos, 4), hero = at(pos, 0);
    const i = Math.min(3, Math.floor(pos)), f = smoothstep(pos - i, .3, .7);
    bg.lerpColors(bgs[i], bgs[i + 1], f);
    stage.style.backgroundColor = `rgb(${[bg.r, bg.g, bg.b].map(v => Math.round(v * 255)).join()})`;
    shared.uBg.value.copy(bg);

    // First load: the plate extrudes, the block rises, the pins slide home.
    const a = out(clamp(intro / .38, 0, 1)), b = out(clamp((intro - .28) / .4, 0, 1)), c = out(clamp((intro - .58) / .42, 0, 1));
    plate.scale.y = Math.max(.001, a);
    const grown = 1 + .3 * revise * smoothstep(q[4], 0, .55);
    block.scale.y = Math.max(.001, b) * grown; block.visible = b > 0;
    ghostMat.opacity = revise * smoothstep(q[4], 0, .2); ghost.visible = ghostMat.opacity > .01;

    const apart = fit * (1 - smoothstep(q[2], .02, .5));
    const slide = (1 - c) * 2.6 + apart * 1.7;
    const py = TOP * a + (H - .4) * grown;
    pinA.position.set(0, py + slide * .5, FACE + .03 + slide); pinB.position.set(0, py + slide * .5, FACE + .03 + slide);
    pinA.visible = pinB.visible = c > 0;

    // Model step starts as line work and becomes solid.
    const flatness = model * (1 - smoothstep(q[1], .05, .6));
    shared.uFlat.value = flatness;
    line.color.lerpColors(NAVY, WHITE, flatness);

    // Fit step finishes with a section cut; print step grows in layers.
    const section = fit * smoothstep(q[2], .55, .95);
    const top = 3.1, height = lerp(top, .06 + q[3] * (top - .1), smoothstep(print, .2, .8));
    cutY.constant = print > .01 ? height : 99;
    const cx = lerp(-3.6, -2.05, section);
    part.rotation.y = lerp(0, .32, revise) + (hero + model * .4) * spin - .12 * print - section * .2;
    part.updateMatrixWorld();
    cutX.normal.set(1, 0, 0); cutX.constant = section > .01 ? -cx : 99;
    cutX.applyMatrix4(part.matrixWorld);
    const cut = section > .01 || print > .01;
    caps.forEach(m => { m.visible = cut; });
    shared.uLayers.value = print;

    // The sheet is lively in the hero, quieter behind the steps, and gone on the print bed.
    su.uShow.value = Math.max(hero, (1 - print) * .42) * a; sheet.visible = su.uShow.value > .01; su.uT.value = clock;
    bed.material.opacity = print * .8; bed.visible = print > .01;
    shade.uniforms.k.value = a * (1 - print); shadow.visible = print < .99;
    nozzle.visible = print > .3 && q[3] < .995;
    nozzle.position.set(Math.sin(now * .0031) * 2.5, height + .02, .1 + Math.sin(now * .0047) * 1.9);

    // Picked feature.
    const paint = (m, on) => m.color.copy(on ? tint.copy(ORANGE) : STEEL);
    paint(plateMat, picked === 'plate'); paint(blockMat, picked === 'block'); paint(pinMat, picked === 'pins');
    marks.slot.forEach(m => { m.visible = picked === 'slot'; }); marks.holes.forEach(m => { m.visible = picked === 'holes'; });
    renderer.render(scene, camera);
  };

  /* ---------- loop ---------- */
  let on = false, raf = 0, last = 0;
  const tick = now => {
    raf = 0;
    if (!on) return;
    const dt = Math.min(50, now - last || 16); last = now;
    // Below about 26 frames a second, draw fewer pixels (two steps at most). A steady 30 is left alone.
    if (++seen > 40 && quality > .6) { slow = slow * .92 + (dt > 38 ? .08 : 0); if (slow > .6) { quality *= .75; vw = 0; slow = 0; seen = 0; } }
    size();
    const t = read();
    if (still.matches) { pos = Math.round(t.pos); q = [0, .7, 1, .55, 1]; intro = 1; }
    else {
      const k = 1 - Math.exp(-dt / 90);
      pos += (t.pos - pos) * k; q = q.map((v, i) => v + (t.q[i] - v) * k);
      first ||= now; intro = Math.min(1, (now - first) / 1900);
      clock += dt / 1000;
      su.uP.value.lerp(goal, 1 - Math.exp(-dt / 130)); su.uPress.value += (press - su.uPress.value) * (1 - Math.exp(-dt / 220));
      if (!landed && intro > .97) { landed = true; ripple(0, 0); }
      if (!drag) { vel *= Math.exp(-dt / 500); spin += vel * dt; if (Math.abs(vel) < 2e-5) spin += Math.sin(now * .0005) * dt * .00005; }
    }
    draw(now);
    raf = requestAnimationFrame(tick);
  };
  const wake = () => { if (on && !raf) { last = 0; raf = requestAnimationFrame(tick); } };
  new IntersectionObserver(e => { on = e[e.length - 1].isIntersecting && !document.hidden; wake(); }).observe(stage);
  document.addEventListener('visibilitychange', () => { const r = stage.getBoundingClientRect(); on = !document.hidden && r.bottom > 0 && r.top < innerHeight; wake(); });

  // Drag to turn. Vertical swipes still scroll the page (touch-action: pan-y).
  const grip = document.querySelector('.grip');
  grip.addEventListener('pointerdown', e => { drag = e.clientX; grip.setPointerCapture(e.pointerId); });
  grip.addEventListener('pointermove', e => { if (drag === null) return; const d = (e.clientX - drag) * .008; drag = e.clientX; spin += d; vel = d / 16; });
  ['pointerup', 'pointercancel'].forEach(n => grip.addEventListener(n, () => { drag = null; }));
  grip.addEventListener('keydown', e => { const d = { ArrowLeft: -.2, ArrowRight: .2 }[e.key]; if (d) { spin += d; e.preventDefault(); } });

  const buttons = [...document.querySelectorAll('[data-feature]')];
  let locked = null;
  const pick = f => { picked = f; buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.feature === f))); };
  buttons.forEach(b => {
    b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') pick(b.dataset.feature); });
    b.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') pick(locked); });
    b.addEventListener('click', () => { locked = locked === b.dataset.feature ? null : b.dataset.feature; pick(locked); });
  });
  document.documentElement.classList.add('has-3d');
}

try { start(); } catch (err) { document.documentElement.classList.add('no-3d'); console.warn('3D view unavailable, showing the still render.', err); }
