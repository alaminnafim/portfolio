// Scroll-driven 3D part. Source for Assets/part.js.
// Rebuild: npx esbuild src/part.js --bundle --minify --format=iife --outfile=Assets/part.js   (needs: npm i three)
// The shape is a simplified redraw of Assets/model2.png, not the original SolidWorks file.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Shape, Path, ExtrudeGeometry, CylinderGeometry, ConeGeometry,
  EdgesGeometry, BufferGeometry, Float32BufferAttribute, Mesh, LineSegments, MeshStandardMaterial, MeshBasicMaterial,
  LineBasicMaterial, HemisphereLight, DirectionalLight, Plane, Vector3, Color, BackSide, FrontSide, PlaneGeometry,
  ShaderMaterial, GridHelper, MathUtils, Vector2, Raycaster,
  PMREMGenerator, ACESFilmicToneMapping, PCFSoftShadowMap, ShadowMaterial, BoxGeometry, CanvasTexture, LinearFilter, SRGBColorSpace
} from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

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
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;

  // A small photo studio, baked once into reflections: overhead softbox, blue strip, warm kicker.
  const room = new Scene();
  room.background = new Color(0x0b1436);
  const lamp = (w, h, d, x, y, z, color, power) => {
    const m = new Mesh(new BoxGeometry(w, h, d), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) }));
    m.position.set(x, y, z); room.add(m);
  };
  lamp(9, .3, 5, -1, 8, 1, '#ffffff', 9);
  lamp(.3, 6, 9, -10, 3, 3, '#dfe8ff', 5);
  lamp(7, 5, .3, 3, 3, 10, '#b9ccff', 2.6);
  lamp(.3, 7, 5, 10, 3, -3, '#2f74ff', 7);
  lamp(8, 2.4, .3, 0, 2, -10, '#ffffff', 3);
  lamp(3, 1, .3, -6, 1, 9, '#ff6a2b', 5);
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room, .025).texture;
  pmrem.dispose();
  scene.add(new HemisphereLight(0xffffff, 0x2a3f9a, .35));
  const sun = new DirectionalLight(0xffffff, 1.7);
  sun.position.set(-3.5, 9, 4.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 5; sun.shadow.bias = -.0006; sun.shadow.normalBias = .03;
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 22 });
  scene.add(sun);

  /* ---------- materials ---------- */
  const cutY = new Plane(new Vector3(0, -1, 0), 99);
  const cutX = new Plane(new Vector3(1, 0, 0), 99);
  const clippingPlanes = [cutY, cutX];
  const shared = { uFlat: { value: 0 }, uLayers: { value: 0 }, uBg: { value: new Color() }, uCore: { value: new Color() }, uRes: { value: new Vector2(1, 1) }, uC: { value: new Vector2(.6, .5) } };
  // Screen-space backdrop: a pool of light behind the part, dithered so it never bands.
  const BACKDROP = `
    uniform vec3 uBg, uCore; uniform vec2 uRes, uC;
    vec3 backdrop() {
      vec2 s = gl_FragCoord.xy / uRes, d = (s - uC) * vec2(max(uRes.x / uRes.y, .75), 1.);
      float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
      return mix(uCore, uBg, smoothstep(.0, 1.05, length(d))) + n / 170.;
    }`;
  const WHITE = new Color('#ffffff'), ORANGE = new Color('#ff5b1f'), STEEL = new Color('#ccd4e6');

  const skin = (roughness = .36) => {
    const m = new MeshStandardMaterial({ color: STEEL.clone(), roughness, metalness: 1, clippingPlanes, clipShadows: true, side: FrontSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, shared);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vWY;varying vec3 vOb;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvWY=(modelMatrix*vec4(transformed,1.)).y;vOb=transformed;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWY;varying vec3 vOb;uniform float uFlat,uLayers;' + BACKDROP)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nvec3 bq=vec3(vOb.x*1.3,vOb.y*46.,vOb.z*46.);vec3 bi=floor(bq),bf=fract(bq);float ba=fract(sin(dot(bi,vec3(12.9,78.2,37.7)))*43758.5),bb=fract(sin(dot(bi+vec3(1.,0.,0.),vec3(12.9,78.2,37.7)))*43758.5);vec3 fn=normalize(cross(dFdx(vOb),dFdy(vOb)));float fine=1.-smoothstep(.35,1.4,max(fwidth(bq.y)*(1.-abs(fn.y)),fwidth(bq.z)*(1.-abs(fn.z))));roughnessFactor+=(mix(ba,bb,bf.x)-.5)*.11*fine*(1.-smoothstep(.3,.8,abs(fn.x)));')
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\nfloat l=smoothstep(.25,.5,abs(fract(vWY*15.+.5)-.5));gl_FragColor.rgb*=1.-l*.2*uLayers;gl_FragColor.rgb=mix(gl_FragColor.rgb,backdrop(),uFlat);');
    };
    return m;
  };
  const inside = new MeshBasicMaterial({ color: ORANGE, toneMapped: false, side: BackSide, clippingPlanes, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -4 });
  const line = new LineBasicMaterial({ color: WHITE, transparent: true, opacity: 0, toneMapped: false, clippingPlanes });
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
  // Sharp shapes give the sketch lines; bevelled shapes are the visible metal.
  const wire = (geo, group, seam) => group.add(new LineSegments(edges(geo, seam), line));
  // Extruded lids face straight along the extrusion: x for the block and pins, y for the plate.
  const isLid = n => Math.max(Math.abs(n.x), Math.abs(n.y)) > .9999 * n.length();
  // Smooth the bevels but keep every large face truly flat, so reflections stay clean.
  const polish = geo => {
    const g = toCreasedNormals(geo, .62), P = g.attributes.position, N = g.attributes.normal, lid = geo.groups[0]?.count ?? 0;
    const a = new Vector3(), b = new Vector3(), c = new Vector3();
    for (let i = 0; i < P.count; i += 3) {
      a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1).sub(a); c.fromBufferAttribute(P, i + 2).sub(a); b.cross(c);
      if (i < lid && b.length() > 1e-9 && isLid(b) || b.length() > .24) { b.normalize(); for (let k = 0; k < 3; k++) N.setXYZ(i + k, b.x, b.y, b.z); }
    }
    return g;
  };
  const body = (geo, group, mat) => {
    const g = polish(geo), m = new Mesh(g, mat), cap = new Mesh(g, inside);
    m.castShadow = m.receiveShadow = true;
    caps.push(cap); group.add(m, cap);
  };
  const B = .045;
  const bevel = depth => ({ depth: depth - 2 * B, bevelEnabled: true, bevelSize: B, bevelThickness: B, bevelOffset: -B, bevelSegments: 3, curveSegments: 40 });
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
  const slab = (shape, y0, y1) => new ExtrudeGeometry(shape, bevel(y1 - y0)).rotateX(-Math.PI / 2).translate(0, y0 + B, 0);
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
  const plateMat = skin(.38), blockMat = skin(.34), pinMat = skin(.13);
  const bore = m => Math.abs(m[2] - HZ) < .55 && Math.abs(m[0]) < 2.6;
  wire(flat(plan(0), 0, MID), plate, (a, b, m) => near(a[1], MID) && near(b[1], MID) && !bore(m));
  wire(flat(plan(.14), MID, TOP), plate, (a, b, m) =>
    (near(a[1], MID) && near(b[1], MID) && !bore(m)) || (near(a[1], TOP) && near(b[1], TOP) && m[2] < FACE - .01) ||
    (near(a[0], b[0]) && near(Math.abs(m[0]), W) && near(m[2], FACE)));

  body(slab(plan(.14), 0, TOP), plate, plateMat);
  [[-2.05], [2.05]].forEach(([x]) => { const s = circle(Shape, x, .52); s.holes.push(circle(Path, x, .3)); body(slab(s, .003, MID), plate, plateMat); });
  const lip = slotPath(Shape, .72, .42); lip.holes.push(slotPath(Path, .72, .2)); body(slab(lip, .003, MID), plate, plateMat);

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
  const soft = (pts, x0, x1, rad = .07) => {
    const s = new Shape(), p = pts.map(([z, y]) => [-z, y]), n = p.length;
    p.forEach((c, i) => {
      const a = p[(i + n - 1) % n], b = p[(i + 1) % n];
      const cutTo = q => { const l = Math.hypot(q[0] - c[0], q[1] - c[1]), k = Math.min(rad, l * .4) / l; return [c[0] + (q[0] - c[0]) * k, c[1] + (q[1] - c[1]) * k]; };
      const u = cutTo(a), v = cutTo(b);
      if (i) s.lineTo(...u); else s.moveTo(...u);
      s.quadraticCurveTo(c[0], c[1], ...v);
    });
    s.closePath();
    return new ExtrudeGeometry(s, { ...bevel(x1 - x0), curveSegments: 6 }).rotateY(Math.PI / 2).translate(x0 + B, 0, 0);
  };
  const seamX = x => (a, b, m) => near(a[0], x) && near(b[0], x) && m[2] < WALL - .01;
  const foot = (a, b, m) => near(a[1], 0) && near(b[1], 0) && (near(m[2], BACK) || near(Math.abs(m[0]), W));
  const any = (...f) => (...p) => f.some(g => g(...p));
  wire(prism(full, -W, P0), block, any(seamX(P0), foot));
  wire(prism(wall, P0, P1), block, any(seamX(P0), seamX(P1), foot));
  wire(prism(full, P1, W), block, any(seamX(P1), foot));
  body(soft(full, -W, P0), block, blockMat); body(soft(wall, P0 - .5, P1 + .3), block, blockMat); body(soft(full, P1, W), block, blockMat);
  block.position.y = TOP;

  const pin = (x0, x1, g) => {
    wire(new CylinderGeometry(.27, .27, x1 - x0, 40).rotateZ(Math.PI / 2).translate((x0 + x1) / 2, 0, 0), g);
    body(new ExtrudeGeometry(new Shape().absarc(0, 0, .27, 0, Math.PI * 2, false), bevel(x1 - x0)).rotateY(Math.PI / 2).translate(x0 + B, 0, 0), g, pinMat);
  };
  pin(-W - .25, P0 + .1, pinA);
  pin(P1 - .05, W + .45, pinB);

  // Previous revision outline, used in the last step.
  const ghostMat = new LineBasicMaterial({ color: ORANGE, transparent: true, opacity: 0, toneMapped: false });
  const ghost = new Group();
  block.children.filter(c => c.isLineSegments).forEach(c => ghost.add(new LineSegments(c.geometry, ghostMat)));
  ghost.position.y = TOP;
  part.add(ghost);

  // Orange liners that light up when a feature is picked.
  const hot = new MeshBasicMaterial({ color: ORANGE, toneMapped: false });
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
  const floor = new Mesh(new PlaneGeometry(16, 16).rotateX(-Math.PI / 2), new ShadowMaterial({ opacity: .34, color: 0x02051c }));
  floor.position.y = -.035; floor.receiveShadow = true; scene.add(floor);
  const bed = new GridHelper(9, 18, 0x8f9cf0, 0x5561b8);
  bed.material.transparent = true; bed.position.y = -.02; part.add(bed);
  const nozzle = new Group();
  const tip = new Mesh(new ConeGeometry(.26, .5, 28).rotateX(Math.PI).translate(0, .25, 0), new MeshStandardMaterial({ color: '#e8a24a', roughness: .22, metalness: 1 }));
  const barrel = new Mesh(new CylinderGeometry(.34, .34, .75, 28).translate(0, .87, 0), new MeshStandardMaterial({ color: '#e9ecf7', roughness: .5 }));
  nozzle.add(tip, barrel); part.add(nozzle);

  /* ---------- reactive sheet ---------- */
  // A mesh surface under the part, coloured like a stress plot. The pointer presses into it; clicks send ripples.
  const sheet = new Mesh(new PlaneGeometry(64, 64, 120, 120).rotateX(-Math.PI / 2), new ShaderMaterial({
    uniforms: {
      uT: { value: 0 }, uP: { value: new Vector2(40, 40) }, uPress: { value: 0 }, uShow: { value: 1 }, uBg: shared.uBg, uCore: shared.uCore, uRes: shared.uRes, uC: shared.uC,
      uRip: { value: [0, 1, 2].map(() => new Vector3(0, 0, -99)) }, uWide: { value: 1 }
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
      uniform float uShow, uWide; varying vec2 vG; varying float vH, vHot;
      ${BACKDROP}
      float grid(vec2 p, float w) { vec2 f = fwidth(p), g = abs(fract(p - .5) - .5) / f; return 1. - min(min(g.x, g.y) / w, 1.); }
      void main() {
        vec2 s = gl_FragCoord.xy / uRes;
        float text = uWide > .5 ? (1. - smoothstep(.3, .52, s.x)) * (1. - smoothstep(.5, .7, s.y)) : 1. - smoothstep(.36, .5, s.y);
        float far = 1. - smoothstep(9., 25., length(vG));
        float hot = clamp(vHot, 0., 1.) * mix(1., .4, text);
        vec3 base = backdrop(), c = base;
        c *= 1. - smoothstep(0., -1., vH) * .5 * far;
        c += vec3(.05, .16, .36) * smoothstep(0., 1.1, vH) * far * mix(1., .4, text);
        c = mix(c, vec3(.30, .16, .72), smoothstep(.08, .45, hot) * .8);
        c = mix(c, vec3(1., .357, .122), smoothstep(.4, .95, hot));
        c += vec3(.62, .76, 1.) * (grid(vG, 1.) * .15 + grid(vG / 4., 1.1) * .12) * far * mix(1., .4, text) * (1. + hot * 2.);
        gl_FragColor = vec4(mix(base, c, uShow), 1.);
      }`
  }));
  sheet.material.depthWrite = false;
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
  if (!still.matches) addEventListener('pointermove', e => { if (e.pointerType === 'mouse') look.set(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1); }, { passive: true });
  const ripple = (x, z) => { su.uRip.value[slot++ % 3].set(x, z, clock); };
  if (!still.matches) {
    stage.addEventListener('pointermove', e => { if (find(e)) { if (press < .02) su.uP.value.set(hit.x, hit.z); goal.set(hit.x, hit.z); press = 1; } }, { passive: true });
    stage.addEventListener('pointerleave', () => { press = 0; });
    stage.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') press = 0; });
    stage.addEventListener('pointercancel', () => { press = 0; });
    stage.addEventListener('pointerdown', e => { if (!e.target.closest('a, button') && find(e)) ripple(hit.x, hit.z); });
  }

  // Fills the frame beyond the mesh so its far edge never shows.
  const sky = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    depthWrite: false, uniforms: shared, vertexShader: 'void main(){gl_Position=vec4(position.xy,.9999,1.);}',
    fragmentShader: BACKDROP + 'void main(){gl_FragColor=vec4(backdrop(),1.);}'
  }));
  sky.frustumCulled = false; sky.renderOrder = .5; scene.add(sky);

  /* ---------- name behind the part ---------- */
  // The real h1 stays in the page for search and screen readers; this paints the same letters behind the metal.
  const h1 = document.querySelector('h1'), ink = document.createElement('canvas'), pen = ink.getContext('2d');
  const inkMap = new CanvasTexture(ink); inkMap.minFilter = LinearFilter; inkMap.generateMipmaps = false; inkMap.colorSpace = SRGBColorSpace;
  const nameplate = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { map: { value: inkMap }, box: { value: [0, 0, 1, 1] }, show: { value: 0 } },
    vertexShader: 'uniform float box[4];varying vec2 u;void main(){u=uv;gl_Position=vec4(mix(box[0],box[2],uv.x),mix(box[1],box[3],uv.y),.9999,1.);}',
    fragmentShader: 'uniform sampler2D map;uniform float show;varying vec2 u;void main(){float a=texture2D(map,u).a;float k=clamp(show*1.6-u.x*.6,0.,1.);gl_FragColor=vec4(1.,1.,1.,a*k*k*(3.-2.*k));}'
  }));
  nameplate.frustumCulled = false; nameplate.renderOrder = 9; scene.add(nameplate);
  const PAD = .12; // room for descenders and overshoot, as a share of the box
  const letter = () => {
    const b = h1.getBoundingClientRect(), k = renderer.getPixelRatio(), css = getComputedStyle(h1), px = parseFloat(css.fontSize);
    if (!b.width) return;
    ink.width = Math.ceil(b.width * (1 + 2 * PAD) * k); ink.height = Math.ceil(b.height * (1 + 2 * PAD) * k);
    pen.setTransform(k, 0, 0, k, b.width * PAD * k, b.height * PAD * k);
    pen.font = `${css.fontWeight} ${px}px ${css.fontFamily}`; pen.letterSpacing = css.letterSpacing; pen.fillStyle = '#fff';
    h1.querySelectorAll('span').forEach(s => {
      const r = s.getBoundingClientRect(), m = pen.measureText(s.textContent), rise = m.fontBoundingBoxAscent, drop = m.fontBoundingBoxDescent;
      pen.fillText(s.textContent, r.left - b.left, r.top - b.top + (r.height - rise - drop) / 2 + rise);
    });
    inkMap.dispose(); inkMap.needsUpdate = true;
  };
  document.fonts?.ready.then(() => { letter(); document.documentElement.classList.add('name-gl'); });

  /* ---------- size ---------- */
  let vw = 0, vh = 0, quality = 1, slow = 0, seen = 0, reach = 20;
  const size = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || (w === vw && h === vh)) return;
    vw = w; vh = h;
    renderer.setPixelRatio(Math.max(.8, Math.min(devicePixelRatio, 1.75) * quality));
    renderer.setSize(w, h, false);
    renderer.getDrawingBufferSize(shared.uRes.value); su.uWide.value = wide.matches ? 1 : 0;
    camera.aspect = w / h;
    reach = wide.matches ? Math.max(20, 32 / camera.aspect) : Math.max(33, 17.6 / camera.aspect);
    letter();
  };

  /* ---------- scroll state ---------- */
  // One camera shot per step: direction, distance, then picture offset (right, down) on wide and tall screens.
  const shots = [
    { d: [-.62, .5, .74], k: .94, w: [.14, .09], t: [0, -.005], tk: 1.05 },
    { d: [-.52, .86, .66], k: 1, w: [.225, .01], t: [0, -.2] },
    { d: [-.98, .44, .52], k: .9, w: [.215, .02], t: [0, -.2] },
    { d: [-.44, .4, .9], k: 1, w: [.225, .02], t: [0, -.18] },
    { d: [-.72, .56, .66], k: .96, w: [.225, .02], t: [0, -.2] }
  ];
  const shot = (i, f) => {
    const a = shots[i], b = shots[Math.min(4, i + 1)], o = wide.matches ? 'w' : 't', mix = k => lerp(a[k][0], b[k][0], f);
    camera.position.set(mix('d'), lerp(a.d[1], b.d[1], f), lerp(a.d[2], b.d[2], f)).normalize().multiplyScalar(reach * lerp(wide.matches ? a.k : a.tk ?? a.k, wide.matches ? b.k : b.tk ?? b.k, f));
    camera.lookAt(0, .75, 0);
    const x = lerp(a[o][0], b[o][0], f), y = lerp(a[o][1], b[o][1], f);
    camera.setViewOffset(vw, vh, -vw * x, -vh * y, vw, vh);
    shared.uC.value.set(.5 + x, .5 - y);
  };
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
  const cores = ['#1b5df0', '#1f63f5', '#1747b8', '#2c2f7d', '#1b5df0'].map(c => new Color().setStyle(c, 'srgb-linear'));
  const bgs = ['#060b26', '#071033', '#050a22', '#07071b', '#060b26'].map(c => new Color().setStyle(c, 'srgb-linear'));

  let spin = 0, vel = 0, drag = null, picked = null, pos = 0, q = steps.map(() => 0), intro = still.matches ? 1 : 0, first = 0;
  const bg = new Color(), tint = new Color();
  const out = t => 1 - (1 - t) ** 3;
  const glance = new Vector2(), look = new Vector2(), live = { plate: 0, block: 0, pins: 0 };

  const draw = now => {
    const model = at(pos, 1), fit = at(pos, 2), print = at(pos, 3), revise = at(pos, 4), hero = at(pos, 0);
    const i = Math.min(3, Math.floor(pos)), f = smoothstep(pos - i, .3, .7);
    bg.lerpColors(bgs[i], bgs[i + 1], f);
    stage.style.backgroundColor = `rgb(${[bg.r, bg.g, bg.b].map(v => Math.round(v * 255)).join()})`;
    shared.uBg.value.copy(bg); shared.uCore.value.lerpColors(cores[i], cores[i + 1], f);
    shot(i, smoothstep(pos - i, .12, .88));
    // Reflections drift with the pointer and the scroll, as if you were moving around the part.
    scene.environmentRotation.y = glance.x * .5 + pos * .5 + (1 - out(Math.min(1, intro * 1.1))) * 2.2;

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
    line.opacity = smoothstep(flatness, .05, .6);

    // Fit step finishes with a section cut; print step grows in layers.
    const section = fit * smoothstep(q[2], .55, .95);
    const top = 3.1, height = lerp(top, .06 + q[3] * (top - .1), smoothstep(print, .2, .8));
    cutY.constant = print > .01 ? height : 99;
    const cx = lerp(-3.6, -2.05, section);
    part.rotation.y = lerp(0, .32, revise) + (hero + model * .4) * (spin + glance.x * .07) - .12 * print - section * .2;
    part.updateMatrixWorld();
    cutX.normal.set(1, 0, 0); cutX.constant = section > .01 ? -cx : 99;
    cutX.applyMatrix4(part.matrixWorld);
    const cut = section > .01 || print > .01;
    caps.forEach(m => { m.visible = cut; });
    shared.uLayers.value = print;

    // The sheet is lively in the hero, quieter behind the steps, and gone on the print bed.
    su.uShow.value = Math.max(hero, (1 - print) * .42) * a; sheet.visible = su.uShow.value > .01; su.uT.value = clock;
    bed.material.opacity = print * .8; bed.visible = print > .01;
    floor.material.opacity = .34 * a * (1 - flatness); shade.uniforms.k.value = a * (1 - print) * (1 - flatness * .8); shadow.visible = print < .99;
    nozzle.visible = print > .3 && q[3] < .995;
    nozzle.position.set(Math.sin(now * .0031) * 2.5, height + .02, .1 + Math.sin(now * .0047) * 1.9);

    // Picked feature.
    const paint = (m, key) => { live[key] += ((picked === key) - live[key]) * .16; m.color.lerpColors(STEEL, tint.copy(ORANGE), live[key]); };
    paint(plateMat, 'plate'); paint(blockMat, 'block'); paint(pinMat, 'pins');
    marks.slot.forEach(m => { m.visible = picked === 'slot'; }); marks.holes.forEach(m => { m.visible = picked === 'holes'; });
    const n = h1.getBoundingClientRect(), v = canvas.getBoundingClientRect(), px = n.width * PAD, py2 = n.height * PAD;
    nameplate.visible = n.bottom + py2 > v.top;
    nameplate.material.uniforms.show.value = out(clamp(intro / .6, 0, 1));
    nameplate.material.uniforms.box.value = [(n.left - px - v.left) / vw * 2 - 1, 1 - (n.bottom + py2 - v.top) / vh * 2, (n.right + px - v.left) / vw * 2 - 1, 1 - (n.top - py2 - v.top) / vh * 2];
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
      first ||= now; intro = Math.min(1, (now - first) / 2200);
      clock += dt / 1000; glance.lerp(look, 1 - Math.exp(-dt / 260));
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
