// SolidWorks projects viewer: real parts exported from SolidWorks, packed in Assets/models/*.bin (gzipped: header, points, indices).
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, LineSegments, BufferGeometry, BufferAttribute, BoxGeometry, EdgesGeometry,
  MeshStandardMaterial, MeshBasicMaterial, LineBasicMaterial, DirectionalLight, HemisphereLight, Color, DoubleSide,
  PMREMGenerator, ACESFilmicToneMapping, MathUtils, Matrix4, Quaternion, Box3, Vector3, Plane
} from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const { clamp } = MathUtils;
const STEEL = ['#c9c4bc', .34, .9], DARK = ['#57524c', .42, .85], BONE = ['#ddd6ca', .55, .05], ORANGE = ['#ff5b1f', .5, .1];
// turn/lift: opening angle. cut: axis of the section plane. look: finish per part.
const SET = {
  // cutOnly: parts the section plane goes through. Rotor parts (r in the file) turn about x, the way the blade twist needs.
  jet: { zoom: 1.24, turn: -.62, lift: .3, cut: 'z', cutOnly: ['casing', 'lettering'], finish: STEEL, look: { casing: ['#cfd3dc', .38, .35], lettering: ['#14205e', .45, .1], fan_blades: ['#8d9096', .3, .95], fan_trim: ['#b9bcc4', .3, .95], spinner: ['#dcdcdc', .25, .95], spiral: ['#2c2c2c', .5, .3], rear_blades: ['#6d6e75', .35, .9], shaft_core: ['#d2d2d2', .25, .95], tail: ['#8a8a8a', .35, .9] } },
  engine: { turn: -.5, lift: .42, cut: 'z', finish: STEEL },
  station: { turn: -.55, lift: .2, finish: BONE, look: { top_cover: DARK, motor: ORANGE, motor_board: STEEL, sensor_holder: STEEL, base: DARK } },
  gripper: { turn: -.6, lift: .42, finish: STEEL, apart: (n, y) => ({ Body: [-55, 0, 0], Large_Pin: [0, 0, 75], Small_Pin: [40, y * 62, 60], Grip: [75, y * 62, 0] }[n] || [30, y * 48, 0]), look: { Arm1: DARK, Arm2: DARK, Grip: ORANGE } },
  gear: { turn: .75, lift: .35, cut: 'x', finish: STEEL },
  valve: { turn: -.6, lift: .35, cut: 'z', finish: STEEL },
  bracket: { turn: -.7, lift: .45, finish: STEEL },
  rim: { turn: .6, lift: .12, cut: 'x', finish: DARK }
};

function start(root) {
  const canvas = root.querySelector('canvas'), slider = root.querySelector('input'), label = root.querySelector('.stage label'), note = root.querySelector('.stage [role=status]'), spinner = root.querySelector('.spin');
  const buttons = [...root.querySelectorAll('[data-model]')].filter(b => SET[b.dataset.model]);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08; renderer.localClippingEnabled = true;
  const scene = new Scene(), camera = new PerspectiveCamera(26, 1, 1, 100);
  const room = new Scene(); room.background = new Color(0x1a1715);
  const lamp = (w, h, d, x, y, z, color, power) => { const m = new Mesh(new BoxGeometry(w, h, d), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) })); m.position.set(x, y, z); room.add(m); };
  lamp(10, .3, 5, 0, 9, 2, '#fff6ea', 9); lamp(.3, 8, 5, -10, 2, 2, '#ffffff', 5); lamp(5, 5, .3, 4, 3, 10, '#efe6da', 2); lamp(.3, 6, 4, 10, 0, -2, '#ff9a6b', 2.2);
  const pm = new PMREMGenerator(renderer); scene.environment = pm.fromScene(room, .03).texture; pm.dispose();
  scene.add(new HemisphereLight(0xfff4e6, 0x3a302a, .5));
  const sun = new DirectionalLight(0xfff3e4, 1.7); sun.position.set(-4, 7, 8); scene.add(sun);
  const pivot = new Group(); scene.add(pivot); pivot.rotation.order = 'XYZ';

  const plane = new Plane(), cutOn = { value: 0 };
  // Inner faces of a cut solid are painted flat orange, so the section reads as a filled cut.
  const metal = ([color, roughness, metalness], cuttable) => {
    const m = new MeshStandardMaterial({ color, roughness, metalness, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    m.onBeforeCompile = s => { s.uniforms.uCut = cuttable ? cutOn : { value: 0 }; s.fragmentShader = 'uniform float uCut;\n' + s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif(uCut>.5&&!gl_FrontFacing)gl_FragColor=vec4(1.,.357,.122,1.);'); };
    return m;
  };
  const ink = new LineBasicMaterial({ color: '#14110f', transparent: true, opacity: .55 }), inkCut = ink.clone();

  const isCut = (conf, name) => conf.cut && (!conf.cutOnly || conf.cutOnly.includes(name));
  const cache = {};
  const fetchModel = key => cache[key] ||= (async () => {
    const res = await fetch(`Assets/models/${key}.bin`); if (!res.ok) throw Error(res.status);
    const buf = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), at = 4 + n;
    const conf = SET[key], shapes = {}, model = new Group(), parts = [];
    for (const [name, m] of Object.entries(head.meshes)) {
      const q = new Uint16Array(buf, at + m.p[0], m.p[1]), p = new Float32Array(q.length);
      for (let i = 0; i < q.length; i++) p[i] = q[i] * m.s + m.lo[i % 3];
      const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(p, 3));
      g.setIndex(new BufferAttribute(new (m.w === 4 ? Uint32Array : Uint16Array)(buf, at + m.i[0], m.i[1]), 1));
      shapes[name] = [toCreasedNormals(g, .6), new EdgesGeometry(g, 28), metal(conf.look?.[name] || conf.finish, isCut(conf, name)), name];
      await new Promise(r => setTimeout(r));
    }
    for (const part of head.parts) {
      const [solid, edges, mat] = shapes[part.m], o = new Group(), t = part.t;
      if (t) { new Matrix4().set(t[0], t[3], t[6], t[9], t[1], t[4], t[7], t[10], t[2], t[5], t[8], t[11], 0, 0, 0, 1).decompose(o.position, o.quaternion, o.scale); }
      o.add(new Mesh(solid, mat), new LineSegments(edges, isCut(conf, part.m) ? inkCut : ink)); model.add(o); parts.push({ o, name: part.m, home: o.position.clone(), rotor: part.r && o.quaternion.clone() });
    }
    const box = new Box3().setFromObject(model), mid = box.getCenter(new Vector3()), size = box.getSize(new Vector3()), k = 2 / size.length();
    parts.forEach(p => { p.home.sub(mid); p.out = new Box3().setFromObject(p.o).getCenter(new Vector3()).sub(mid); if (conf.apart) p.out.set(...conf.apart(p.name, Math.sign(p.out.y))); p.o.position.copy(p.home); });
    model.scale.setScalar(k);
    return { model, parts, size, k, conf, mats: Object.values(shapes).filter(s => isCut(conf, s[3])).map(s => s[2]), rotors: parts.filter(p => p.rotor) };
  })();

  let now = null, want = '', turn = 0, lift = .3, vel = 0, drag = null, touched = false, amount = 0, appear = 1;
  const say = t => { note.textContent = t; };
  const pick = async key => {
    want = key;
    buttons.forEach(b => b.setAttribute('aria-expanded', String(b.dataset.model === key)));
    const wait = setTimeout(() => say('Loading model'), 200);
    try {
      const next = await fetchModel(key); if (want !== key) return;
      if (now) pivot.remove(now.model);
      now = next; pivot.add(now.model); turn = now.conf.turn; lift = now.conf.lift; vel = 0; touched = false; amount = 0; slider.value = 0; appear = calm ? 1 : 0;
      const mode = now.conf.cut ? 'Cut open' : now.parts.length > 1 ? 'Take apart' : '';
      label.textContent = mode; label.parentNode.hidden = !mode; spinner.hidden = !now.rotors.length; say('');
    } catch (e) { delete cache[key]; if (want === key) say('This model could not load. Check your connection and try again.'); console.warn('Model unavailable', e); }
    finally { clearTimeout(wait); }
    wake();
  };
  buttons.forEach(b => b.addEventListener('click', () => pick(b.dataset.model)));

  // Slow enough that the 30 blades never seem to run backwards at 30 or 60 frames a second.
  let spinning = !calm, angle = 0; const axis = new Vector3(1, 0, 0), roll = new Quaternion();
  const mark = () => { spinner.textContent = spinning ? 'Pause' : 'Spin'; }; mark();
  spinner.addEventListener('click', () => { spinning = !spinning; mark(); });

  let on = false, raf = 0, last = 0, w = 0, h = 0;
  const n = new Vector3(), c = new Vector3();
  const frame = t => {
    raf = 0; if (!on || !now) return;
    const dt = Math.min(50, t - last || 16); last = t;
    if (canvas.clientWidth !== w || canvas.clientHeight !== h) { w = canvas.clientWidth; h = canvas.clientHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.setViewOffset(w, h, 0, h * .045, w, h); }
    if (drag === null) { turn += vel * dt; vel *= Math.exp(-dt / 350); if (!touched && !calm) turn += dt * .00022; }
    amount += (slider.value / 100 - amount) * (calm ? 1 : 1 - Math.exp(-dt / 130));
    appear += (1 - appear) * (1 - Math.exp(-dt / 180));
    const cut = now.conf.cut, many = !cut && now.parts.length > 1;
    if (many) now.parts.forEach(p => p.o.position.copy(p.home).addScaledVector(p.out, amount * 1.05));
    if (now.rotors.length) { if (spinning) angle -= dt * .002; roll.setFromAxisAngle(axis, angle); now.rotors.forEach(p => p.o.quaternion.multiplyQuaternions(roll, p.rotor)); canvas.dataset.angle = angle.toFixed(3); }
    pivot.rotation.set(lift, turn, 0); pivot.scale.setScalar(.9 + .1 * appear); canvas.style.opacity = appear; pivot.updateMatrixWorld();
    const cutting = cut && amount > .004;
    if (cutting) {   // from the near edge to the middle of the part
      n.set(cut === 'x' ? -1 : 0, 0, cut === 'z' ? -1 : 0); c.copy(n).multiplyScalar(-now.size[cut] * .5 * (1 - amount) - .01);
      plane.setFromNormalAndCoplanarPoint(n, c).applyMatrix4(now.model.matrixWorld);
    }
    cutOn.value = cutting ? 1 : 0; const planes = cutting ? [plane] : [];
    [...now.mats, inkCut].forEach(m => { if ((m.clippingPlanes?.length || 0) !== planes.length) m.needsUpdate = true; m.clippingPlanes = planes; });
    camera.position.z = 1.08 / (now.conf.zoom || 1) * (1 + (many ? amount * .7 : 0)) / Math.sin(13 * Math.PI / 180) / Math.min(1, camera.aspect * 1.05); camera.updateProjectionMatrix(); camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  };
  const wake = () => { if (on && now && !raf) { last = 0; raf = requestAnimationFrame(frame); } };
  new IntersectionObserver(e => { on = e[e.length - 1].isIntersecting; wake(); }).observe(canvas);
  new IntersectionObserver((e, o) => { if (e.some(x => x.isIntersecting)) { o.disconnect(); if (!want) pick(buttons[0].dataset.model); } }, { rootMargin: '500px' }).observe(root);

  canvas.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; touched = true; vel = 0; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return; const dx = (e.clientX - drag[0]) * .008, dy = (e.clientY - drag[1]) * .006; drag = [e.clientX, e.clientY];
    turn += dx; vel = dx / 16; if (e.pointerType === 'mouse') lift = clamp(lift + dy, -1.4, 1.4);
  });
  ['pointerup', 'pointercancel'].forEach(x => canvas.addEventListener(x, () => { drag = null; }));
  canvas.addEventListener('keydown', e => { const k = { ArrowLeft: [-.2, 0], ArrowRight: [.2, 0], ArrowUp: [0, -.15], ArrowDown: [0, .15] }[e.key]; if (k) { touched = true; turn += k[0]; lift = clamp(lift + k[1], -1.4, 1.4); e.preventDefault(); } });
}

const root = document.querySelector('.models');
if (root) try { start(root); root.classList.add('live'); } catch (e) { console.warn('3D models unavailable, showing the project list.', e); }
