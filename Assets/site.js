{
  const $ = s => document.querySelector(s);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Navigation: clear over the 3D stage, solid after it, and it marks the current section.
  const bar = $('.bar'), stage = $('.stage');
  const links = [...document.querySelectorAll('.bar nav a')];
  const targets = links.map(a => $(a.getAttribute('href')));
  let queued = false;
  const onScroll = () => {
    queued = false;
    bar.classList.toggle('solid', stage.getBoundingClientRect().bottom < 64);
    let now = -1;
    targets.forEach((t, i) => { if (t.getBoundingClientRect().top < innerHeight * .4) now = i; });
    links.forEach((a, i) => i === now ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
  };
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(onScroll); } }, { passive: true });
  addEventListener('resize', onScroll);
  onScroll();

  // Copy email
  const copy = $('#copy');
  copy.addEventListener('click', async () => {
    let done = true;
    try { await navigator.clipboard.writeText('nafim.mech@gmail.com'); } catch { done = false; }
    copy.textContent = done ? 'Email copied' : 'Press Ctrl+C to copy';
    if (!done) getSelection().selectAllChildren($('.mail a'));
    $('#said').textContent = copy.textContent;
    setTimeout(() => { copy.textContent = 'Copy email'; }, 2200);
  });

  // Heat exchanger: balanced counterflow, effectiveness = NTU / (1 + NTU).
  const cv = $('#flow'), g = cv.getContext('2d'), rate = $('#rate'), out = $('#flow-out');
  const HOT = [255, 91, 31], MID = [214, 160, 200], COLD = [64, 132, 255], LANES = 6;
  let w = 0, h = 0, eff = .7, speed = 1, dots = [], on = false, raf = 0, last = 0;
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const heat = t => { const c = t > .5 ? mix(MID, HOT, (t - .5) * 2) : mix(COLD, MID, t * 2); return `rgb(${c})`; };
  const temp = (hot, x) => hot ? 1 - eff * x : eff * (1 - x);
  const setRate = () => {
    speed = .25 + rate.value / 100 * 1.75;
    const ntu = 1.6 / speed; eff = ntu / (1 + ntu);
    out.textContent = `${Math.round(eff * 100)}% of the possible heat transferred`;
    if (!raf) paint();
  };
  const fit = () => {
    const d = Math.min(devicePixelRatio, 2);
    w = cv.clientWidth; h = cv.clientHeight; cv.width = w * d; cv.height = h * d; g.setTransform(d, 0, 0, d, 0, 0);
    const n = Math.round(Math.min(58, w / 15));
    dots = Array.from({ length: LANES * n }, (_, i) => ({ lane: i % LANES, x: Math.random(), y: .14 + Math.random() * .72, v: .75 + Math.random() * .5, l: 14 + Math.random() * 30 }));
    if (!raf) paint();
  };
  const paint = () => {
    const lh = h / LANES;
    for (let i = 0; i < LANES; i++) {
      const hot = i % 2 === 0, gr = g.createLinearGradient(0, 0, w, 0);
      for (let k = 0; k <= 6; k++) gr.addColorStop(k / 6, heat(temp(hot, k / 6)));
      g.fillStyle = gr; g.fillRect(0, i * lh, w, lh);
    }
    g.lineCap = 'round'; g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.62)'; g.beginPath();
    for (const p of dots) { const y = (p.lane + p.y) * lh, x = p.x * (w + 80) - 40; g.moveTo(x, y); g.lineTo(x + p.l * (.5 + speed * .5), y); }
    g.stroke();
    g.fillStyle = '#15143a';
    for (let i = 0; i <= LANES; i++) g.fillRect(0, i * lh - 4, w, 8);
    g.font = '700 16px Archivo, Arial, sans-serif'; g.textBaseline = 'middle';
    const pad = Math.max(20, w * .05);
    g.textAlign = 'left'; g.fillText('Hot in', pad, lh * .5); g.fillText('Cold out', pad, lh * 1.5);
    g.textAlign = 'right'; g.fillText('Hot out', w - pad, lh * .5); g.fillText('Cold in', w - pad, lh * 1.5);
  };
  const run = t => {
    raf = 0; if (!on) return;
    const dt = Math.min(50, t - last || 16); last = t;
    for (const p of dots) { p.x += (p.lane % 2 ? -1 : 1) * p.v * speed * dt * .00011; if (p.x > 1) p.x -= 1; if (p.x < 0) p.x += 1; }
    paint(); raf = requestAnimationFrame(run);
  };
  rate.addEventListener('input', setRate);
  setRate();
  const sized = new ResizeObserver(fit); sized.observe(cv);
  if (!calm) { const seen = new IntersectionObserver(e => { on = e[e.length - 1].isIntersecting; if (on && !raf) { last = 0; raf = requestAnimationFrame(run); } }); seen.observe(cv); }
  document.fonts?.ready.then(() => { if (!raf) paint(); });
}
