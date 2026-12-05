const width = 112;
const height = 200;
const radius = 5.2;
const renderScale = 3;
const originalCanvas = document.querySelector("canvas");
const renderer = createSlimeRenderer(originalCanvas, width, height, 2);
const fieldScale = renderer ? 2 : 1;
const fieldWidth = width * fieldScale;
const fieldHeight = height * fieldScale;
const canvas = renderer?.canvas ?? originalCanvas;
const context = renderer ? null : canvas.getContext("2d", { alpha: false });
const pixels = context?.createImageData(width * renderScale, height * renderScale);
const backdrop = pixels && new Uint8ClampedArray(pixels.data.length);
const density = new Float32Array(fieldWidth * fieldHeight);
const pigment = new Float32Array(density.length);
const surface = new Float32Array(density.length);
const fingers = new Map();
const particles = [];
const bonds = [];
const intervals = [];
const meter = document.querySelector("output");

if (pixels) {
  canvas.width = pixels.width;
  canvas.height = pixels.height;
}
for (let row = 0; row < (pixels?.height ?? 0); row++) {
  for (let column = 0; column < pixels.width; column++) {
    const x = column / renderScale;
    const y = row / renderScale;
    const grain = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
    const shade = 31 + Math.max(0, 13 - Math.hypot(x - 48, y - 80) * 0.16)
      + (grain - Math.floor(grain) - 0.5) * 9;
    const pixel = (row * pixels.width + column) * 4;
    backdrop[pixel] = shade;
    backdrop[pixel + 1] = shade;
    backdrop[pixel + 2] = shade + 8;
    backdrop[pixel + 3] = 255;
  }
}

function reset() {
  particles.length = 0;
  bonds.length = 0;
  fingers.clear();
  for (const [centerX, centerY, color] of [[42, 75, 0], [70, 127, 1]]) {
    const start = particles.length;
    for (let row = -7; row <= 7; row++) {
      for (let column = -7; column <= 7; column++) {
        const x = column * 3.2 + (row & 1) * 1.6;
        const y = row * 2.8;
        if (x * x + y * y > 470) continue;
        const particle = { x: centerX + x, y: centerY + y, vx: 0, vy: 0, color };
        for (let index = start; index < particles.length; index++) {
          const other = particles[index];
          const rest = Math.hypot(particle.x - other.x, particle.y - other.y);
          if (rest < 3.5) bonds.push({ particle, other, rest });
        }
        particles.push(particle);
      }
    }
  }
}

function locate(event) {
  const bounds = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - bounds.left) * width / bounds.width,
    y: (event.clientY - bounds.top) * height / bounds.height
  };
}

canvas.addEventListener("pointerdown", event => {
  canvas.setPointerCapture(event.pointerId);
  const point = locate(event);
  const held = [];
  for (const particle of particles) {
    const dx = particle.x - point.x;
    const dy = particle.y - point.y;
    if (dx * dx + dy * dy < 100) held.push({ particle, dx, dy });
  }
  fingers.set(event.pointerId, { ...point, prevX: point.x, prevY: point.y, held });
});
canvas.addEventListener("pointermove", event => {
  const finger = fingers.get(event.pointerId);
  if (finger) Object.assign(finger, locate(event));
});
for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
  canvas.addEventListener(name, event => fingers.delete(event.pointerId));
}
document.querySelector("button").addEventListener("click", reset);

function simulate(step) {
  for (let index = bonds.length - 1; index >= 0; index--) {
    const { particle, other, rest } = bonds[index];
    const dx = other.x - particle.x;
    const dy = other.y - particle.y;
    const length = Math.hypot(dx, dy);
    if (length > 16) {
      bonds[index] = bonds[bonds.length - 1];
      bonds.pop();
    } else if (length > rest) {
      const pull = (length - rest) * 0.065 * step / length;
      particle.vx += dx * pull;
      particle.vy += dy * pull;
      other.vx -= dx * pull;
      other.vy -= dy * pull;
    }
  }
  for (let index = 0; index < particles.length; index++) {
    const particle = particles[index];
    for (let otherIndex = 0; otherIndex < index; otherIndex++) {
      const other = particles[otherIndex];
      const dx = other.x - particle.x;
      const dy = other.y - particle.y;
      const squared = dx * dx + dy * dy;
      if (squared >= 37) continue;
      const distance = Math.sqrt(squared);
      const force = (distance < 3 ? (distance - 3) * 0.21 : (6 - distance) * 0.009)
        * step / Math.max(distance, 0.1);
      particle.vx += dx * force;
      particle.vy += dy * force;
      other.vx -= dx * force;
      other.vy -= dy * force;
      const exchange = (other.color - particle.color) * 0.0025 * step;
      particle.color += exchange;
      other.color -= exchange;
    }
  }
  for (const finger of fingers.values()) {
    const moveX = finger.x - finger.prevX;
    const moveY = finger.y - finger.prevY;
    for (const { particle, dx, dy } of finger.held) {
      particle.vx += (finger.x + dx - particle.x) * 0.26 * step;
      particle.vy += (finger.y + dy - particle.y) * 0.26 * step;
    }
    for (const particle of particles) {
      const distance = Math.hypot(particle.x - finger.x, particle.y - finger.y);
      const push = Math.max(0, 1 - distance / 16) * 0.23;
      particle.vx += moveX * push;
      particle.vy += moveY * push;
    }
    finger.prevX = finger.x;
    finger.prevY = finger.y;
  }
  const drag = Math.pow(0.69, step);
  for (const particle of particles) {
    particle.vx *= drag;
    particle.vy *= drag;
    const x = particle.x + particle.vx * step;
    const y = particle.y + particle.vy * step;
    particle.x = Math.max(3, Math.min(width - 4, x));
    particle.y = Math.max(9, Math.min(height - 4, y));
    if (x !== particle.x) particle.vx = 0;
    if (y !== particle.y) particle.vy = 0;
  }
}

function deposit(x, y, color, size, strength) {
  x *= fieldScale;
  y *= fieldScale;
  size *= fieldScale;
  const firstColumn = Math.max(1, Math.ceil(x - size));
  const lastColumn = Math.min(fieldWidth - 2, Math.floor(x + size));
  for (let row = Math.max(1, Math.ceil(y - size)); row <= Math.min(fieldHeight - 2, Math.floor(y + size)); row++) {
    for (let column = firstColumn; column <= lastColumn; column++) {
      const weight = 1 - ((column - x) ** 2 + (row - y) ** 2) / (size * size);
      if (weight <= 0) continue;
      const index = row * fieldWidth + column;
      const amount = weight * weight * strength;
      density[index] += amount;
      pigment[index] += amount * color;
    }
  }
}

function sample(field, x, y) {
  const left = Math.floor(x);
  const top = Math.floor(y);
  const index = top * width + left;
  const horizontal = x - left;
  const vertical = y - top;
  const upper = field[index] + (field[index + 1] - field[index]) * horizontal;
  const lower = field[index + width] + (field[index + width + 1] - field[index + width]) * horizontal;
  return upper + (lower - upper) * vertical;
}

function render() {
  density.fill(0);
  pigment.fill(0);
  for (const particle of particles) deposit(particle.x, particle.y, particle.color, radius, 1);
  for (const { particle, other } of bonds) {
    const dx = other.x - particle.x;
    const dy = other.y - particle.y;
    const length = Math.hypot(dx, dy);
    if (length < 6) continue;
    const size = 2.65 - length * 0.077;
    for (let offset = 2; offset < length; offset += 1.3) {
      const ratio = offset / length;
      deposit(particle.x + dx * ratio, particle.y + dy * ratio,
        particle.color + (other.color - particle.color) * ratio, size, 0.62);
    }
  }
  const smoothingStep = renderer ? 3 : 1;
  for (let row = smoothingStep; row < fieldHeight - smoothingStep; row++) {
    for (let column = smoothingStep; column < fieldWidth - smoothingStep; column++) {
      const index = row * fieldWidth + column;
      const above = index - fieldWidth * smoothingStep;
      const below = index + fieldWidth * smoothingStep;
      const corners = density[above - smoothingStep] + density[above + smoothingStep]
        + density[below - smoothingStep] + density[below + smoothingStep];
      const neighbors = density[index - smoothingStep] + density[index + smoothingStep]
        + density[above] + density[below];
      surface[index] = (corners + 2 * neighbors + 4 * density[index]) / 16;
    }
  }
  if (renderer) {
    renderer.draw(density, pigment, surface);
    return;
  }
  const data = pixels.data;
  data.set(backdrop);
  for (let row = renderScale; row < (height - 2) * renderScale; row++) {
    const y = row / renderScale;
    for (let column = renderScale; column < (width - 2) * renderScale; column++) {
      const x = column / renderScale;
      const raw = sample(density, x, y);
      const field = Math.max(sample(surface, x, y), raw * 0.85);
      if (field <= 0.24) continue;
      const pixel = (row * pixels.width + column) * 4;
      const color = sample(pigment, x, y) / Math.max(raw, 0.001);
      const dx = (sample(surface, x + 1, y) - sample(surface, x - 1, y)) * 1.4;
      const dy = (sample(surface, x, y + 1) - sample(surface, x, y - 1)) * 1.4;
      const inverseNormal = 1 / Math.sqrt(1 + dx * dx + dy * dy);
      const light = Math.max(0, (0.75 + dx * 0.37 + dy * 0.55) * inverseNormal);
      const reflection = Math.max(0, (0.91 + dx * 0.16 + dy * 0.38) * inverseNormal);
      const softbox = 175 * reflection ** 48 + 28 * reflection ** 9;
      const rim = 72 * (1 - inverseNormal) ** 2;
      const coverage = Math.min(1, (field - 0.24) * 5);
      const absorption = Math.min(0.91, field * 0.66);
      const refractedColumn = Math.max(0, Math.min(pixels.width - 1, Math.round(column - dx * 3 * renderScale)));
      const refractedRow = Math.max(0, Math.min(pixels.height - 1, Math.round(row - dy * 3 * renderScale)));
      const transmission = (refractedRow * pixels.width + refractedColumn) * 4;
      const shade = 0.39 + 0.68 * light;
      const reflectionLight = softbox + rim;
      const red = backdrop[transmission] * (1 - absorption) + (24 + color * 205) * shade * absorption;
      const green = backdrop[transmission + 1] * (1 - absorption) + (212 - color * 162) * shade * absorption;
      const blue = backdrop[transmission + 2] * (1 - absorption) + (156 + color * 14) * shade * absorption;
      data[pixel] += coverage * (red + reflectionLight - data[pixel]);
      data[pixel + 1] += coverage * (green + reflectionLight - data[pixel + 1]);
      data[pixel + 2] += coverage * (blue + reflectionLight - data[pixel + 2]);
    }
  }
  context.putImageData(pixels, 0, 0);
}

let previous;
let lastReport = 0;
document.addEventListener("visibilitychange", () => {
  previous = undefined;
  intervals.length = 0;
});

function frame(now) {
  const elapsed = previous === undefined ? 1000 / 60 : now - previous;
  previous = now;
  intervals.push(elapsed);
  if (intervals.length > 120) intervals.shift();
  if (now - lastReport >= 500 && intervals.length) {
    const sorted = [...intervals].sort((first, second) => first - second);
    const mean = intervals.reduce((sum, value) => sum + value, 0) / intervals.length;
    meter.value = `${canvas.width}×${canvas.height} · ${Math.round(1000 / mean)} FPS · p95 ${sorted[Math.ceil(sorted.length * 0.95) - 1].toFixed(1)} ms`;
    lastReport = now;
  }
  const duration = Math.min(2, elapsed / (1000 / 60));
  const subdivisions = Math.max(1, Math.ceil(duration));
  for (let pass = 0; pass < subdivisions; pass++) simulate(duration / subdivisions);
  render();
  requestAnimationFrame(frame);
}

reset();
requestAnimationFrame(frame);
