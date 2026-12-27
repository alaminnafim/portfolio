{
  const $ = s => document.querySelector(s);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Navigation: clear over the 3D stage, solid after it, and it marks the current section.
  const bar = $('.bar'), hero = $('.hero');
  const links = [...document.querySelectorAll('.bar nav a')];
  const targets = links.map(a => $(a.getAttribute('href')));
  let queued = false;
  const onScroll = () => {
    queued = false;
    bar.classList.toggle('solid', hero.getBoundingClientRect().bottom < 64);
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
  const HOT = [255, 104, 38], MID = [150, 92, 78], COLD = [44, 112, 148], LANES = 8;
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
    g.fillStyle = '#110f0e';
    for (let i = 0; i <= LANES; i++) g.fillRect(0, i * lh - 2, w, 4);
    g.fillStyle = '#fff';
    g.font = '600 15px "Host Grotesk", Arial, sans-serif'; g.textBaseline = 'middle';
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

  // Drowsiness demo: an alertness signal runs like a monitor. Hold the button, it sinks, and the alarm trips below the line.
  const drowsy = $('#drowsy'), doze = $('#doze'), say = $('#drowsy-out'), tr = $('#trace'), c = tr.getContext('2d');
  const N = 220, LIMIT = .38, sig = Array.from({ length: N }, (_, i) => .8 + Math.sin(i * .31) * .03);
  let held = false, level = .8, alarm = false, live = false, tRaf = 0, tLast = 0, acc = 0, step = 0;
  const plot = () => {
    const d = Math.min(devicePixelRatio, 2), W = tr.clientWidth, H = tr.clientHeight;
    if (tr.width !== Math.round(W * d) || tr.height !== Math.round(H * d)) { tr.width = Math.round(W * d); tr.height = Math.round(H * d); }
    c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, W, H);
    const y = v => H - 8 - v * (H - 16), ink = alarm ? '#1a0f0a' : '#ff5b1f', faint = alarm ? 'rgba(26,15,10,.5)' : 'rgba(241,238,232,.4)';
    c.strokeStyle = faint; c.lineWidth = 1; c.setLineDash([4, 6]); c.beginPath(); c.moveTo(0, y(LIMIT)); c.lineTo(W, y(LIMIT)); c.stroke(); c.setLineDash([]);
    c.fillStyle = alarm ? '#1a0f0a' : '#b3aca0'; c.font = '14px "Host Grotesk", Arial, sans-serif'; c.fillText('Alarm level', 0, y(LIMIT) + 19);
    const x = i => i / (N - 1) * (W - 8);
    c.beginPath(); sig.forEach((v, i) => i ? c.lineTo(x(i), y(v)) : c.moveTo(0, y(v)));
    c.strokeStyle = ink; c.lineWidth = 2.5; c.lineJoin = 'round'; c.stroke();
    c.lineTo(x(N - 1), H); c.lineTo(0, H); c.closePath();
    const f = c.createLinearGradient(0, 0, 0, H); f.addColorStop(0, alarm ? 'rgba(26,15,10,.28)' : 'rgba(255,91,31,.3)'); f.addColorStop(1, 'rgba(255,91,31,0)'); c.fillStyle = f; c.fill();
    c.beginPath(); c.arc(x(N - 1), y(sig[N - 1]), 5, 0, 7); c.fillStyle = ink; c.fill();
  };
  const beat = t => {
    tRaf = 0; if (!live && !held && level > .79) return;
    acc += Math.min(60, t - tLast || 16); tLast = t;
    while (acc > 22) {
      acc -= 22; step++;
      level += ((held ? .12 : .8) - level) * (held ? .022 : .06);
      const blink = step % 96 < 5 && level > .6 ? -.22 : 0;
      sig.push(Math.max(.03, level + blink + Math.sin(step * .31) * .02 + (Math.random() - .5) * .03)); sig.shift();
    }
    const now = level < LIMIT;
    if (now !== alarm) { alarm = now; drowsy.classList.toggle('alert', alarm); }
    const text = alarm ? 'Alarm: wake up' : held ? 'Getting drowsy' : 'Driver alert';
    if (say.textContent !== text) say.textContent = text;
    plot(); tRaf = requestAnimationFrame(beat);
  };
  const go = () => { if (!tRaf) { tLast = 0; tRaf = requestAnimationFrame(beat); } };
  const hold = on => { if (held !== on) { held = on; go(); } };
  doze.addEventListener('pointerdown', e => { doze.setPointerCapture(e.pointerId); hold(true); });
  ['pointerup', 'pointercancel', 'lostpointercapture', 'blur'].forEach(n => doze.addEventListener(n, () => hold(false)));
  doze.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); hold(true); } });
  doze.addEventListener('keyup', () => hold(false));
  doze.addEventListener('contextmenu', e => e.preventDefault());
  new ResizeObserver(plot).observe(tr);
  if (!calm) new IntersectionObserver(e => { live = e[e.length - 1].isIntersecting; if (live) go(); }).observe(tr);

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
