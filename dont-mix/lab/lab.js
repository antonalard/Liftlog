const search = new URLSearchParams(location.search);
const variant = search.get("test");
const testNumber = ["2", "3", "4"].includes(variant) ? variant : "4";
const requestedStudio = search.get("studio");
let studio = Object.hasOwn(STUDIOS, requestedStudio) ? STUDIOS[requestedStudio] : BASE_STUDIO;
const simulation = new SlimeSimulation(MATERIALS[testNumber]);
const canvas = document.querySelector("canvas");
const metrics = document.querySelector("#metrics");
const quality = document.querySelector("#quality");
const notice = document.querySelector("#notice");
const error = document.querySelector("#error");
const descriptions = {
  2: "Pull a drop and release it to see how quickly it springs back.",
  3: "Push two drops together and watch the colors flow and mix.",
  4: "Pull slowly, then quickly. Watch for threads that stretch and break."
};
document.querySelector("h1").textContent = MATERIALS[testNumber].name;
document.querySelector("#hint").textContent = descriptions[testNumber];
const testLinks = document.querySelectorAll("[data-test]");
document.querySelector(`[data-test="${testNumber}"]`).setAttribute("aria-current", "page");

function updateStudioLinks(studioId) {
  const suffix = studioId ? `&studio=${studioId}` : "";
  for (const link of testLinks) link.href = `?test=${link.dataset.test}${suffix}`;
  const sceneName = studio.name ? ` · ${studio.name}` : "";
  document.title = `Test${testNumber} · ${MATERIALS[testNumber].name}${sceneName} | Don't Mix!`;
}

if (studio !== BASE_STUDIO) {
  document.body.classList.add("studio");
  const selector = document.querySelector("#studio");
  for (const [id, preset] of Object.entries(STUDIOS)) {
    selector.add(new Option(preset.name, id));
  }
  selector.value = requestedStudio;
  document.querySelector("#studio-control").hidden = false;
  selector.addEventListener("change", () => {
    studio = STUDIOS[selector.value];
    updateStudioLinks(selector.value);
    if (location.protocol !== "file:") {
      history.replaceState(null, "", `?test=${testNumber}&studio=${selector.value}`);
    }
  });
}
updateStudioLinks(studio === BASE_STUDIO ? null : requestedStudio);

function pointerPosition(event) {
  const bounds = canvas.getBoundingClientRect();
  return [
    clamp((event.clientX - bounds.left) / bounds.width * WORLD.width, 0, WORLD.width),
    clamp((event.clientY - bounds.top) / bounds.height * WORLD.height, 0, WORLD.height)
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
    notice.textContent = simulation.addPigment(color, [28, 50, 72][color], 170)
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
