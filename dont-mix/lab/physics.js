// The simulation is planar. Thickness, lighting and refraction are reconstructed by the renderer.
const WORLD = { width: 100, height: 216 };
const MAX_PARTICLES = 560;
const NEIGHBOR_RADIUS = 5.2;
const SPACING = 2.45;
const STEP = 1 / 120;
const MATERIALS = {
  2: { name: "Elastic gel", spring: 0.21, pressure: 0.12, viscosity: 0.025, plastic: false },
  3: { name: "Viscous paint", spring: 0, pressure: 0.20, viscosity: 0.15, plastic: false },
  4: { name: "Viscoelastic slime", spring: 0.115, pressure: 0.17, viscosity: 0.075, plastic: true }
};

function clamp(value, lower, upper) {
  return Math.min(upper, Math.max(lower, value));
}

class SlimeSimulation {
  constructor(material, world = WORLD) {
    this.material = material;
    this.particles = [];
    this.links = new Map();
    this.pointers = new Map();
    this.resize(world);
    this.next = new Int32Array(MAX_PARTICLES);
    this.density = new Float32Array(MAX_PARTICLES);
    this.nearDensity = new Float32Array(MAX_PARTICLES);
    this.shiftX = new Float32Array(MAX_PARTICLES);
    this.shiftY = new Float32Array(MAX_PARTICLES);
    this.degree = new Uint8Array(MAX_PARTICLES);
    this.reset();
  }

  resize(world) {
    const previous = this.world ?? world;
    this.world = world;
    this.columns = Math.ceil(world.width / NEIGHBOR_RADIUS);
    this.rows = Math.ceil(world.height / NEIGHBOR_RADIUS);
    this.head = new Int32Array(this.columns * this.rows);
    this.pointers.clear();
    const offsetX = (world.width - previous.width) * 0.5;
    const offsetY = (world.height - previous.height) * 0.5;
    for (const particle of this.particles) {
      particle.x += offsetX;
      particle.y += offsetY;
      this.keepInside(particle);
    }
  }

  setMaterial(material) {
    this.material = material;
    if (!material.spring) this.links.clear();
  }

  reset() {
    this.particles.length = 0;
    this.links.clear();
    this.pointers.clear();
    const cx = this.world.width * 0.5;
    const cy = this.world.height * 0.5;
    this.addPigment(0, cx - 21, cy - 38, 13);
    this.addPigment(1, cx + 19, cy - 4, 13);
    this.addPigment(2, cx - 16, cy + 36, 13);
  }

  addPigment(color, x, y, radius = 7) {
    const spacing = SPACING;
    const points = [];
    for (let ring = 0; ring <= Math.floor(radius / spacing); ring++) {
      const count = ring === 0 ? 1 : Math.round(2 * Math.PI * ring);
      for (let i = 0; i < count; i++) {
        const angle = (i / count + ring * 0.381966) * 2 * Math.PI;
        const distance = ring * spacing * (1 + 0.034 * Math.sin(angle * 3 + color));
        points.push([x + Math.cos(angle) * distance, y + Math.sin(angle) * distance]);
      }
    }
    if (this.particles.length + points.length > MAX_PARTICLES) return false;
    const first = this.particles.length;
    for (const [px, py] of points) {
      const particle = { x: px, y: py, ox: px, oy: py, vx: 0, vy: 0, red: Number(color === 0), yellow: Number(color === 1) };
      const index = this.particles.length;
      if (this.material.spring) {
        for (let j = first; j < index; j++) {
          const other = this.particles[j];
          const rest = Math.hypot(px - other.x, py - other.y);
          if (rest < 3.25) this.links.set(j * MAX_PARTICLES + index, { i: j, j: index, rest });
        }
      }
      this.particles.push(particle);
    }
    return true;
  }

  pointerDown(id, x, y) {
    const held = [];
    for (const particle of this.particles) {
      const dx = particle.x - x;
      const dy = particle.y - y;
      if (dx * dx + dy * dy < 19) held.push({ particle, dx, dy });
    }
    this.pointers.set(id, { x, y, held });
  }

  pointerMove(id, x, y) {
    const pointer = this.pointers.get(id);
    if (pointer) Object.assign(pointer, { x, y });
  }

  pointerUp(id) {
    this.pointers.delete(id);
  }

  forEachNeighbor(visit) {
    const { particles, columns, rows, head, next } = this;
    head.fill(-1);
    for (let i = 0; i < particles.length; i++) {
      const { x, y } = particles[i];
      const cell = Math.floor(y / NEIGHBOR_RADIUS) * columns + Math.floor(x / NEIGHBOR_RADIUS);
      next[i] = head[cell];
      head[cell] = i;
    }
    for (let i = 0; i < particles.length; i++) {
      const a = particles[i];
      const cx = Math.floor(a.x / NEIGHBOR_RADIUS);
      const cy = Math.floor(a.y / NEIGHBOR_RADIUS);
      for (let y = Math.max(0, cy - 1); y <= Math.min(rows - 1, cy + 1); y++) {
        for (let x = Math.max(0, cx - 1); x <= Math.min(columns - 1, cx + 1); x++) {
          for (let j = head[y * columns + x]; j > i; j = next[j]) {
            const b = particles[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const distanceSquared = dx * dx + dy * dy;
            if (distanceSquared >= NEIGHBOR_RADIUS ** 2) continue;
            const distance = Math.sqrt(distanceSquared);
            visit(i, j, a, b, dx, dy, distance, 1 - distance / NEIGHBOR_RADIUS);
          }
        }
      }
    }
  }

  keepInside(particle) {
    particle.x = clamp(particle.x, 3, this.world.width - 3);
    particle.y = clamp(particle.y, 3, this.world.height - 3);
  }

  step() {
    const { particles, material, links, density, nearDensity, shiftX, shiftY, degree } = this;
    for (const particle of particles) {
      particle.ox = particle.x;
      particle.oy = particle.y;
      particle.x += clamp(particle.vx * STEP, -1.9, 1.9);
      particle.y += clamp(particle.vy * STEP, -1.9, 1.9);
    }
    for (const { x, y, held } of this.pointers.values()) {
      for (const { particle, dx, dy } of held) {
        particle.x += clamp((x + dx - particle.x) * 0.23, -2.5, 2.5);
        particle.y += clamp((y + dy - particle.y) * 0.23, -2.5, 2.5);
      }
      if (held.length === 0) {
        for (const particle of particles) {
          const dx = particle.x - x;
          const dy = particle.y - y;
          const distance = Math.hypot(dx, dy);
          const spread = 0.32 * Math.max(0, 1 - distance / 9);
          particle.x += spread * dx;
          particle.y += spread * dy;
        }
      }
    }
    for (const particle of particles) this.keepInside(particle);

    degree.fill(0);
    for (const [key, link] of links) {
      const a = particles[link.i];
      const b = particles[link.j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distance = Math.hypot(dx, dy);
      const extension = distance - link.rest;
      if (distance > Math.min(8.5, link.rest * (material.plastic ? 2.35 : 1.95))) {
        links.delete(key);
        continue;
      }
      if (material.plastic && Math.abs(extension) > link.rest * 0.20) {
        link.rest = clamp(link.rest + extension * 0.045, 1.8, 4.1);
      }
      const correction = clamp(extension, -0.55, 1.7) * material.spring / Math.max(distance, 0.001);
      a.x += dx * correction;
      a.y += dy * correction;
      b.x -= dx * correction;
      b.y -= dy * correction;
      degree[link.i]++;
      degree[link.j]++;
    }
    for (const particle of particles) this.keepInside(particle);

    // Two density scales produce inward cohesion at the free surface and short-range separation.
    for (let iteration = 0; iteration < 2; iteration++) {
      density.fill(0);
      nearDensity.fill(0);
      this.forEachNeighbor((i, j, a, b, dx, dy, distance, weight) => {
        const value = weight * weight;
        density[i] += value;
        density[j] += value;
        nearDensity[i] += value * weight;
        nearDensity[j] += value * weight;
      });
      shiftX.fill(0);
      shiftY.fill(0);
      this.forEachNeighbor((i, j, a, b, dx, dy, distance, weight) => {
        const pressure = material.pressure * (density[i] + density[j] - 4.8);
        const near = 0.135 * (nearDensity[i] + nearDensity[j]);
        const shift = clamp(weight * (pressure + near * weight), -0.15, 0.34);
        const sx = distance > 0.0001 ? dx * shift / distance : shift;
        const sy = distance > 0.0001 ? dy * shift / distance : 0;
        shiftX[i] -= sx;
        shiftY[i] -= sy;
        shiftX[j] += sx;
        shiftY[j] += sy;
      });
      for (let i = 0; i < particles.length; i++) {
        particles[i].x += clamp(shiftX[i], -0.8, 0.8);
        particles[i].y += clamp(shiftY[i], -0.8, 0.8);
        this.keepInside(particles[i]);
      }
    }

    for (const particle of particles) {
      particle.vx = (particle.x - particle.ox) * 0.93 / STEP;
      particle.vy = (particle.y - particle.oy) * 0.93 / STEP;
    }
    this.forEachNeighbor((i, j, a, b, dx, dy, distance, weight) => {
      const flow = material.viscosity * weight * weight;
      const vx = (b.vx - a.vx) * flow;
      const vy = (b.vy - a.vy) * flow;
      a.vx += vx;
      a.vy += vy;
      b.vx -= vx;
      b.vy -= vy;

      // Each exchange moves equal pigment mass from one particle to the other.
      const exchange = 0.017 * weight * weight;
      const red = (b.red - a.red) * exchange;
      const yellow = (b.yellow - a.yellow) * exchange;
      a.red += red;
      b.red -= red;
      a.yellow += yellow;
      b.yellow -= yellow;
      if (material.plastic && distance < 2.9 && degree[i] < 6 && degree[j] < 6) {
        const key = i * MAX_PARTICLES + j;
        if (!links.has(key)) {
          links.set(key, { i, j, rest: Math.max(2.2, distance) });
          degree[i]++;
          degree[j]++;
        }
      }
    });
  }
}
