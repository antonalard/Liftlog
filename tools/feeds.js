const reveals = Array.from(document.querySelectorAll("[data-reveal]"));
const progressBar = document.getElementById("scroll-progress-bar");
const parallaxSections = Array.from(document.querySelectorAll("[data-parallax]"));

const revealObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("in");
      revealObserver.unobserve(entry.target);
    });
  },
  { threshold: 0.15, rootMargin: "0px 0px -8% 0px" }
);

reveals.forEach((item, index) => {
  item.style.transitionDelay = `${Math.min(index * 45, 320)}ms`;
  revealObserver.observe(item);
});

const tilts = Array.from(document.querySelectorAll(".tilt"));
tilts.forEach((card) => {
  card.addEventListener("mousemove", (event) => {
    const rect = card.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width;
    const py = (event.clientY - rect.top) / rect.height;
    const rx = (0.5 - py) * 4;
    const ry = (px - 0.5) * 5;
    card.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg)`;
  });

  card.addEventListener("mouseleave", () => {
    card.style.transform = "";
  });
});

window.addEventListener("pointermove", (event) => {
  const x = (event.clientX / window.innerWidth) * 100;
  const y = (event.clientY / window.innerHeight) * 100;
  document.body.style.setProperty("--mx", `${x}%`);
  document.body.style.setProperty("--my", `${y}%`);
});

function onScrollMotion() {
  const scrollTop = window.scrollY;
  const docHeight = document.documentElement.scrollHeight - window.innerHeight;
  const progress = docHeight > 0 ? (scrollTop / docHeight) * 100 : 0;
  if (progressBar) progressBar.style.width = `${Math.max(0, Math.min(100, progress))}%`;

  parallaxSections.forEach((section) => {
    const rect = section.getBoundingClientRect();
    const center = rect.top + rect.height / 2;
    const distance = (window.innerHeight / 2 - center) / window.innerHeight;
    const y = distance * 22;
    const opacity = Math.max(0.72, 1 - Math.abs(distance) * 0.35);
    section.style.transform = `translateY(${y}px)`;
    section.style.opacity = `${opacity}`;
  });
}

window.addEventListener("scroll", onScrollMotion, { passive: true });
window.addEventListener("resize", onScrollMotion);
onScrollMotion();

async function getJson(path) {
  const res = await fetch(path, { cache: "no-store" });
  if (!res.ok) throw new Error(`Failed to load ${path}`);
  return await res.json();
}

function weatherSymbolGlyph(code) {
  const key = (code || "").toLowerCase();
  if (key.includes("thunder")) return "⛈️";
  if (key.includes("sleet")) return "🌨️";
  if (key.includes("snow")) return "❄️";
  if (key.includes("rainshowers")) return "🌦️";
  if (key.includes("heavyrain") || key.includes("rain")) return "🌧️";
  if (key.includes("fog")) return "🌫️";
  if (key.includes("partlycloudy")) return "⛅";
  if (key.includes("cloudy")) return "☁️";
  if (key.includes("fair")) return "🌤️";
  if (key.includes("clearsky_night")) return "🌙";
  if (key.includes("clearsky")) return "☀️";
  return "🌡️";
}

function percentToFloat(raw) {
  if (!raw || raw === "-") return 0;
  const s = String(raw).replace("%", "").replace(",", ".").trim();
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

function buildOmxSvg(values) {
  const width = 520;
  const height = 140;
  const pad = 24;
  const labels = ["1m", "1w", "1d"];
  const reversed = [...values].reverse();
  const maxAbs = Math.max(1, ...values.map((v) => Math.abs(v)));
  const zeroY = height / 2;
  const step = (width - pad * 2) / (values.length - 1);
  const points = reversed.map((v, i) => {
    const x = pad + i * step;
    const y = zeroY - (v / maxAbs) * (height * 0.32);
    return { x, y, v };
  });
  const path = points.map((p, i) => `${i ? "L" : "M"} ${p.x} ${p.y}`).join(" ");
  const circles = points.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="4" fill="#8ed5ff" />`).join("");
  const marks = points.map((p, i) => `<text x="${p.x}" y="${height - 10}" text-anchor="middle" fill="#b7cef0" font-size="12">${labels[i]}</text>`).join("");
  const vals = points.map((p, i) => `<text x="${p.x}" y="${p.y - 10}" text-anchor="middle" fill="#dfeeff" font-size="11">${reversed[i].toFixed(2)}%</text>`).join("");
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <rect x="0" y="0" width="${width}" height="${height}" fill="#0f1d3f"/>
      <line x1="${pad}" y1="${zeroY}" x2="${width - pad}" y2="${zeroY}" stroke="#4b648d" stroke-width="1"/>
      <path d="${path}" fill="none" stroke="#6ec3ff" stroke-width="3" />
      ${circles}
      ${marks}
      ${vals}
    </svg>
  `;
}

function buildGreeting() {
  const now = new Date();
  const hour = now.getHours();
  const title = hour < 5 ? "Good night!" : hour < 10 ? "Good morning!" : hour < 14 ? "Good day!" : hour < 18 ? "Good afternoon!" : hour < 23 ? "Good evening!" : "Good night!";
  const specialDays = {"01-01":"Happy New Year!","02-14":"Valentine’s Day","03-08":"International Women’s Day","04-01":"April Fools’ Day","05-01":"May Day","06-06":"Sweden’s National Day","10-04":"Cinnamon Bun Day","10-31":"Halloween","11-11":"Singles Day","12-13":"Saint Lucy’s Day","12-24":"Christmas Eve","12-31":"New Year’s Eve"};
  const dateKey = `${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const kindLines = ["Great to see you here.", "A fresh day, a little curiosity.", "You’ve got this.", "Welcome back.", "Make room for a good idea.", "One step at a time.", "Looking good!", "Here’s to a good day."];
  const titleElement = document.getElementById("greeting-title");
  const dayElement = document.getElementById("greeting-day");
  const kindElement = document.getElementById("greeting-kind");
  if (titleElement) titleElement.textContent = title;
  if (dayElement) dayElement.textContent = specialDays[dateKey] || "";
  if (kindElement) kindElement.textContent = kindLines[Math.floor(Math.random() * kindLines.length)];
}

async function loadWeather() {
  try {
    const data = await getJson("/data/weather.json");
    const today = data.today || {};
    const week = data.week || [];
    const wrap = document.getElementById("wx-week");
    const weekdaySv = new Date().toLocaleDateString("en-GB", { weekday: "long" });
    document.getElementById("wx-day").textContent = weekdaySv;
    document.getElementById("wx-temp").textContent = typeof today.temp === "number" ? `${today.temp}°` : "--°";
    document.getElementById("wx-meta").textContent = `${weatherSymbolGlyph(today.symbol_code)} ${(today.meta || "No weather description available.").replace("Vind", "Wind")}`;
    const iconEl = document.getElementById("wx-icon");
    if (iconEl) iconEl.textContent = weatherSymbolGlyph(today.symbol_code);
    document.getElementById("wx-updated").textContent = `Updated: ${data.updated || "-"} • Source: Yr/met.no`;
    wrap.innerHTML = "";
    week.slice(0, 3).forEach((day) => {
      const chip = document.createElement("div");
      chip.className = "day-chip";
      chip.innerHTML = `<span class="day-chip-top">${weatherSymbolGlyph(day.symbol_code)} ${day.weekday}</span><span class="day-chip-temp">Day ${day.day}° • Night ${day.night}°</span>`;
      wrap.appendChild(chip);
    });
  } catch {
    document.getElementById("wx-meta").textContent = "Weather data could not be loaded right now.";
  }
}

async function loadOmx() {
  try {
    const data = await getJson("/data/market.json");
    document.getElementById("omx-price").textContent = `Today: ${data.change_percent || "-"}`;
    document.getElementById("omx-meta").textContent = `Index: ${data.index_value || "-"} • Source: ${data.source || "unknown"}`;
    document.getElementById("omx-updated").textContent = `Updated: ${data.updated || "-"}`;
    const chart = document.getElementById("omx-week-chart");
    const values = [
      percentToFloat(data.change_percent),
      percentToFloat(data.week_percent),
      percentToFloat(data.month_percent)
    ];
    if (chart) chart.innerHTML = buildOmxSvg(values);
  } catch {
    document.getElementById("omx-price").textContent = "Not available";
    document.getElementById("omx-meta").textContent = "Market data could not be loaded right now.";
  }
}

async function loadPokemon() {
  try {
    const data = await getJson("/data/pokemon.json");
    const items = (data.items || []).slice(0, 5);
    const img = document.getElementById("pogo-community-image");
    const titleEl = document.getElementById("pogo-community-title");
    const anchorEl = document.getElementById("pogo-community-anchor");
    if (data.community_day_image) {
      img.src = data.community_day_image;
      img.style.display = "block";
    } else {
      img.style.display = "none";
    }
    titleEl.textContent = data.community_day_title || "The next Community Day has not been found yet.";
    if (anchorEl && data.community_day_link) anchorEl.href = data.community_day_link;
    const list = document.getElementById("pogo-list");
    list.innerHTML = "";
    if (!items.length) {
      list.innerHTML = "<li>No events found.</li>";
    } else {
      items.forEach((item) => {
        const li = document.createElement("li");
        const link = item.link || "https://pokemongohub.net/post/category/event/";
        li.innerHTML = `<a href="${link}" target="_blank" rel="noopener noreferrer"><strong>${item.title}</strong></a><br><span class="muted">${item.date || ""}</span>`;
        list.appendChild(li);
      });
    }
    document.getElementById("pogo-updated").textContent = `Updated: ${data.updated || "-"}`;
  } catch {
    document.getElementById("pogo-list").innerHTML = "<li>Pokémon events could not be loaded right now.</li>";
  }
}

async function loadSvtNews() {
  try {
    const data = await getJson("/data/svt.json");
    const items = (data.items || []).slice(0, 6);
    const list = document.getElementById("svt-list");
    if (!list) return;
    list.innerHTML = "";
    if (!items.length) {
      list.innerHTML = "<li>No news found.</li>";
      return;
    }
    items.forEach((item) => {
      const li = document.createElement("li");
      const img = item.image ? `<img src="${item.image}" alt="">` : "";
      li.innerHTML = `<a href="${item.link}" target="_blank" rel="noopener noreferrer">${img}<span>${item.title}</span></a>`;
      li.style.display = "flex";
      li.style.alignItems = "center";
      list.appendChild(li);
    });
  } catch {
    const list = document.getElementById("svt-list");
    if (list) list.innerHTML = "<li>SVT news could not be loaded right now.</li>";
  }
}

loadWeather();
loadOmx();
loadPokemon();
loadSvtNews();
buildGreeting();
