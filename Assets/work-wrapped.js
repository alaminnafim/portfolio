/* Editable, evidence-based data. Null means the portfolio does not verify a total. */
const wrappedData = {
  edition: { year: 2026, status: "year to date", through: "5 December 2026" },
  verified: {
    degree: { value: "3.47 / 4.00", label: "B.Sc. Mechanical Engineering · SUST", note: "Graduated 2025" },
    certification: { value: "1", label: "CSWA certification", note: "Certified SOLIDWORKS Associate · June 2026" },
    professionalMilestones: { value: "1", label: "R&D role joined", note: "Robonexus · 21 November 2026" },
    currentWorkload: { value: "3–4 / day", label: "Customized enclosures", note: "Approximate current working-day workload; not a year total" },
    engineeringProjects: { value: null, label: "Engineering projects", note: "DATA NEEDED · no verified 2026 count" },
    cadModels: { value: null, label: "CAD models and assemblies", note: "DATA NEEDED · no verified 2026 count" },
    softwareTools: { value: null, label: "Tools used during 2026", note: "DATA NEEDED · experience list is not a year-use record" },
    prototypes: { value: null, label: "Physical prototypes", note: "DATA NEEDED · no verified total" },
    experiments: { value: null, label: "Research experiments", note: "DATA NEEDED · no verified 2026 total" }
  }
};

(() => {
  const stories = [...document.querySelectorAll(".story")];
  const progress = document.getElementById("storyProgress");
  const currentLabel = document.getElementById("storyCurrent");
  const announcement = document.getElementById("storyAnnouncement");
  const previous = document.getElementById("prevStory");
  const next = document.getElementById("nextStory");
  const countdownLabel = document.getElementById("autoCountdown");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const autoplayDelay = 4000;
  let active = 0;
  let transitioning = false;
  let touchStart = null;
  let autoplayTimer = 0;
  let countdownTimer = 0;
  let autoplayDeadline = 0;

  const statCounters = [];
  wrappedData.verified && Object.values(wrappedData.verified).forEach((item) => {
    const cell = document.createElement("article");
    cell.className = "data-item";
    const value = item.value ?? "DATA NEEDED";
    cell.innerHTML = `<strong>${value}</strong><span>${item.label}</span><small>${item.note}</small>`;
    const number = cell.querySelector("strong");
    if (/^\d+$/.test(value)) { number.dataset.count = value; statCounters.push(number); }
    document.getElementById("verifiedStats").append(cell);
  });
  if (statCounters.length && !reducedMotion && "IntersectionObserver" in window) {
    const counterObserver = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const node = entry.target;
      const end = Number(node.dataset.count);
      const start = performance.now();
      function frame(now) {
        const progress = Math.min(1, (now - start) / 650);
        node.textContent = String(Math.round(end * (1 - Math.pow(1 - progress, 3))));
        if (progress < 1) requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
      counterObserver.unobserve(node);
    }), { threshold: .75 });
    statCounters.forEach((node) => counterObserver.observe(node));
  }

  stories.forEach((story, index) => {
    const segment = document.createElement("button");
    segment.type = "button";
    segment.className = "progress-segment";
    segment.setAttribute("aria-label", `Go to story ${index + 1}`);
    segment.innerHTML = "<span></span>";
    segment.addEventListener("click", () => show(index));
    progress.append(segment);
  });
  const segments = [...progress.children];

  function stopAutoplay() {
    window.clearTimeout(autoplayTimer);
    window.clearInterval(countdownTimer);
    autoplayTimer = 0;
    countdownTimer = 0;
    next.classList.remove("is-counting");
    next.style.setProperty("--auto-progress", "0%");
  }

  function scheduleAutoplay() {
    stopAutoplay();
    if (document.hidden || statsDialog.open || active >= stories.length - 1) {
      countdownLabel.textContent = active >= stories.length - 1 ? "FINAL · REPLAY WHEN READY" : "PAUSED";
      return;
    }
    autoplayDeadline = Date.now() + autoplayDelay;
    next.classList.add("is-counting");
    const updateCountdown = () => {
      const remaining = Math.max(0, autoplayDeadline - Date.now());
      countdownLabel.textContent = `AUTO · ${Math.ceil(remaining / 1000)}S`;
      next.style.setProperty("--auto-progress", `${((autoplayDelay - remaining) / autoplayDelay) * 100}%`);
    };
    updateCountdown();
    countdownTimer = window.setInterval(updateCountdown, 200);
    autoplayTimer = window.setTimeout(() => {
      stopAutoplay();
      show(active + 1);
    }, autoplayDelay);
  }

  function show(index) {
    if (transitioning) return;
    stopAutoplay();
    if (active === stories.length - 1 && index > active) index = 0;
    const target = Math.max(0, Math.min(stories.length - 1, index));
    if (target === active) return;
    const previousIndex = active;
    const direction = target > previousIndex ? 1 : -1;
    transitioning = !reducedMotion;
    if (transitioning) {
      stories[previousIndex].style.setProperty("--exit-x", `${direction * -105}%`);
      stories[previousIndex].classList.remove("is-active", "is-entering");
      stories[previousIndex].classList.add("is-exiting");
      stories[target].style.setProperty("--enter-x", `${direction * 105}%`);
      stories[target].classList.add("is-entering");
      void stories[target].offsetWidth;
      window.setTimeout(() => {
        stories[target].classList.remove("is-entering");
        stories[target].classList.add("is-active");
        scheduleAutoplay();
      }, 32);
      window.setTimeout(() => {
        stories[previousIndex].classList.remove("is-exiting");
        stories[previousIndex].style.removeProperty("--exit-x");
        stories[target].style.removeProperty("--enter-x");
        transitioning = false;
        syncControls();
      }, 720);
    } else {
      stories[previousIndex].classList.remove("is-active", "is-entering", "is-exiting");
      stories[target].classList.remove("is-entering", "is-exiting");
      stories[target].classList.add("is-active");
    }
    stories[previousIndex].setAttribute("aria-hidden", "true");
    active = target;
    stories[active].setAttribute("aria-hidden", "false");
    syncControls();
    announcement.textContent = `Story ${active + 1} of ${stories.length}`;
    if (!transitioning) scheduleAutoplay();
  }
  function syncControls() {
    currentLabel.textContent = String(active + 1).padStart(2, "0");
    segments.forEach((segment, i) => {
      segment.classList.toggle("past", i < active);
      segment.classList.toggle("current", i === active);
      segment.setAttribute("aria-current", i === active ? "step" : "false");
    });
    next.textContent = active === stories.length - 1 ? "↻" : "→";
    next.setAttribute("aria-label", active === stories.length - 1 ? "Replay story" : "Next story");
    previous.disabled = transitioning || active === 0;
    next.disabled = transitioning;
    segments.forEach((segment) => { segment.disabled = transitioning; });
  }
  function restart() { show(0); }

  previous.addEventListener("click", () => show(active - 1));
  next.addEventListener("click", () => show(active === stories.length - 1 ? 0 : active + 1));
  document.getElementById("replayStory").addEventListener("click", restart);
  const statsDialog = document.getElementById("statsDialog");
  document.getElementById("viewStats").addEventListener("click", () => { stopAutoplay(); statsDialog.showModal(); });
  document.getElementById("closeStats").addEventListener("click", () => statsDialog.close());
  statsDialog.addEventListener("close", scheduleAutoplay);
  statsDialog.addEventListener("cancel", stopAutoplay);
  document.addEventListener("visibilitychange", () => document.hidden ? stopAutoplay() : scheduleAutoplay());
  document.querySelector(".wrapped").addEventListener("pointerdown", scheduleAutoplay, { passive: true });
  document.addEventListener("keydown", (event) => {
    if (statsDialog.open || event.altKey || event.ctrlKey || event.metaKey || event.target.closest("button,a")) return;
    if (event.key === "ArrowRight" || event.key === "PageDown") { event.preventDefault(); show(active + 1); }
    if (event.key === "ArrowLeft" || event.key === "PageUp") { event.preventDefault(); show(active - 1); }
    if (event.key === "Home") show(0);
    if (event.key === "End") show(stories.length - 1);
  });
  document.querySelector(".wrapped").addEventListener("touchstart", (event) => { scheduleAutoplay(); touchStart = event.changedTouches[0].clientX; }, { passive: true });
  document.querySelector(".wrapped").addEventListener("touchend", (event) => {
    if (touchStart === null) return;
    const delta = event.changedTouches[0].clientX - touchStart;
    if (Math.abs(delta) > 55) show(active + (delta < 0 ? 1 : -1));
    touchStart = null;
  }, { passive: true });

  function makeShareImage() {
    const canvas = document.createElement("canvas");
    canvas.width = 1200; canvas.height = 1200;
    const ctx = canvas.getContext("2d");
    const gradient = ctx.createLinearGradient(0, 0, 1200, 1200);
    gradient.addColorStop(0, "#f67846"); gradient.addColorStop(.55, "#d5448d"); gradient.addColorStop(1, "#6654c9");
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, 1200, 1200);
    const glow = ctx.createRadialGradient(900, 160, 10, 900, 160, 440);
    glow.addColorStop(0, "rgba(255,209,94,.55)"); glow.addColorStop(1, "rgba(255,209,94,0)"); ctx.fillStyle = glow; ctx.fillRect(350, 0, 850, 650);
    ctx.fillStyle = "#fff"; ctx.font = "900 36px Inter, Arial"; ctx.fillText("NAFIM", 80, 100);
    ctx.textAlign = "right"; ctx.font = "800 20px Inter, Arial"; ctx.fillText("WORK WRAPPED", 1120, 82); ctx.font = "900 29px Inter, Arial"; ctx.fillText("2026", 1120, 119); ctx.textAlign = "left";
    ctx.save(); ctx.translate(825, 410); ctx.rotate(.39); ctx.transform(1, -.08, -.08, 1, 0, 0);
    ctx.lineWidth = 6; ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.fillStyle = "rgba(30,20,55,.2)"; ctx.fillRect(-205, -155, 410, 310); ctx.strokeRect(-205, -155, 410, 310);
    ctx.translate(-70, 30); ctx.rotate(-.62); ctx.strokeStyle = "#ffe0ad"; ctx.strokeRect(-180, -65, 360, 130); ctx.restore();
    ctx.fillStyle = "#fff"; ctx.font = "800 23px Inter, Arial"; ctx.fillText("ENGINEERED BY EXPERIENCE.", 82, 690);
    ctx.font = "900 65px Inter, Arial"; ctx.fillText("DESIGNED FOR", 82, 775); ctx.fillStyle = "#ffe39a"; ctx.fillText("WHAT'S NEXT.", 82, 844);
    ctx.strokeStyle = "rgba(255,255,255,.65)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(82, 900); ctx.lineTo(1118, 900); ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.font = "800 25px Inter, Arial"; ctx.fillText("AL AMIN KHAN NAFIM", 82, 956); ctx.font = "500 17px Inter, Arial"; ctx.fillText("MECHANICAL DESIGN ENGINEER", 82, 991);
    ctx.textAlign = "right"; ctx.font = "600 13px Inter, Arial"; ctx.fillText("MECHANICAL CAD · PRODUCT DEVELOPMENT", 1118, 958); ctx.fillText("DESIGN FOR MANUFACTURING", 1118, 982);
    return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  }
  const download = document.getElementById("downloadStory");
  async function downloadCard() {
    const blob = await makeShareImage();
    if (!blob) throw new Error("PNG export could not be created.");
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "nafim-work-wrapped-2026.png"; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  download.addEventListener("click", async () => { try { await downloadCard(); } catch { announcement.textContent = "PNG download failed. Please try another browser."; } });
  document.getElementById("shareStory").addEventListener("click", async () => {
    try {
      const blob = await makeShareImage();
      const file = new File([blob], "nafim-work-wrapped-2026.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: "Nafim — Work Wrapped 2026", text: "Your year. Your designs. Your engineering." });
      else if (navigator.share) await navigator.share({ title: "Nafim — Work Wrapped 2026", text: "Your year. Your designs. Your engineering.", url: location.href });
      else await downloadCard();
    } catch (error) { if (error.name !== "AbortError") { try { await downloadCard(); } catch { announcement.textContent = "Sharing and PNG download are unavailable in this browser."; } } }
  });
  syncControls();
  scheduleAutoplay();
})();
