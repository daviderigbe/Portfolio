const header = document.querySelector(".site-header");
const progressBar = document.querySelector(".scroll-progress");
const themeToggle = document.querySelector(".theme-toggle");
const toggleText = document.querySelector(".toggle-text");
const themeMeta = document.querySelector('meta[name="theme-color"]');

document.querySelector("#year").textContent = new Date().getFullYear();

const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = window.matchMedia("(pointer: fine)").matches;

const cssVar = (name) => getComputedStyle(document.body).getPropertyValue(name).trim();

/* ---------- Theme ---------- */

function applyTheme(theme) {
  const isDark = theme === "dark";
  document.body.dataset.theme = isDark ? "dark" : "light";
  themeToggle.setAttribute("aria-pressed", String(isDark));
  toggleText.textContent = isDark ? "Light" : "Dark";
  themeMeta.setAttribute("content", isDark ? "#0a0b0e" : "#f7f2ea");
  localStorage.setItem("portfolio-theme", isDark ? "dark" : "light");
  heroGlobe.refreshColors();
}

themeToggle.addEventListener("click", () => {
  applyTheme(document.body.dataset.theme === "dark" ? "light" : "dark");
});

/* ---------- Run a frame loop only while an element is on screen ---------- */

function loopWhileVisible(element, frame) {
  let running = false;
  let raf = null;

  const tick = (time) => {
    frame(time / 1000);
    if (running) raf = requestAnimationFrame(tick);
  };

  const start = () => {
    if (running || prefersReducedMotion) return;
    running = true;
    raf = requestAnimationFrame(tick);
  };

  const stop = () => {
    running = false;
    cancelAnimationFrame(raf);
  };

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => (entry.isIntersecting ? start() : stop())).observe(element);
  } else {
    start();
  }

  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
  return { start, stop };
}

/* ---------- Hero: 3D network globe ---------- */

const heroGlobe = (() => {
  const canvas = document.querySelector("#hero-canvas");
  const ctx = canvas.getContext("2d");
  const POINTS = 220;
  const palette = ["--teal", "--blue", "--coral", "--gold", "--violet"];

  let w = 0;
  let h = 0;
  let colors = [];
  let lineColor = "#12151f";
  let rotY = 0;
  let rotX = -0.35;
  let velY = 0.0025;
  let targetTiltX = 0;
  let targetTiltY = 0;
  let tiltX = 0;
  let tiltY = 0;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;

  // Fibonacci sphere for even point spacing.
  const nodes = Array.from({ length: POINTS }, (_, i) => {
    const y = 1 - (i / (POINTS - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const theta = i * Math.PI * (3 - Math.sqrt(5));
    return { x: Math.cos(theta) * r, y, z: Math.sin(theta) * r, c: i % palette.length, big: i % 17 === 0 };
  });

  // Precompute neighbour links on the unit sphere.
  const links = [];
  for (let i = 0; i < POINTS; i += 1) {
    for (let j = i + 1; j < POINTS; j += 1) {
      const a = nodes[i];
      const b = nodes[j];
      const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      if (d < 0.24) links.push([i, j, d]);
    }
  }

  // Orbiting "request" packets that travel along random links.
  const packets = Array.from({ length: 14 }, () => ({ link: Math.floor(Math.random() * links.length), t: Math.random() }));

  function refreshColors() {
    colors = palette.map(cssVar);
    lineColor = cssVar("--canvas-line") || "#12151f";
    if (prefersReducedMotion) draw();
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = rect.width;
    h = rect.height;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (prefersReducedMotion) draw();
  }

  function project(p, cx, cy, radius, cosY, sinY, cosX, sinX) {
    // Rotate around Y, then X.
    const x1 = p.x * cosY - p.z * sinY;
    const z1 = p.x * sinY + p.z * cosY;
    const y2 = p.y * cosX - z1 * sinX;
    const z2 = p.y * sinX + z1 * cosX;
    const scale = 2.4 / (2.4 + z2);
    return { x: cx + x1 * radius * scale, y: cy + y2 * radius * scale, z: z2, s: scale };
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);
    const wide = w > 860;
    const cx = wide ? w * 0.74 : w * 0.78;
    const cy = wide ? h * 0.46 : h * 0.2;
    const radius = wide ? Math.min(w * 0.26, h * 0.44) : Math.min(w * 0.42, h * 0.2);

    const glow = ctx.createRadialGradient(cx - radius * 0.3, cy - radius * 0.3, radius * 0.1, cx, cy, radius * 1.25);
    glow.addColorStop(0, colors[0] + "22");
    glow.addColorStop(1, colors[0] + "00");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    tiltX += (targetTiltX - tiltX) * 0.05;
    tiltY += (targetTiltY - tiltY) * 0.05;
    const ry = rotY + tiltY;
    const rx = rotX + tiltX;
    const cosY = Math.cos(ry);
    const sinY = Math.sin(ry);
    const cosX = Math.cos(rx);
    const sinX = Math.sin(rx);

    const projected = nodes.map((n) => project(n, cx, cy, radius, cosY, sinY, cosX, sinX));

    ctx.lineWidth = 1;
    ctx.strokeStyle = lineColor;
    for (const [i, j, d] of links) {
      const a = projected[i];
      const b = projected[j];
      const depth = (2 - (a.z + b.z)) / 4; // 0 (back) .. 1 (front)
      ctx.globalAlpha = depth * depth * 0.6 * (1 - d / 0.3);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    for (let i = 0; i < projected.length; i += 1) {
      const p = projected[i];
      const depth = (1 - p.z) / 2;
      ctx.globalAlpha = 0.2 + depth * 0.8;
      ctx.fillStyle = colors[nodes[i].c] || lineColor;
      ctx.beginPath();
      ctx.arc(p.x, p.y, (nodes[i].big ? 3.6 : 2) * p.s, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const packet of packets) {
      const [i, j] = links[packet.link];
      const a = projected[i];
      const b = projected[j];
      const x = a.x + (b.x - a.x) * packet.t;
      const y = a.y + (b.y - a.y) * packet.t;
      const depth = (2 - (a.z + b.z)) / 4;
      ctx.globalAlpha = depth;
      ctx.fillStyle = colors[0];
      ctx.beginPath();
      ctx.arc(x, y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
  }

  function step() {
    if (!dragging) {
      rotY += velY;
      velY += (0.0025 - velY) * 0.02; // ease back to cruising speed after a fling
    }
    for (const packet of packets) {
      packet.t += 0.012;
      if (packet.t >= 1) {
        // Hop to a link that starts where this one ended, so packets "travel" the network.
        const end = links[packet.link][1];
        const next = links.findIndex(([a], idx) => a === end && idx !== packet.link);
        packet.link = next >= 0 ? next : Math.floor(Math.random() * links.length);
        packet.t = 0;
      }
    }
    draw();
  }

  const hero = canvas.parentElement;

  hero.addEventListener("pointermove", (event) => {
    const rect = hero.getBoundingClientRect();
    if (dragging) {
      velY = (event.clientX - lastX) * 0.006;
      rotY += velY;
      rotX = Math.max(-1.2, Math.min(1.2, rotX + (event.clientY - lastY) * 0.006));
      lastX = event.clientX;
      lastY = event.clientY;
      return;
    }
    if (!finePointer) return;
    targetTiltY = ((event.clientX - rect.left) / rect.width - 0.5) * 0.5;
    targetTiltX = ((event.clientY - rect.top) / rect.height - 0.5) * -0.3;
  });

  canvas.addEventListener("pointerdown", (event) => {
    dragging = true;
    lastX = event.clientX;
    lastY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
    canvas.style.cursor = "grabbing";
  });

  const release = () => {
    dragging = false;
    canvas.style.cursor = "";
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  hero.addEventListener("pointerleave", () => {
    targetTiltX = 0;
    targetTiltY = 0;
  });

  window.addEventListener("resize", resize);
  resize();
  refreshColors();
  draw();
  loopWhileVisible(hero, step);

  return { refreshColors };
})();

/* ---------- Stack: draggable 3D tag sphere ---------- */

(() => {
  const sphere = document.querySelector(".tag-sphere");
  if (!sphere) return;
  const tags = [...sphere.querySelectorAll("span")];
  const cloudTags = new Set(["GCP", "Azure", "Huawei Cloud"]);
  const n = tags.length;

  const items = tags.map((el, i) => {
    if (cloudTags.has(el.textContent)) el.classList.add("is-cloud");
    const y = 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const theta = i * Math.PI * (3 - Math.sqrt(5));
    return { el, x: Math.cos(theta) * r, y, z: Math.sin(theta) * r };
  });

  let angleX = 0.3;
  let angleY = 0;
  let vx = 0.002;
  let vy = 0.004;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;

  function render() {
    const radius = sphere.clientWidth * 0.38;
    const cosX = Math.cos(angleX);
    const sinX = Math.sin(angleX);
    const cosY = Math.cos(angleY);
    const sinY = Math.sin(angleY);

    for (const item of items) {
      const x1 = item.x * cosY - item.z * sinY;
      const z1 = item.x * sinY + item.z * cosY;
      const y2 = item.y * cosX - z1 * sinX;
      const z2 = item.y * sinX + z1 * cosX;
      const scale = 0.6 + ((z2 + 1) / 2) * 0.55;
      item.el.style.transform = `translate(-50%, -50%) translate3d(${x1 * radius}px, ${y2 * radius}px, 0) scale(${scale})`;
      item.el.style.opacity = String(0.25 + ((z2 + 1) / 2) * 0.75);
      item.el.style.zIndex = String(Math.round((z2 + 1) * 100));
    }
  }

  function step() {
    if (!dragging) {
      angleY += vy;
      angleX += vx;
      vy += (0.004 - vy) * 0.02;
      vx += (0.0015 - vx) * 0.02;
    }
    render();
  }

  sphere.addEventListener("pointerdown", (event) => {
    dragging = true;
    lastX = event.clientX;
    lastY = event.clientY;
    sphere.setPointerCapture(event.pointerId);
  });

  sphere.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    vy = (event.clientX - lastX) * 0.008;
    vx = (event.clientY - lastY) * -0.008;
    angleY += vy;
    angleX += vx;
    lastX = event.clientX;
    lastY = event.clientY;
    render();
  });

  const release = () => (dragging = false);
  sphere.addEventListener("pointerup", release);
  sphere.addEventListener("pointercancel", release);

  render();
  loopWhileVisible(sphere, step);
  window.addEventListener("resize", render);
})();

/* ---------- Reveal on scroll, count-up, search demo ---------- */

function countUp(el) {
  const target = Number(el.dataset.count);
  if (prefersReducedMotion) return;
  const duration = 1200;
  const start = performance.now();
  const frame = (now) => {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = String(Math.round(target * eased));
    if (t < 1) requestAnimationFrame(frame);
  };
  el.textContent = "0";
  requestAnimationFrame(frame);
}

function typeSearch(demo) {
  const out = demo.querySelector(".search-typed");
  const queries = ["cement 50kg", "iphone 15 pro max", "office chair", "rice 50kg bag"];
  let q = 0;
  let i = 0;
  let deleting = false;

  demo.classList.add("is-live");
  if (prefersReducedMotion) {
    out.textContent = queries[0];
    return;
  }

  const tick = () => {
    const word = queries[q];
    out.textContent = word.slice(0, i);
    if (!deleting && i < word.length) {
      i += 1;
      setTimeout(tick, 70);
    } else if (!deleting) {
      deleting = true;
      setTimeout(tick, 1800);
    } else if (i > 0) {
      i -= 1;
      setTimeout(tick, 30);
    } else {
      deleting = false;
      q = (q + 1) % queries.length;
      demo.classList.remove("is-live");
      void demo.offsetWidth; // restart bar animation
      demo.classList.add("is-live");
      setTimeout(tick, 300);
    }
  };
  tick();
}

(() => {
  const revealItems = document.querySelectorAll(".reveal");
  const onVisible = (el) => {
    el.classList.add("is-visible");
    el.querySelectorAll("[data-count]").forEach(countUp);
    const demo = el.querySelector(".search-demo");
    if (demo && !demo.dataset.started) {
      demo.dataset.started = "true";
      typeSearch(demo);
    }
  };

  if (prefersReducedMotion || !("IntersectionObserver" in window)) {
    revealItems.forEach(onVisible);
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          onVisible(entry.target);
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.15 },
  );
  revealItems.forEach((item) => observer.observe(item));
})();

/* ---------- Card tilt and cursor spotlight ---------- */

if (!prefersReducedMotion && finePointer) {
  document.querySelectorAll("[data-tilt]").forEach((item) => {
    item.addEventListener("pointermove", (event) => {
      const rect = item.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      item.style.transform = `perspective(900px) rotateX(${y * -5}deg) rotateY(${x * 6}deg) translateY(-3px)`;
    });
    item.addEventListener("pointerleave", () => {
      item.style.transform = "";
    });
  });
}

document.querySelectorAll("[data-spotlight]").forEach((card) => {
  card.addEventListener("pointermove", (event) => {
    const rect = card.getBoundingClientRect();
    card.style.setProperty("--mx", `${event.clientX - rect.left}px`);
    card.style.setProperty("--my", `${event.clientY - rect.top}px`);
  });
});

/* ---------- Header state, progress bar, active nav ---------- */

function onScroll() {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  progressBar.style.setProperty("--progress", max > 0 ? String(window.scrollY / max) : "0");
  header.dataset.elevated = window.scrollY > 24 ? "true" : "false";
  if (window.scrollY < window.innerHeight * 0.5) {
    document.querySelectorAll(".site-nav a.is-active").forEach((a) => a.classList.remove("is-active"));
  }
}

window.addEventListener("scroll", onScroll, { passive: true });
onScroll();

(() => {
  const links = new Map(
    [...document.querySelectorAll(".site-nav a")].map((a) => [a.getAttribute("href").slice(1), a]),
  );
  if (!("IntersectionObserver" in window)) return;
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        links.forEach((a) => a.classList.remove("is-active"));
        links.get(entry.target.id)?.classList.add("is-active");
      });
    },
    { rootMargin: "-45% 0px -50% 0px" },
  );
  links.forEach((_, id) => {
    const section = document.getElementById(id);
    if (section) observer.observe(section);
  });
})();

applyTheme(localStorage.getItem("portfolio-theme") === "dark" ? "dark" : "light");
requestAnimationFrame(() => document.body.classList.add("theme-ready"));
