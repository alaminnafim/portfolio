{
  const $ = s => document.querySelector(s);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Navigation: clear over the 3D stage, solid after it, and it marks the current section.
  const bar = $('.bar'), stage = $('.stage');
  const links = [...document.querySelectorAll('.bar nav a')];
  const targets = links.map(a => $(a.getAttribute('href')));
  const rail = $('.rail'), rails = [...rail.querySelectorAll('a')], steps = rails.map(a => $(a.getAttribute('href')));
  let queued = false;
  const onScroll = () => {
    queued = false;
    bar.classList.toggle('solid', stage.getBoundingClientRect().bottom < 64);
    let now = -1;
    targets.forEach((t, i) => { if (t.getBoundingClientRect().top < innerHeight * .4) now = i; });
    // Process navigator: fills as each step passes.
    const vh = innerHeight; let live = -1;
    steps.forEach((s, i) => {
      const b = s.getBoundingClientRect(), k = Math.min(1, Math.max(0, (vh * .5 - b.top) / b.height));
      rails[i].style.setProperty('--k', k); if (k > 0 && k < 1) live = i;
    });
    rail.classList.toggle('on', steps[0].getBoundingClientRect().top < vh * .5 && stage.getBoundingClientRect().bottom > vh * .9);
    rails.forEach((a, i) => i === live ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current'));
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
  const HOT = [255, 104, 38], MID = [122, 70, 190], COLD = [24, 92, 240], LANES = 8;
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
    const n = Math.round(Math.min(70, w / 14));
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
    // Fine streaks with fading tails that follow a gentle wave down each channel.
    const tail = 14 + speed * 34;
    g.lineWidth = 1.4;
    for (const p of dots) {
      const dir = p.lane % 2 ? -1 : 1, x = p.x * (w + 160) - 80, y0 = (p.lane + p.y) * lh, n = tail * p.v;
      const y = q => y0 + Math.sin(q * .012 + p.lane) * lh * .07;
      g.strokeStyle = `rgba(255,255,255,${.25 + p.v * .4})`;
      g.beginPath(); g.moveTo(x - dir * n, y(x - dir * n)); g.lineTo(x - dir * n / 2, y(x - dir * n / 2)); g.lineTo(x, y(x)); g.stroke();
    }
    g.fillStyle = '#060b26';
    for (let i = 0; i <= LANES; i++) g.fillRect(0, i * lh - 2, w, 4);
    g.fillStyle = '#fff';
    g.font = '600 15px "Red Hat Text", Arial, sans-serif'; g.textBaseline = 'middle';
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

  // Drowsiness demo: hold the eye shut for 1.2 seconds and it raises the alert.
  const eye = $('#eye'), gaze = $('#gaze'), doze = $('#doze'), eyeOut = $('#eye-out');
  const shapes = [$('#lid-shape'), $('#lid-line')];
  let shut = 0, held = false, since = 0, lidRaf = 0;
  const lids = t => {
    lidRaf = 0;
    shut += ((held ? 1 : 0) - shut) * (calm ? 1 : .22);
    const up = -20 + 128 * shut, down = 200 - 92 * shut;
    shapes.forEach(p => p.setAttribute('d', `M20 90Q160 ${up} 300 90Q160 ${down} 20 90Z`));
    if (held) {
      const s = (t - since) / 1000, alert = s > 1.2;
      eye.classList.toggle('alert', alert);
      const say = alert ? 'Alert: eyes closed too long' : 'Eyes closed';
      if (eyeOut.textContent !== say) eyeOut.textContent = say;
    }
    if (held || shut > .004) lidRaf = requestAnimationFrame(lids);
  };
  const hold = on => {
    if (held === on) return;
    held = on; since = performance.now();
    if (!on) { eye.classList.remove('alert'); eyeOut.textContent = 'Awake'; }
    if (!lidRaf) lidRaf = requestAnimationFrame(lids);
  };
  doze.addEventListener('pointerdown', e => { doze.setPointerCapture(e.pointerId); hold(true); });
  ['pointerup', 'pointercancel', 'lostpointercapture', 'blur'].forEach(n => doze.addEventListener(n, () => hold(false)));
  doze.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); hold(true); } });
  doze.addEventListener('keyup', () => hold(false));
  doze.addEventListener('contextmenu', e => e.preventDefault());
  if (!calm) eye.addEventListener('pointermove', e => {
    const b = gaze.ownerSVGElement.getBoundingClientRect();
    const x = Math.max(-1, Math.min(1, (e.clientX - b.left) / b.width * 2 - 1)), y = Math.max(-1, Math.min(1, (e.clientY - b.top) / b.height * 2 - 1));
    gaze.style.transform = `translate(${x * 52}px, ${y * 16}px)`;
  });

  // Record search demo
  const people = [['1001', 'Ayesha Rahman'], ['1002', 'Imran Hossain'], ['1003', 'Nusrat Jahan'], ['1004', 'Tanvir Ahmed'], ['1005', 'Farhana Akter'], ['1006', 'Rafiul Islam']];
  const find = $('#find'), rows = $('#rows');
  const list = () => {
    const q = find.value.trim().toLowerCase(), hit = people.filter(p => p.join(' ').toLowerCase().includes(q));
    rows.replaceChildren(...(hit.length ? hit.slice(0, 4) : [['', 'No matching record']]).map(p => {
      const li = document.createElement('li'), id = document.createElement('span'), name = document.createElement('b');
      id.textContent = p[0]; name.textContent = p[1]; li.append(name, id); return li;
    }));
    $('#rows-out').textContent = q ? `${hit.length} found` : '';
  };
  find.addEventListener('input', list); list();
}
