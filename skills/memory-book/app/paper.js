/*
  Paper: the shared look of these scenes. A painted tile on a sheet of paper.

  Every scene is one fragment shader that paints the picture in stage pixels
  (1200 × 900, y down) into a buffer. A second pass, the same for all scenes,
  turns it into a painting: a soft miniature focus, halation around the lights,
  a faint veil of the picture's own glow, a grade with ink-blue blacks and
  cream whites, grain, and the edge where the paint thins out into the tooth
  of the paper.

  Colours are written in OKLCH and compiled into the shader as constants.
*/
import { W, H } from "./lib.js"

/* ---------------- colour ---------------- */
export function oklch(L, C, h) {
  const hr = (h * Math.PI) / 180, a = C * Math.cos(hr), b = C * Math.sin(hr)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  const lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
  return lin.map((v) => { v = Math.min(1, Math.max(0, v)); return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055 })
}
/* { name: [L, C, H] } → GLSL constants, sRGB triples and CSS strings */
export function palette(defs) {
  const rgb = {}
  let glsl = ""
  for (const [k, v] of Object.entries(defs)) {
    rgb[k] = oklch(v[0], v[1], v[2])
    glsl += `const vec3 ${k} = vec3(${rgb[k].map((n) => n.toFixed(4)).join(", ")});\n`
  }
  return { glsl, rgb, css: (k, a = 1) => `oklch(${defs[k][0]} ${defs[k][1]} ${defs[k][2]} / ${a})` }
}

/* ---------------- GLSL ---------------- */
const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`

const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform vec2 uRes;
uniform float uTime;
uniform vec4 uTile;   // centre x, y, half width, half height (stage px)
uniform float uRadius, uRough;
out vec4 outColor;
#define W 1200.0
#define H 900.0
#define PI 3.14159265
#define TAU 6.2831853
vec2 stagePx() { return vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) * (W / uRes.x); }

float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + vec2(17.1, 9.3); a *= 0.5; } return s; }
float fbm3(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 3; i++) { s += a * vnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + vec2(17.1, 9.3); a *= 0.5; } return s / 0.875; }
float sat(float x) { return clamp(x, 0.0, 1.0); }
float remap(float a, float b, float x) { return sat((x - a) / (b - a)); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float sdBox(vec2 p, vec2 b) { vec2 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
float sdRound(vec2 p, vec2 b, float r) { return sdBox(p, b - r) - r; }
float sdSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * sat(dot(pa, ba) / dot(ba, ba))); }
float smin(float a, float b, float k) { float h = sat(0.5 + 0.5 * (b - a) / k); return mix(b, a, h) - k * h * (1.0 - h); }
// one painted light: what faces the sun is warm, what turns away or lies in
// a cast shadow falls into the same cool shade
vec3 paintLight(vec3 albedo, float lit, vec3 sunCol, vec3 shadeCol) { return albedo * mix(shadeCol, sunCol, sat(lit)); }
// the tooth of the paper, 0..1
float tooth(vec2 p) { return vnoise(p * 0.95) * 0.55 + vnoise(p * 2.6 + 9.0) * 0.45; }
// the tile: a rounded sheet of paint whose edge wanders
float tileSdf(vec2 p) {
  vec2 q = abs(p - uTile.xy) - (uTile.zw - uRadius);
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius;
  d += ((vnoise(p * 0.0075) - 0.5) * 46.0 + (vnoise(p * 0.021 + 31.0) - 0.5) * 16.0 + (vnoise(p * 0.07 + 7.0) - 0.5) * 3.0) * uRough;
  return d;
}
`

const POST = `
uniform sampler2D uScene;
uniform vec3 uBG, uBlack, uWhite;
uniform float uFade, uTooth, uPool;
uniform vec2 uFocus;  // centre y and half height of the sharp band (stage px)
uniform float uBlur, uBloom, uBloomAt, uBloomSize, uVeil, uGrain, uVig, uSat, uSeed;

void main() {
  vec2 p = stagePx();
  float k = uRes.x / W;
  float th = tooth(p);
  vec3 paper = uBG * (1.0 - (th - 0.5) * uTooth);
  float sdf = tileSdf(p);
  if (sdf > uFade * 0.6) { outColor = vec4(paper, 1.0); return; }

  vec2 uv = gl_FragCoord.xy / uRes, px = 1.0 / uRes;
  vec3 c = texture(uScene, uv).rgb;
  float spin = hash12(gl_FragCoord.xy) * TAU;

  // miniature focus: a sharp band, soft above and below
  float blur = smoothstep(uFocus.y, uFocus.y * 2.4 + 1.0, abs(p.y - uFocus.x)) * uBlur * k;
  if (blur > 0.3) {
    vec3 acc = c;
    for (int i = 1; i < 16; i++) {
      float fi = float(i), a = fi * 2.39996 + spin;
      acc += texture(uScene, uv + vec2(cos(a), sin(a)) * sqrt(fi / 15.0) * blur * px).rgb;
    }
    c = acc / 16.0;
  }
  // halation and a mist filter: lights spread a little, the picture veils itself
  vec3 bloom = vec3(0.0), veil = vec3(0.0);
  for (int i = 1; i < 13; i++) {
    float fi = float(i), a = fi * 2.39996 + spin;
    vec3 s = texture(uScene, uv + vec2(cos(a), sin(a)) * sqrt(fi / 12.0) * px * uBloomSize * k).rgb;
    bloom += max(s - uBloomAt, 0.0);
    veil += s;
  }
  c = mix(c, veil / 12.0, uVeil);
  c += bloom / 12.0 * vec3(1.0, 0.94, 0.86) * uBloom;

  // grade
  float l0 = dot(c, vec3(0.3, 0.59, 0.11));
  c = clamp(mix(vec3(l0), c, uSat), 0.0, 1.0);
  c = mix(uBlack, uWhite, c);
  vec2 v = (p - uTile.xy) / uTile.zw;
  c *= 1.0 - dot(v, v) * uVig;
  float lum = dot(c, vec3(0.3, 0.59, 0.11));
  float g = hash12(gl_FragCoord.xy + uSeed) + hash12(gl_FragCoord.xy * 1.37 - uSeed) - 1.0;
  c += g * mix(uGrain * 1.6, uGrain, lum);
  // the paint sits in the tooth of the paper
  c *= 1.0 - (th - 0.5) * uTooth * 1.6;

  // the edge: paint thins out, breaks up in the grain, pools a little before it ends
  float a = smoothstep(uFade * 0.35, -uFade, sdf + (th - 0.5) * uFade * 0.22);
  float pool = smoothstep(0.0, 0.45, a) * smoothstep(0.95, 0.5, a);
  c *= 1.0 - pool * uPool;
  c = mix(paper, c, a * a * (3.0 - 2.0 * a));
  outColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`

const POST_DEFAULTS = {
  bg: oklch(0.972, 0.008, 85), black: oklch(0.2, 0.035, 265), white: oklch(0.995, 0.012, 95),
  fade: 58, tooth: 0.045, pool: 0.05, rough: 1,
  focus: [450, 900], blur: 0, bloom: 0.9, bloomAt: 0.74, bloomSize: 26, veil: 0.1, grain: 0.03, vig: 0.1, sat: 1.12,
}

function compile(gl, type, src) {
  const s = gl.createShader(type)
  gl.shaderSource(s, src); gl.compileShader(s)
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s)
    const line = Number((log.match(/\d+:(\d+)/) || [])[1])
    const ctx = src.split("\n").slice(Math.max(0, line - 4), line + 2).join("\n")
    throw new Error("shader: " + log + "\n" + ctx)
  }
  return s
}
function link(gl, frag) {
  const p = gl.createProgram()
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, VERT)); gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, frag))
  gl.bindAttribLocation(p, 0, "aPos"); gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("link: " + gl.getProgramInfoLog(p))
  const loc = new Map()
  const at = (n) => { if (!loc.has(n)) loc.set(n, gl.getUniformLocation(p, n)); return loc.get(n) }
  /* number → float, [a, b(, c, d)] → vec, { v1|v2|v3|v4: Float32Array } → array, { i: n } → int */
  const set = (n, v) => {
    const l = at(n)
    if (l == null || v == null) return
    if (typeof v === "number") gl.uniform1f(l, v)
    else if (typeof v === "boolean") gl.uniform1f(l, v ? 1 : 0)
    else if (v.v1) gl.uniform1fv(l, v.v1)
    else if (v.v2) gl.uniform2fv(l, v.v2)
    else if (v.v3) gl.uniform3fv(l, v.v3)
    else if (v.v4) gl.uniform4fv(l, v.v4)
    else if (v.i != null) gl.uniform1i(l, v.i)
    else if (v.length === 2) gl.uniform2f(l, v[0], v[1])
    else if (v.length === 3) gl.uniform3f(l, v[0], v[1], v[2])
    else if (v.length === 4) gl.uniform4f(l, v[0], v[1], v[2], v[3])
  }
  return { p, set }
}

/*
  createPaper(canvas, {
    scene:  GLSL that defines `vec3 scene(vec2 p)` (p in stage px) and its own uniforms,
    tile:   { x, y, w, h, r }   the painted area on the stage,
    layers: { uName: canvas }   2D canvases the shader samples (premultiplied, uv = p / vec2(W, H)),
    post:   overrides of POST_DEFAULTS,
  })
  → { render(uniforms), layer(name).dirty = true, field(name, w, h, channels), post, gl }
*/
export function createPaper(canvas, { scene, tile, layers = {}, post = {} }) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: "high-performance" })
  if (!gl) throw new Error("WebGL 2 is not available")
  gl.getExtension("EXT_color_buffer_float"); gl.getExtension("OES_texture_float_linear")
  const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1))
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr)

  const quad = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, quad)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

  const sceneProg = link(gl, HEAD + scene + `
void main() {
  vec2 p = stagePx();
  if (tileSdf(p) > 40.0) { outColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  outColor = vec4(clamp(scene(p), 0.0, 1.0), 1.0);
}`)
  const postProg = link(gl, HEAD + POST)

  const tex = (filter = gl.LINEAR) => {
    const t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return t
  }
  const target = tex()
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
  const fbo = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)

  // unit 0 is the scene buffer; layers and fields follow
  const units = []
  const add = (name, entry) => { entry.name = name; entry.unit = units.length + 1; units.push(entry); return entry }
  for (const [name, cv] of Object.entries(layers)) add(name, { kind: "canvas", canvas: cv, tex: tex(), dirty: true })

  const FORMATS = { 1: [gl.R16F, gl.RED], 2: [gl.RG16F, gl.RG], 4: [gl.RGBA16F, gl.RGBA] }
  /* a float field the shader samples with bilinear filtering: write into .data, then set .dirty */
  function field(name, w, h, channels = 1, { nearest = false } = {}) {
    return add(name, { kind: "field", w, h, channels, data: new Float32Array(w * h * channels), tex: tex(nearest ? gl.NEAREST : gl.LINEAR), dirty: true })
  }
  const P = { ...POST_DEFAULTS, ...post }

  function render(u = {}) {
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    for (const e of units) {
      gl.activeTexture(gl.TEXTURE0 + e.unit); gl.bindTexture(gl.TEXTURE_2D, e.tex)
      if (!e.dirty) continue
      if (e.kind === "canvas") {
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, e.canvas)
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
      } else {
        const [internal, format] = FORMATS[e.channels]
        gl.texImage2D(gl.TEXTURE_2D, 0, internal, e.w, e.h, 0, format, gl.FLOAT, e.data)
      }
      e.dirty = false
    }
    const res = [canvas.width, canvas.height]
    const tl = [tile.x + tile.w / 2, tile.y + tile.h / 2, tile.w / 2, tile.h / 2]
    const time = u.uTime ?? 0

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.viewport(0, 0, res[0], res[1])
    gl.useProgram(sceneProg.p)
    sceneProg.set("uRes", res); sceneProg.set("uTile", tl); sceneProg.set("uRadius", tile.r); sceneProg.set("uRough", P.rough)
    for (const e of units) sceneProg.set(e.name, { i: e.unit })
    for (const k in u) sceneProg.set(k, u[k])
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.useProgram(postProg.p)
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, target)
    const s = postProg.set
    s("uScene", { i: 0 }); s("uRes", res); s("uTime", time); s("uTile", tl); s("uRadius", tile.r); s("uRough", P.rough)
    s("uBG", P.bg); s("uBlack", P.black); s("uWhite", P.white); s("uFade", P.fade); s("uTooth", P.tooth); s("uPool", P.pool)
    s("uFocus", P.focus); s("uBlur", P.blur); s("uBloom", P.bloom); s("uBloomAt", P.bloomAt); s("uBloomSize", P.bloomSize)
    s("uVeil", P.veil); s("uGrain", P.grain); s("uVig", P.vig); s("uSat", P.sat)
    s("uSeed", Math.floor(time * 12) * 17.3)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  return { gl, render, field, post: P, tile, layer: (name) => units.find((e) => e.name === name) }
}

/* a 2D canvas the size of the stage, for sprites the shader lights */
export function layer(scale = 2) {
  const c = document.createElement("canvas")
  c.width = W * scale; c.height = H * scale
  const ctx = c.getContext("2d")
  ctx.scale(scale, scale)
  return { canvas: c, ctx, clear() { ctx.clearRect(0, 0, W, H) } }
}

/* critically damped follow, frame-rate independent */
export const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt))
/* a spring in one value: { x, v } towards `to` */
export function spring(s, to, dt, stiffness = 170, damping = 22) {
  s.v += (-(s.x - to) * stiffness - s.v * damping) * dt
  s.x += s.v * dt
  return s.x
}
