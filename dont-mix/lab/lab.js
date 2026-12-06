let testNumber = "4";
let studio = BASE_STUDIO;
const canvas = document.querySelector("canvas");
const simulation = new SlimeSimulation(MATERIALS[testFromUrl()], viewportWorld());
const metrics = document.querySelector("#metrics");
const quality = document.querySelector("#quality");
const notice = document.querySelector("#notice");
const error = document.querySelector("#error");
const settingsToggle = document.querySelector("#settings-toggle");
const settingsPanel = document.querySelector("#settings-panel");
const descriptions = {
  2: "Pull a drop and release it to see how quickly it springs back.",
  3: "Push two drops together and watch the colors flow and mix.",
  4: "Pull slowly, then quickly. Watch for threads that stretch and break."
};
const testLinks = document.querySelectorAll("[data-test]");
const studioSelector = document.querySelector("#studio");
for (const [id, preset] of Object.entries(STUDIOS)) {
  studioSelector.add(new Option(preset.name, id));
}

function testFromUrl() {
  const variant = new URLSearchParams(location.search).get("test");
  return Object.hasOwn(MATERIALS, variant) ? variant : "4";
}

function testUrl(test, lighting) {
  const query = new URLSearchParams({ test });
  if (lighting) query.set("studio", lighting);
  return `?${query}`;
}

function selectTest(test, lighting) {
  testNumber = test;
  simulation.setMaterial(MATERIALS[test]);
  studioSelector.value = Object.hasOwn(STUDIOS, lighting) ? lighting : "";
  studio = STUDIOS[studioSelector.value] ?? BASE_STUDIO;
  document.querySelector("h1").textContent = MATERIALS[test].name;
  document.querySelector("#hint").textContent = descriptions[test];
  for (const link of testLinks) {
    link.href = testUrl(link.dataset.test, studioSelector.value);
    if (link.dataset.test === test) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  const sceneName = studio.name ? ` · ${studio.name}` : "";
  document.title = `Test${test} · ${MATERIALS[test].name}${sceneName} | Don't Mix!`;
}

function readUrl() {
  selectTest(testFromUrl(), new URLSearchParams(location.search).get("studio"));
}

for (const link of testLinks) {
  link.addEventListener("click", event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (link.dataset.test === testNumber) return;
    selectTest(link.dataset.test, studioSelector.value);
    if (location.protocol !== "file:") history.pushState(null, "", link.href);
  });
}
studioSelector.addEventListener("change", () => {
  selectTest(testNumber, studioSelector.value);
  if (location.protocol !== "file:") history.replaceState(null, "", testUrl(testNumber, studioSelector.value));
});
window.addEventListener("popstate", readUrl);
readUrl();

function viewportWorld() {
  const width = Math.max(1, canvas.clientWidth);
  const height = Math.max(1, canvas.clientHeight);
  const scale = Math.min(width / WORLD.width, height / WORLD.height);
  return { width: width / scale, height: height / scale };
}

new ResizeObserver(() => {
  const next = viewportWorld();
  if (next.width !== simulation.world.width || next.height !== simulation.world.height) {
    simulation.resize(next);
  }
}).observe(canvas);

function showSettings(show) {
  settingsPanel.hidden = !show;
  settingsToggle.setAttribute("aria-expanded", String(show));
}

settingsToggle.addEventListener("click", () => showSettings(settingsPanel.hidden));
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && !settingsPanel.hidden) {
    showSettings(false);
    settingsToggle.focus();
  }
});

function pointerPosition(event) {
  const bounds = canvas.getBoundingClientRect();
  const { width, height } = simulation.world;
  return [
    clamp((event.clientX - bounds.left) / bounds.width * width, 0, width),
    clamp((event.clientY - bounds.top) / bounds.height * height, 0, height)
  ];
}

canvas.addEventListener("pointerdown", event => {
  if (event.button !== 0) return;
  canvas.setPointerCapture(event.pointerId);
  simulation.pointerDown(event.pointerId, ...pointerPosition(event));
});
canvas.addEventListener("pointermove", event => simulation.pointerMove(event.pointerId, ...pointerPosition(event)));
for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
  canvas.addEventListener(name, event => simulation.pointerUp(event.pointerId));
}

document.querySelector("#reset").addEventListener("click", () => {
  simulation.reset();
  notice.textContent = "Tap a pigment to add more.";
});
for (const button of document.querySelectorAll("[data-color]")) {
  button.addEventListener("click", () => {
    const color = Number(button.dataset.color);
    const { width, height } = simulation.world;
    notice.textContent = simulation.addPigment(color, width / 2 + [-22, 0, 22][color], height / 2 + 62)
      ? `${button.textContent.trim()} added.`
      : "Pigment limit reached. Reset for a fresh test.";
  });
}

function start() {
  const draw = createLabRenderer(canvas);
  let previous;
  let accumulator = 0;
  let reportAt = 0;
  let intervals = [];
  document.addEventListener("visibilitychange", () => {
    previous = undefined;
    accumulator = 0;
    intervals = [];
    simulation.pointers.clear();
  });

  function frame(now) {
    const delta = previous === undefined ? 1000 / 60 : now - previous;
    previous = now;
    if (delta > 0) {
      intervals.push(delta);
      if (intervals.length > 90) intervals.shift();
    }
    accumulator += Math.min(delta / 1000, 4 * STEP);
    while (accumulator >= STEP) {
      simulation.step();
      accumulator -= STEP;
    }
    draw(simulation, Number(quality.value), studio);
    if (intervals.length && now >= reportAt) {
      const ordered = [...intervals].sort((a, b) => a - b);
      const fps = Math.round(1000 * intervals.length / intervals.reduce((a, b) => a + b, 0));
      const p95 = ordered[Math.ceil(0.95 * ordered.length) - 1];
      metrics.value = `${canvas.width}×${canvas.height} · ${fps} FPS · p95 ${p95.toFixed(1)} ms`;
      reportAt = now + 500;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

try {
  start();
} catch (cause) {
  error.textContent = "These tests require WebGL 2. Open the page in a browser with hardware acceleration enabled.";
  error.hidden = false;
  console.error(cause);
}
canvas.addEventListener("webglcontextlost", event => {
  event.preventDefault();
  error.textContent = "The graphics connection was lost. Reload the test to continue.";
  error.hidden = false;
});
