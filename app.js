(() => {
  "use strict";

  const IMAGES = [
    "0857694f-35f5-4dca-8f07-a6437fecb600.png",
    "0b31f0d1-7f27-49b2-8823-a943d9ee6144.png",
    "36bc12d2-bd09-45d3-af1a-c1c50cce3efe.png",
    "42049a16-8053-4470-9eb9-209b80fc5895.png",
    "4ea36fb2-22ab-453e-a386-4c0a223fa8f5.png",
    "8ab10ced-1666-43c4-bf72-b6da55c98590.png",
    "8f65308e-a4f8-40a1-9bf5-db7aed44900a.png",
    "adb4960a-199a-4c0d-86c4-ac88d084448e.png",
    "b54af44a-e9c9-4231-acdf-8f848afed725 (1).png",
  ];

  const FADE_MS = 8000;
  const layerA = document.querySelector(".bg-a");
  const layerB = document.querySelector(".bg-b");
  let layers = [layerA, layerB];
  let activeIdx = 0;
  let imgIdx = 0;
  let fadeTimer = null;
  let isPlaying = true;

  function setLayerImage(layer, file) {
    layer.style.backgroundImage = `url("${encodeURI(file)}")`;
  }

  function showImage(i, instant = false) {
    imgIdx = ((i % IMAGES.length) + IMAGES.length) % IMAGES.length;
    const next = layers[(activeIdx + 1) % 2];
    const current = layers[activeIdx];
    setLayerImage(next, IMAGES[imgIdx]);

    if (instant) {
      next.style.transition = "none";
      next.classList.add("active");
      current.classList.remove("active");
      void next.offsetWidth;
      next.style.transition = "";
    } else {
      next.classList.add("active");
      current.classList.remove("active");
    }
    activeIdx = (activeIdx + 1) % 2;
  }

  function startFader() {
    stopFader();
    fadeTimer = setInterval(() => showImage(imgIdx + 1), FADE_MS);
  }
  function stopFader() {
    if (fadeTimer) clearInterval(fadeTimer);
    fadeTimer = null;
  }

  function preloadAll() {
    IMAGES.forEach((src) => {
      const img = new Image();
      img.src = encodeURI(src);
    });
  }

  // ----- countdown -----

  // Weekend defined as: Friday 18:00 (local) → Monday 00:00 (local).
  const WEEKEND_START_DAY = 5; // Friday
  const WEEKEND_START_HOUR = 18;
  const WEEKEND_END_DAY = 1; // Monday
  const WEEKEND_END_HOUR = 0;

  function nextWeekday(from, targetDay, targetHour) {
    const d = new Date(from);
    d.setSeconds(0, 0);
    const day = d.getDay();
    let delta = (targetDay - day + 7) % 7;
    if (delta === 0 && d.getHours() >= targetHour) delta = 7;
    d.setDate(d.getDate() + delta);
    d.setHours(targetHour, 0, 0, 0);
    return d;
  }

  function endOfWeekend(from) {
    // Find the next Monday 00:00 strictly after `from`.
    const d = new Date(from);
    d.setSeconds(0, 0);
    const day = d.getDay();
    // delta to next Monday — if today is Sunday (0) delta=1, if Saturday (6) delta=2, etc.
    let delta = (1 - day + 7) % 7;
    if (delta === 0) delta = 7; // never "today midnight"; always next Monday
    d.setDate(d.getDate() + delta);
    d.setHours(0, 0, 0, 0);
    return d;
  }

  function isWeekendNow(now) {
    const day = now.getDay();
    if (day === 6 || day === 0) return true; // Saturday or Sunday
    if (day === 5 && now.getHours() >= WEEKEND_START_HOUR) return true; // Friday >= 18:00
    return false;
  }

  function fmt(n, w = 2) {
    return String(Math.max(0, Math.floor(n))).padStart(w, "0");
  }

  function tick() {
    const now = new Date();
    const prompt = document.getElementById("prompt");
    const cd = document.getElementById("countdown");
    const wenow = document.getElementById("we-now");
    const inWord = document.getElementById("in-word");
    const weWord = document.getElementById("weekend-word");
    const prog = document.getElementById("weekprog");

    if (isWeekendNow(now)) {
      // Show "weekend is now" with remaining time until Monday.
      cd.hidden = true;
      inWord.hidden = true;
      wenow.hidden = false;
      prompt.textContent = "It's the weekend.";
      weWord.style.color = "var(--accent)";

      const end = endOfWeekend(now);
      const ms = end - now;
      const d = Math.floor(ms / 86400000);
      const h = Math.floor((ms % 86400000) / 3600000);
      const m = Math.floor((ms % 3600000) / 60000);
      const s = Math.floor((ms % 60000) / 1000);
      document.getElementById("we-rem").textContent =
        (d ? `${d} 天 ` : "") + `${fmt(h)}:${fmt(m)}:${fmt(s)}`;

      // Progress = fraction of weekend elapsed.
      const friday = new Date(end);
      friday.setDate(friday.getDate() - 3);
      friday.setHours(WEEKEND_START_HOUR, 0, 0, 0);
      const total = end - friday;
      const elapsed = now - friday;
      prog.value = Math.min(100, (elapsed / total) * 100);
    } else {
      cd.hidden = false;
      inWord.hidden = false;
      wenow.hidden = true;
      prompt.textContent = "距离周末还有：";
      weWord.style.color = "var(--fg)";

      const target = nextWeekday(now, WEEKEND_START_DAY, WEEKEND_START_HOUR);
      const ms = target - now;
      const d = Math.floor(ms / 86400000);
      const h = Math.floor((ms % 86400000) / 3600000);
      const m = Math.floor((ms % 3600000) / 60000);
      const s = Math.floor((ms % 60000) / 1000);
      document.getElementById("cd-days").textContent = fmt(d);
      document.getElementById("cd-hours").textContent = fmt(h);
      document.getElementById("cd-mins").textContent = fmt(m);
      document.getElementById("cd-secs").textContent = fmt(s);

      // Progress = fraction of the workweek already done.
      // Workweek = previous Monday 00:00 → Friday 18:00 (always 4 days 18 hours = 4*24+18 hours).
      const prevFriEnd = new Date(target);
      prevFriEnd.setDate(prevFriEnd.getDate() - 7);
      // prevFriEnd is target minus 7 days = previous Friday 18:00
      const prevMon = new Date(prevFriEnd);
      prevMon.setDate(prevMon.getDate() - 4);
      prevMon.setHours(0, 0, 0, 0);
      const wkStart = prevMon < now ? prevMon : (() => {
        const m0 = new Date(now);
        m0.setDate(m0.getDate() - ((m0.getDay() + 6) % 7));
        m0.setHours(0, 0, 0, 0);
        return m0;
      })();
      const total = target - wkStart;
      const elapsed = now - wkStart;
      prog.value = Math.max(0, Math.min(100, (elapsed / total) * 100));
    }
  }

  // ----- controls -----

  function bindControls() {
    document.getElementById("pauseBtn").addEventListener("click", (e) => {
      isPlaying = !isPlaying;
      e.currentTarget.textContent = isPlaying ? "⏸︎" : "▶︎";
      if (isPlaying) startFader();
      else stopFader();
    });

    document.getElementById("fsBtn").addEventListener("click", () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.();
      }
    });

    document.getElementById("prevBtn").addEventListener("click", () => {
      showImage(imgIdx - 1);
      if (isPlaying) startFader();
    });
    document.getElementById("nextBtn").addEventListener("click", () => {
      showImage(imgIdx + 1);
      if (isPlaying) startFader();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === " ") { document.getElementById("pauseBtn").click(); e.preventDefault(); }
      else if (e.key === "f" || e.key === "F") { document.getElementById("fsBtn").click(); }
      else if (e.key === "ArrowLeft") { document.getElementById("prevBtn").click(); }
      else if (e.key === "ArrowRight") { document.getElementById("nextBtn").click(); }
    });
  }

  // ----- init -----

  function init() {
    // Shuffle so each visit feels fresh, but deterministic per minute.
    const seed = Math.floor(Date.now() / 60000);
    const order = IMAGES.slice();
    for (let i = order.length - 1; i > 0; i--) {
      const j = (seed + i * 7) % (i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    IMAGES.splice(0, IMAGES.length, ...order);

    preloadAll();
    setLayerImage(layerA, IMAGES[0]);
    layerA.classList.add("active");
    activeIdx = 0;
    imgIdx = 0;
    startFader();

    tick();
    setInterval(tick, 1000);
    bindControls();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
