// About portrait: the real photo, graded like a low-key studio shot. A light passes over it and shows it as machined line engraving.
{
  const box = document.querySelector('.portrait'), img = box.querySelector('img'), cv = box.querySelector('canvas');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FRAG = `precision highp float;
  uniform sampler2D uImg; uniform vec2 uRes, uLook, uPt; uniform float uT, uSweep, uHover, uPx, uIn;
  float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  vec4 photo(vec2 q) { return q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1. ? vec4(0.) : texture2D(uImg, q); }
  void main() {
    vec2 p = gl_FragCoord.xy, s = p / uRes; s.y = 1. - s.y;
    // Fit the photo to the bottom of the panel; the head never leaves the frame.
    float h = min(uRes.y * .93, uRes.x * 1.4), w = h * .8;
    vec2 q = vec2((p.x - uRes.x * .5) / w + .5, 1. - p.y / h) + uLook * vec2(.008, .005);
    vec4 c = photo(q); float a = c.a;
    float l = a > .01 ? dot(c.rgb / a, vec3(.3, .59, .11)) : 0.;
    // Shoulders fall into shadow instead of being cut off.
    float side = smoothstep(.0, .24, q.x) * smoothstep(1., .76, q.x), low = 1. - smoothstep(.74, 1., q.y) * .72;
    float fall = mix(side, 1., 1. - smoothstep(.5, .72, q.y)) * low;

    // Backdrop: one soft studio light behind the head, drifting slowly.
    vec2 g = (q - vec2(.53 + sin(uT * .22) * .035, .36)) * vec2(.95, 1.);
    vec3 bg = mix(vec3(.30, .225, .175), vec3(.068, .061, .056), smoothstep(0., .72, length(g)));

    // Grade: warm black and white with deep shadows.
    float key = smoothstep(.02, .98, l); key = pow(key, 1.12) * mix(1.06, .74, smoothstep(.36, .74, q.x));
    vec3 tone = mix(vec3(.036, .032, .030), vec3(.98, .93, .86), key);
    tone = mix(tone, c.rgb / max(a, .01) * vec3(1., .93, .86), .16);

    // Orange rim light: strongest where the outline faces the lamp on the right.
    float open = 0.;
    for (int i = 1; i <= 10; i++) { float k = float(i) * .0062; open += (1. - photo(q + vec2(k, -k * .35)).a) * (1. - float(i) / 12.); }
    float rim = clamp(open / 6.4, 0., 1.) * smoothstep(.42, .6, q.x) * step(q.x, .97);
    tone += vec3(1., .36, .11) * pow(rim, 1.7) * (.16 + key * 1.1) * (.9 + .1 * sin(uT * .6));
    a *= mix(smoothstep(0., .2, q.x) * smoothstep(1., .8, q.x), 1., 1. - smoothstep(.45, .62, q.y));   // no hard edge where the photo ends
    vec3 col = mix(bg, mix(bg * .55, tone, fall), a);

    // Engraving: one cutter line every few pixels, wider where the photo is brighter.
    float band = exp(-pow((s.y - uSweep) * 5.2, 2.)), near_ = uHover * (1. - smoothstep(.10, .30, length((p - uPt) / uRes.y)));
    float m = clamp(max(band, near_) * 1.25, 0., 1.);
    float ink = a * fall * key, pitch = 6.5 * uPx;
    float y = (p.y + ink * pitch * 2.6 + sin(p.x / uRes.x * 7. + uT * .5) * pitch * .5 * (1. - a)) / pitch;
    float d = abs(fract(y) - .5), half_ = mix(.045, .43, pow(ink, .8)), aa = .75 / (pitch);
    float cutter = 1. - smoothstep(half_ - aa, half_ + aa, d);
    vec3 lines = mix(vec3(.055, .049, .045), mix(vec3(.42, .35, .30), vec3(1., .90, .78), ink), cutter * mix(.5, 1., a));
    lines = mix(lines, vec3(1., .357, .122), cutter * exp(-pow((s.y - uSweep) * 16., 2.)) * .85);
    col = mix(col, lines, m);

    col += (rnd(p + fract(uT) * 91.) - .5) * .028;                                   // film grain
    col *= 1. - .35 * smoothstep(.45, 1., length((s - .5) * vec2(1., .9)) * 1.25);    // vignette
    gl_FragColor = vec4(col * uIn, 1.);
  }`;
  const start = () => {
    const gl = cv.getContext('webgl', { alpha: false, antialias: false });
    if (!gl) return;
    const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); return s; };
    const pr = gl.createProgram();
    gl.attachShader(pr, make(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
    gl.attachShader(pr, make(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr); gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(pr, 'p'), 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const u = n => gl.getUniformLocation(pr, n), U = { res: u('uRes'), look: u('uLook'), pt: u('uPt'), t: u('uT'), sweep: u('uSweep'), hover: u('uHover'), px: u('uPx'), show: u('uIn') };

    let on = false, raf = 0, last = 0, t = 0, dpr = 1, hover = 0, over = 0;
    const look = [0, 0], goal = [0, 0], pt = [0, 0], to = [0, 0];
    const size = () => {
      dpr = Math.min(devicePixelRatio, 1.5);
      const w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr);
      if (w && h && (cv.width !== w || cv.height !== h)) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); }
    };
    const draw = () => {
      size();
      // The light crosses in 3.4 s, then rests. First pass starts as the portrait comes into view.
      const k = (t % 9) / 3.4;
      gl.uniform2f(U.res, cv.width, cv.height); gl.uniform2f(U.look, ...look); gl.uniform2f(U.pt, ...pt);
      gl.uniform1f(U.t, t); gl.uniform1f(U.sweep, calm || k > 1 ? 9 : -.4 + k * 1.8); gl.uniform1f(U.hover, hover);
      gl.uniform1f(U.px, dpr); gl.uniform1f(U.show, calm ? 1 : Math.min(1, .15 + t * .9));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const tick = now => {
      raf = 0; if (!on) return;
      const dt = Math.min(50, now - last || 16); last = now; t += dt / 1000;
      const e = 1 - Math.exp(-dt / 220);
      for (const i of [0, 1]) { look[i] += (goal[i] - look[i]) * e; pt[i] += (to[i] - pt[i]) * Math.min(1, e * 2.4); }
      hover += (over - hover) * e;
      draw(); raf = requestAnimationFrame(tick);
    };
    if (calm) { new ResizeObserver(draw).observe(cv); draw(); }
    else {
      new IntersectionObserver(e => { on = e[e.length - 1].isIntersecting; if (on && !raf) { last = 0; raf = requestAnimationFrame(tick); } }, { threshold: .15 }).observe(cv);
      const move = e => {
        const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
        to[0] = x * dpr; to[1] = (r.height - y) * dpr; if (hover < .03) { pt[0] = to[0]; pt[1] = to[1]; }
        goal[0] = x / r.width * 2 - 1; goal[1] = y / r.height * 2 - 1; over = 1;
      };
      box.addEventListener('pointermove', move, { passive: true }); box.addEventListener('pointerdown', move, { passive: true });
      ['pointerleave', 'pointercancel'].forEach(n => box.addEventListener(n, () => { over = 0; goal[0] = goal[1] = 0; }));
    }
    box.classList.add('live');
  };
  const go = () => { try { start(); } catch (e) { console.warn('Portrait effect unavailable, showing the photo.', e); } };
  if (img.complete && img.naturalWidth) go(); else img.addEventListener('load', go, { once: true });
}
