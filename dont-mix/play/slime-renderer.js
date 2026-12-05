function createSlimeRenderer(canvas, width, height, fieldScale) {
  const display = canvas.cloneNode();
  const gl = display.getContext("webgl2", { alpha: false, antialias: false });
  if (!gl) return null;
  const fieldWidth = width * fieldScale;
  const fieldHeight = height * fieldScale;

  const vertexSource = `#version 300 es
    out vec2 uv;
    void main() {
      vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
      uv = vec2(corner.x, 1.0 - corner.y);
      gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
    }`;
  const fragmentSource = `#version 300 es
    precision highp float;
    uniform highp sampler2D fields;
    uniform float fieldScale;
    in vec2 uv;
    out vec4 pixel;

    vec3 fieldAt(vec2 point) {
      vec2 limit = vec2(textureSize(fields, 0)) - 2.0;
      vec2 bounded = clamp(point * fieldScale, vec2(0.0), limit);
      ivec2 cell = ivec2(bounded);
      vec2 offset = fract(bounded);
      vec3 top = mix(texelFetch(fields, cell, 0).rgb,
                     texelFetch(fields, cell + ivec2(1, 0), 0).rgb, offset.x);
      vec3 bottom = mix(texelFetch(fields, cell + ivec2(0, 1), 0).rgb,
                        texelFetch(fields, cell + ivec2(1, 1), 0).rgb, offset.x);
      return mix(top, bottom, offset.y);
    }

    vec3 backdrop(vec2 point) {
      float shade = 0.12 + max(0.0, 0.06 - length(point - vec2(48, 80)) * 0.0007);
      float grain = fract(sin(dot(floor(point * 4.0), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      return vec3(shade) + vec3(0, 0, 0.031) + grain * 0.018;
    }

    void main() {
      vec2 point = uv * vec2(textureSize(fields, 0)) / fieldScale;
      vec3 local = fieldAt(point);
      float level = local.b;
      float edge = max(fwidth(level), 0.002);
      float coverage = smoothstep(0.24 - edge, 0.24 + edge, level);
      vec3 background = backdrop(point);
      if (coverage <= 0.0) {
        pixel = vec4(background, 1.0);
        return;
      }

      vec2 gradient = (0.95 / (1.0 + 0.22 * level)) * vec2(
        fieldAt(point + vec2(1.5, 0)).b - fieldAt(point - vec2(1.5, 0)).b,
        fieldAt(point + vec2(0, 1.5)).b - fieldAt(point - vec2(0, 1.5)).b
      );
      vec3 normal = normalize(vec3(gradient, 1.0));
      float light = max(0.0, dot(normal, vec3(0.37, 0.55, 0.75)));
      float primary = max(0.0, dot(normal, vec3(0.16, 0.38, 0.91)));
      float secondary = max(0.0, dot(normal, vec3(-0.49, -0.22, 0.84)));
      float rim = pow(1.0 - normal.z, 3.0);
      float color = clamp(local.g / max(local.r, 0.001), 0.0, 1.0);
      vec3 dye = mix(vec3(0.09, 0.83, 0.61), vec3(0.90, 0.20, 0.67), color);
      float opacity = 1.0 - exp(-level * 1.2);
      vec3 transmission = backdrop(point - gradient * 3.0) * mix(vec3(0.76), dye * 1.5, 0.35);
      vec3 glass = mix(transmission, dye * (0.25 + 0.66 * light), opacity);
      vec3 highlights = vec3(0.96, 1.0, 0.97) * (0.48 * pow(primary, 88.0) + 0.035 * pow(primary, 12.0))
                      + vec3(0.64, 0.75, 1.0) * (0.10 * pow(secondary, 46.0) + 0.18 * rim);
      pixel = vec4(mix(background, glass + highlights, coverage), 1.0);
    }`;

  const program = gl.createProgram();
  const shaders = [
    [gl.VERTEX_SHADER, vertexSource],
    [gl.FRAGMENT_SHADER, fragmentSource]
  ].map(([type, source]) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    return shader;
  });
  gl.linkProgram(program);
  shaders.forEach(shader => gl.deleteShader(shader));
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn("High-resolution slime renderer unavailable", gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  gl.uniform1f(gl.getUniformLocation(program, "fieldScale"), fieldScale);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, fieldWidth, fieldHeight);
  const cells = new Float32Array(fieldWidth * fieldHeight * 4);
  canvas.replaceWith(display);

  function resize() {
    const scale = window.devicePixelRatio || 1;
    const portrait = display.clientHeight > display.clientWidth;
    const nativeWidth = Math.round(window.screen.width * scale);
    const nativeHeight = Math.round(window.screen.height * scale);
    // Safari toolbars can shrink the viewport without changing the panel resolution.
    const fullResolution = portrait && nativeWidth === 1170 && nativeHeight === 2532;
    const targetWidth = fullResolution ? nativeWidth : Math.max(1, Math.min(1200, Math.round(display.clientWidth * scale)));
    const targetHeight = fullResolution ? nativeHeight : Math.max(1, Math.min(2600, Math.round(display.clientHeight * scale)));
    if (display.width !== targetWidth || display.height !== targetHeight) {
      display.width = targetWidth;
      display.height = targetHeight;
      gl.viewport(0, 0, targetWidth, targetHeight);
    }
  }

  function draw(density, pigment, surface) {
    resize();
    for (let index = 0; index < density.length; index++) {
      cells[index * 4] = density[index];
      cells[index * 4 + 1] = pigment[index];
      cells[index * 4 + 2] = surface[index];
    }
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, fieldWidth, fieldHeight, gl.RGBA, gl.FLOAT, cells);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  return { canvas: display, draw };
}
