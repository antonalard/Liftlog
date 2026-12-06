function splat(field, x, y, radius, strength, red, yellow) {
  const { width, height, scale, cells } = field;
  const left = Math.max(0, Math.ceil((x - radius) * scale));
  const right = Math.min(width - 1, Math.floor((x + radius) * scale));
  const top = Math.max(0, Math.ceil((y - radius) * scale));
  const bottom = Math.min(height - 1, Math.floor((y + radius) * scale));
  const inverseRadiusSquared = 1 / (radius * radius);
  for (let row = top; row <= bottom; row++) {
    const dy = row / scale - y;
    for (let col = left; col <= right; col++) {
      const dx = col / scale - x;
      const remaining = 1 - (dx * dx + dy * dy) * inverseRadiusSquared;
      if (remaining <= 0) continue;
      const i = (row * width + col) * 4;
      const mass = strength * remaining ** 3;
      cells[i] += mass;
      cells[i + 1] += mass * red;
      cells[i + 2] += mass * yellow;
      cells[i + 3] += strength * remaining ** 2;
    }
  }
}

function makeField(field, simulation) {
  field.cells.fill(0);
  const { particles, links } = simulation;
  for (const p of particles) splat(field, p.x, p.y, 4.65, 1, p.red, p.yellow);
  for (const { i, j } of links.values()) {
    const a = particles[i];
    const b = particles[j];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length <= 3.8) continue;
    const radius = Math.max(0.65, 2.1 - (length - 4) * 0.28);
    for (let distance = 1.5; distance < length - 0.6; distance += 1.35) {
      const t = distance / length;
      splat(field, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, radius, 0.64,
        a.red + (b.red - a.red) * t, a.yellow + (b.yellow - a.yellow) * t);
    }
  }
}

const SLIME_VERTEX = `#version 300 es
  out vec2 uv;
  void main() {
    vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    uv = vec2(corner.x, 1.0 - corner.y);
    gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
  }`;

const SLIME_FRAGMENT = `#version 300 es
  precision highp float;
  uniform highp sampler2D field;
  uniform vec2 worldSize;
  uniform int surface;
  uniform vec3 ambientLight;
  uniform vec3 keyLight;
  uniform vec3 fillLight;
  uniform vec3 backlight;
  uniform float shadowStrength;
  in vec2 uv;
  out vec4 pixel;

  vec4 lookup(vec2 p) {
    return texture(field, p / worldSize + 0.5 / vec2(textureSize(field, 0)));
  }

  vec3 substrate(vec2 p) {
    p -= (worldSize - vec2(100.0, 216.0)) * 0.5;
    float grain = sin(p.x * 2.41 + sin(p.y * 1.61)) * sin(p.y * 2.13 - p.x * 1.18);
    float seams = smoothstep(0.475, 0.493, abs(fract((p.y + 0.45 * p.x) / 22.0) - 0.5));
    float falloff = exp(-dot((p - vec2(37.0, 75.0)) / 106.0, (p - vec2(37.0, 75.0)) / 106.0));
    if (surface == 1) {
      return vec3(0.47 + 0.17 * falloff + 0.009 * grain);
    }
    if (surface == 2) {
      float fibers = sin(p.y * 3.25 + 0.6 * sin(p.x * 2.45));
      return vec3(0.010, 0.012, 0.016) + 0.018 * falloff + 0.002 * fibers;
    }
    if (surface == 3) {
      vec2 offset = (p - vec2(50.0, 109.0)) / vec2(48.0, 100.0);
      float illumination = exp(-dot(offset, offset) * 1.85);
      return vec3(0.14, 0.21, 0.26) + illumination * vec3(0.36, 0.42, 0.44) + 0.004 * grain;
    }
    if (surface == 4) {
      float fiber = p.x + 1.25 * sin(p.y * 0.092) + 0.6 * sin(p.y * 0.21 + p.x * 0.15);
      float bands = sin(fiber * 1.10) * 0.54 + sin(fiber * 2.41) * 0.29 + sin(fiber * 0.38) * 0.17;
      return vec3(0.19, 0.081, 0.032) + (0.045 * bands + 0.060 * falloff) * vec3(1.0, 0.66, 0.40);
    }
    if (surface == 5) {
      vec2 cell = fract(p / 10.0);
      vec2 grid = smoothstep(vec2(0.476), vec2(0.493), abs(cell - 0.5));
      return vec3(0.27 + 0.13 * falloff - 0.11 * max(grid.x, grid.y));
    }
    return vec3(0.022, 0.031, 0.041) + (0.035 * falloff + 0.0035 * grain - 0.007 * seams);
  }

  float heightAt(vec2 p) {
    return 2.75 * log(1.0 + lookup(p).a);
  }

  float boxLight(vec3 ray, vec3 center, vec2 extent) {
    vec3 horizontal = normalize(cross(vec3(0, 1, 0), center));
    vec3 vertical = cross(center, horizontal);
    vec2 edge = abs(vec2(dot(ray, horizontal), dot(ray, vertical)));
    vec2 lit = 1.0 - smoothstep(extent * 0.87, extent * 1.06, edge);
    return lit.x * lit.y * smoothstep(0.4, 0.75, dot(ray, center));
  }

  void main() {
    vec2 p = uv * worldSize;
    vec4 raw = lookup(p);
    float aa = max(fwidth(raw.r) * 0.74, 0.007);
    float mask = smoothstep(0.28 - aa, 0.28 + aa, raw.r);
    vec3 table = substrate(p);
    float shadow = 1.0 - exp(-0.88 * lookup(p - vec2(0.95, 1.65)).r);
    vec3 background = table * (1.0 - shadowStrength * shadow);
    if (mask <= 0.0) {
      pixel = vec4(pow(max(background, vec3(0.0)), vec3(1.0 / 2.2)), 1.0);
      return;
    }

    vec2 slope = 0.52 * vec2(heightAt(p + vec2(1.05, 0.0)) - heightAt(p - vec2(1.05, 0.0)),
                             heightAt(p + vec2(0.0, 1.05)) - heightAt(p - vec2(0.0, 1.05)));
    vec3 normal = normalize(vec3(-slope, 1.0));
    vec3 ray = reflect(vec3(0.0, 0.0, -1.0), normal);
    float fresnel = 0.032 + 0.968 * pow(1.0 - normal.z, 5.0);
    float key = boxLight(ray, normalize(vec3(-0.48, -0.43, 0.76)), vec2(0.26, 0.13));
    float fill = boxLight(ray, normalize(vec3(0.44, 0.29, 0.85)), vec2(0.06, 0.31));
    vec3 reflected = fresnel * (ambientLight + key * keyLight + fill * fillLight);

    vec2 ry = max(raw.gb / max(raw.r, 0.001), vec2(0.0));
    vec3 pigment = vec3(ry, max(0.0, 1.0 - ry.x - ry.y));
    pigment /= max(dot(pigment, vec3(1.0)), 0.001);
    // Three-band absorption tuned for an artist's red/yellow/blue palette.
    vec3 absorption = pigment.r * vec3(0.08, 3.9, 3.2)
                    + pigment.g * vec3(0.13, 0.15, 5.6)
                    + pigment.b * vec3(4.5, 1.65, 0.12);
    vec3 dye = exp(-absorption);
    float thickness = 1.05 * log(1.0 + raw.a);
    vec3 transmitted = substrate(p - 3.4 * thickness * normal.xy) * exp(-(0.22 + absorption * 0.48) * thickness);
    vec3 throughLight = backlight * exp(-(0.40 + absorption * 0.8) * thickness);
    float diffuse = 0.65 + 0.35 * max(0.0, dot(normal, normalize(vec3(-0.3, -0.55, 0.78))));
    vec3 scatter = dye * diffuse * (1.0 - exp(-thickness * 0.86)) * 0.84;
    vec3 material = (transmitted + throughLight + scatter) * (1.0 - fresnel) + reflected;
    pixel = vec4(pow(clamp(mix(background, material, mask), 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
  }`;

function createLabRenderer(canvas, studio = BASE_STUDIO) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false });
  if (!gl) throw new Error("WebGL 2 is unavailable.");
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, SLIME_VERTEX], [gl.FRAGMENT_SHADER, SLIME_FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const worldUniform = gl.getUniformLocation(program, "worldSize");
  const lightingUniforms = {
    surface: gl.getUniformLocation(program, "surface"),
    ambient: gl.getUniformLocation(program, "ambientLight"),
    key: gl.getUniformLocation(program, "keyLight"),
    fill: gl.getUniformLocation(program, "fillLight"),
    backlight: gl.getUniformLocation(program, "backlight"),
    shadow: gl.getUniformLocation(program, "shadowStrength")
  };
  let activeStudio;
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  let field;
  let activeWorld;

  return function draw(simulation, quality, selectedStudio = studio) {
    const { world } = simulation;
    if (activeWorld !== world) {
      activeWorld = world;
      const scale = Math.min(2.4, Math.sqrt(256000 / (world.width * world.height)));
      const width = Math.ceil(world.width * scale);
      const height = Math.ceil(world.height * scale);
      field = { width, height, scale, cells: new Float32Array(width * height * 4) };
      gl.uniform2f(worldUniform, world.width, world.height);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.FLOAT, null);
    }
    if (activeStudio !== selectedStudio) {
      activeStudio = selectedStudio;
      gl.uniform1i(lightingUniforms.surface, selectedStudio.surface);
      gl.uniform3fv(lightingUniforms.ambient, selectedStudio.ambient);
      gl.uniform3fv(lightingUniforms.key, selectedStudio.key);
      gl.uniform3fv(lightingUniforms.fill, selectedStudio.fill);
      gl.uniform3fv(lightingUniforms.backlight, selectedStudio.backlight);
      gl.uniform1f(lightingUniforms.shadow, selectedStudio.shadow);
    }
    const dpr = devicePixelRatio || 1;
    const width = canvas.clientWidth * dpr;
    const height = canvas.clientHeight * dpr;
    const scale = Math.min(quality, Math.sqrt(3200000 / Math.max(1, width * height)),
      4096 / Math.max(1, width, height));
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));
    if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
      canvas.width = targetWidth;
      canvas.height = targetHeight;
    }
    gl.viewport(0, 0, targetWidth, targetHeight);
    makeField(field, simulation);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, field.width, field.height, gl.RGBA, gl.FLOAT, field.cells);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
