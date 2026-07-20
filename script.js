const header = document.querySelector(".site-header");
const year = document.querySelector("#year");
const canvas = document.querySelector("#hero-canvas");
const context = canvas.getContext("2d");
const themeToggle = document.querySelector(".theme-toggle");
const toggleText = document.querySelector(".toggle-text");
const revealItems = document.querySelectorAll(".reveal");
const tiltItems = document.querySelectorAll("[data-tilt]");

year.textContent = new Date().getFullYear();

const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const storedTheme = localStorage.getItem("portfolio-theme");
let width = 0;
let height = 0;
let dpr = 1;
let points = [];
let animationFrame = null;

const colors = ["#0b7a75", "#2267c7", "#dc5f45", "#d39b2a", "#6f4dbf"];

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = Math.max(320, Math.floor(rect.width));
  height = Math.max(420, Math.floor(rect.height));
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  context.setTransform(dpr, 0, 0, dpr, 0, 0);

  const count = Math.round(Math.min(80, Math.max(34, width / 18)));
  points = Array.from({ length: count }, (_, index) => ({
    x: (index * 137.5) % width,
    y: (index * 81.3) % height,
    radius: 1.5 + ((index * 7) % 18) / 10,
    speed: 0.12 + ((index * 11) % 12) / 80,
    phase: index * 0.75,
    color: colors[index % colors.length],
  }));
}

function drawNetwork(time = 0) {
  const canvasLine = getComputedStyle(document.body).getPropertyValue("--canvas-line").trim() || "#12151f";
  context.clearRect(0, 0, width, height);

  for (const point of points) {
    const x = point.x + Math.sin(time * point.speed + point.phase) * 24;
    const y = point.y + Math.cos(time * point.speed * 0.8 + point.phase) * 18;

    point.currentX = x;
    point.currentY = y;
  }

  for (let i = 0; i < points.length; i += 1) {
    for (let j = i + 1; j < points.length; j += 1) {
      const a = points[i];
      const b = points[j];
      const distance = Math.hypot(a.currentX - b.currentX, a.currentY - b.currentY);

      if (distance < 150) {
        context.globalAlpha = (150 - distance) / 680;
        context.strokeStyle = canvasLine;
        context.lineWidth = 1;
        context.beginPath();
        context.moveTo(a.currentX, a.currentY);
        context.lineTo(b.currentX, b.currentY);
        context.stroke();
      }
    }
  }

  context.globalAlpha = 1;
  for (const point of points) {
    context.beginPath();
    context.fillStyle = point.color;
    context.arc(point.currentX, point.currentY, point.radius, 0, Math.PI * 2);
    context.fill();
  }

  if (!prefersReducedMotion) {
    animationFrame = requestAnimationFrame((nextTime) => drawNetwork(nextTime / 1000));
  }
}

function updateHeader() {
  header.dataset.elevated = window.scrollY > 24 ? "true" : "false";
}

function applyTheme(theme) {
  const isDark = theme === "dark";
  document.body.dataset.theme = isDark ? "dark" : "light";
  themeToggle.setAttribute("aria-pressed", String(isDark));
  toggleText.textContent = isDark ? "White" : "Black";
  localStorage.setItem("portfolio-theme", isDark ? "dark" : "light");
  if (width > 0 && points.length > 0) {
    if (animationFrame) {
      cancelAnimationFrame(animationFrame);
      animationFrame = null;
    }
    drawNetwork(0);
  }
}

function setupReveal() {
  if (prefersReducedMotion || !("IntersectionObserver" in window)) {
    revealItems.forEach((item) => item.classList.add("is-visible"));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.16 },
  );

  revealItems.forEach((item) => observer.observe(item));
}

function setupTilt() {
  if (prefersReducedMotion) {
    return;
  }

  tiltItems.forEach((item) => {
    item.addEventListener("pointermove", (event) => {
      const rect = item.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      item.style.transform = `perspective(900px) rotateX(${y * -3}deg) rotateY(${x * 4}deg) translateY(-3px)`;
    });

    item.addEventListener("pointerleave", () => {
      item.style.transform = "";
    });
  });
}

applyTheme(storedTheme === "dark" ? "dark" : "light");
resizeCanvas();
drawNetwork(0);
updateHeader();
setupReveal();
setupTilt();

themeToggle.addEventListener("click", () => {
  const nextTheme = document.body.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(nextTheme);
});

window.addEventListener("resize", () => {
  if (animationFrame) {
    cancelAnimationFrame(animationFrame);
  }
  resizeCanvas();
  drawNetwork(0);
});

window.addEventListener("scroll", updateHeader, { passive: true });
