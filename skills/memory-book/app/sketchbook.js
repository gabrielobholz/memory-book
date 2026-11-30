/*
  Memory Sketchbook: the same letter of courage, as an open sketchbook.

  The spread is the one in Gabriel's reference (a pocket sketchbook, 5 : 4, saddle-stitched): on the
  left page a few dots of coloured pencil and one line of handwriting, underlined; on the right page
  the painting, to the edges. There is no prompt bar. You write the memory straight onto the line, in
  handwriting, and Enter paints its place on the right page: there from the first moment, very
  blurred, getting sharper while it is made. When it is done the link comes; copy it and you see what
  the other one gets: the book opening to that page, the memory writing itself, the place painting in.

  The handwriting is calligrapher.ai's (style 1): its handwriting model wrote every character three
  times, and each one is kept as the pen's centre line in the order it was written (hand-glyphs.js).
  So a typed letter is drawn, stroke by stroke, the way the pen went, not faded in.

  Nothing moves by CSS transition: every value is set from the simulation (lib.js).
*/
import { W, H, clamp, mix, easeInOut, fitStage, play, seeded } from "./lib.js"
import { createPaper, oklch, damp } from "./paper.js"
import { SCENE } from "./letter-scenes.js"
import { generatePath } from "./vendor/lisse.js"
import { mountToaster } from "./toast-lite.js"
import { GLYPHS } from "./hand-glyphs.js"
import { LIVE, LIVE_HEAD, paintMemory } from "./live-paint.js"
import { PAINTINGS } from "./film-paintings.js"

const dom = fitStage()
// the book keeps its 4 : 3 stage, centred; around it the watercolour, the grain and the overlays run on to the window's
// edges (in the gallery the window is the stage, so nothing changes there). --bx/--by: the room on each side, in stage px
const BLEED = { x: 0, y: 0 }
function bleed() {
  const s = Math.min(innerWidth / W, innerHeight / H)
  BLEED.x = Math.max(0, (innerWidth / s - W) / 2); BLEED.y = Math.max(0, (innerHeight / s - H) / 2)
  dom.stage.style.setProperty("--bx", BLEED.x.toFixed(2) + "px"); dom.stage.style.setProperty("--by", BLEED.y.toFixed(2) + "px")
}
bleed(); addEventListener("resize", bleed)
const TAU = Math.PI * 2
const L = 22   // seconds of one cycle of the painted motion
const P = { loadTime: 9, blur: 46, pen: 640, ink: 1.8, stars: 1, sway: 1, glitter: 1, veil: 0.5, drift: 1, printGrain: 0.35, grainFps: 8 }

/* For the walkthrough the places are the two hand-painted shaders; published, a model paints a new
   scene(p) for every memory under PAINT_PROMPT in letter.js. */
const MEMORIES = [
  { id: "meadow", memory: "I still remember us lying in the meadow, counting stars.", parts: ["Night sky", "Stars", "Tall grass", "Candle light"], sky: [[0.17, 0.081, 266.8], [0.3, 0.1206, 272.6], [0.6, 0.0893, 297.5]] },
  { id: "pier", memory: "Remember the pier at 5 a.m., waiting for the sun?", parts: ["Morning sky", "The sun", "Water", "The old pier"], sky: [[0.73, 0.1345, 321.4], [0.845, 0.112, 8.2], [0.945, 0.09, 64.4]] },
]
/* Published, the photo someone attaches goes with the memory to the model as the reference to paint from (its
   place, its light, its colours, never the people in it); in the walkthrough it travels with the page. */
const paint = (text, n, photo) => n % MEMORIES.length

/* ---------------- easing ---------------- */
function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by
  const X = (t) => ((ax * t + bx) * t + cx) * t, Y = (t) => ((ay * t + by) * t + cy) * t, dX = (t) => (3 * ax * t + 2 * bx) * t + cx
  return (x) => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    let t = x
    for (let i = 0; i < 6; i++) { const d = dX(t); if (Math.abs(d) < 1e-6) break; t -= (X(t) - x) / d }
    return Y(clamp(t, 0, 1))
  }
}
const EASE_OUT = bezier(0.22, 1, 0.36, 1)
const springIn = (t, dur = 0.8) => (t <= 0 ? 0 : 1 - (1 + (TAU / dur) * t) * Math.exp(-(TAU / dur) * t))
/* appear and leave: opacity 0 → 1, scale 1.1 → 1, blur 20 → 0, a spring without bounce over 0.8 s */
function vis(o, t) {
  if (o.hidden && o.hideAt == null) return { o: 0, s: 1.1, b: 20 }
  let k = o.appearAt == null ? 1 : springIn(t - o.appearAt)
  if (o.hideAt != null) k = Math.min(k, 1 - clamp((t - o.hideAt) / 0.22, 0, 1))
  return { o: k, s: 1.1 - 0.1 * k, b: 20 * (1 - k) }
}
const show = (o, t) => { if (o.hidden || o.hideAt != null) { o.appearAt = t; o.hideAt = null; o.hidden = false } }
const hide = (o, t) => { if (!o.hidden && o.hideAt == null) { o.hideAt = t; o.appearAt = null } }
const settle = (o, t) => { if (o.hideAt != null && t - o.hideAt > 0.25) { o.hidden = true; o.hideAt = null } }

/* ---------------- shapes ---------------- */
const squircle = (w, h, r) => generatePath(w, h, { radius: Math.min(r, w / 2, h / 2), smoothing: 0.6 })
const $ = (id) => document.getElementById(id)
const set = (node, prop, v) => { if (node["_" + prop] !== v) { node["_" + prop] = v; node.style[prop] = v } }
const f2 = (v) => v.toFixed(2), f3 = (v) => v.toFixed(3)
const blurOf = (px) => (px > 0.05 ? `blur(${f2(px)}px)` : "none")
const NS = "http://www.w3.org/2000/svg"
const svgEl = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e }

/* ---------------- the book (measured on the reference: 968 × 774 px, so 5 : 4, radius 30) ---------------- */
// drawn at 960 × 768 and shown at 80 %, in the middle of the frame
const BOOK = { w: 960, h: 768, r: 30, s: 0.8 }
BOOK.x = (W - BOOK.w * BOOK.s) / 2; BOOK.y = (900 - BOOK.h * BOOK.s) / 2
const PAGE = 480
const el = {
  book: $("book"), body: $("bookBody"), ring: $("bookRing"), left: $("left"), right: $("right"), pic: $("pic"),
  hand: $("hand"), glyphs: $("glyphs"), lines: $("lines"), field: $("field"), compose: $("compose"), cam: $("cam"), send: $("sendBtn"),
  copy: $("copy"), copyFace: $("copyFace"), veil: $("veil"), leaf: $("leaf"), flipShade: $("flipShade"),
}
const BOOK_PATH = squircle(BOOK.w, BOOK.h, BOOK.r)
el.body.style.clipPath = `path("${BOOK_PATH}")`
el.ring.setAttribute("d", BOOK_PATH)
Object.assign(el.book.style, { left: `${BOOK.x}px`, top: `${BOOK.y}px`, transform: `scale(${BOOK.s})` })
$("pager").style.top = `${BOOK.y + BOOK.h * BOOK.s + 10}px`   // the page dots just under the book
el.copy.style.top = `${BOOK.y + BOOK.h * BOOK.s + 56}px`   // the link under them
$("addBtn").style.top = el.copy.style.top

/* ---------------- the painting on the right page ---------------- */
// the shaders paint a plane around the square x 623..1023, y 50..450; the page shows a portrait cut of it, on the same middle
const PIC = { x: 481, y: 0, w: 479, h: 768 }                    // in the book
const SRC = { x: 823 - 181, y: 0, w: 362, h: 580 }               // on the painted plane
const glCanvas = document.createElement("canvas")
const TILE_P = { x: 560, y: -60, w: 530, h: 720, r: 0 }, POST_P = { fade: 34, rough: 0, pool: 0, bloomSize: 16, bg: oklch(1, 0, 0) }
const paper = createPaper(glCanvas, { tile: { ...TILE_P }, post: { ...POST_P }, scene: SCENE })
// a page Claude painted (the Memory Book skill) gets a paper of its own, compiled from its scene
function livePaper(glsl) { const canvas = document.createElement("canvas"); return { canvas, paper: createPaper(canvas, { tile: { ...TILE_P }, post: { ...POST_P }, scene: LIVE_HEAD + glsl }) } }
function paperOf(pg) {
  if (pg.glsl && !pg.lp && !pg.lpFailed) { try { pg.lp = livePaper(pg.glsl) } catch { pg.lpFailed = true; if (pg.which < 0) pg.which = 0 } }
  return pg.glsl && !pg.lpFailed ? pg.lp : null
}
const GK = glCanvas.width / W
const NIGHT = { black: oklch(0.115, 0.04, 268), bloom: 0.8, bloomAt: 0.6, veil: 0.13, vig: 0.1, sat: 1.16, blur: 2.2, focus: [340, 44], grain: 0.03 }
const DAY = { black: oklch(0.2, 0.035, 265), bloom: 0.7, bloomAt: 0.78, veil: 0.09, vig: 0.07, sat: 1.12, blur: 2.2, focus: [330, 60], grain: 0.026 }
const DAWN = { black: oklch(0.2, 0.035, 265), bloom: 0.62, bloomAt: 0.78, veil: 0.09, vig: 0.06, sat: 1.14, blur: 2.2, focus: [322, 58], grain: 0.026 }
const rips = new Float32Array(24)
/* While the place is made it looks like Gabriel's reference: the picture as a deep blur in a soft rounded shape
   that fades into the paper on every side, "Loading your interactive image" in the middle. As it gets done the
   blur lifts, the shape grows and its faded rim moves out past the edges of the page, until the page is the
   picture. A small WebGL pass on the page's own canvas; the blur reads the picture's mipmaps, so it stays smooth. */
const srcCanvas = document.createElement("canvas")
srcCanvas.width = el.pic.width; srcCanvas.height = el.pic.height
const srcCtx = srcCanvas.getContext("2d")
const reveal = (() => {
  const gl = el.pic.getContext("webgl2", { alpha: false, antialias: false, premultipliedAlpha: false })
  const vs = `#version 300 es
in vec2 a; out vec2 vUv;
void main() { vUv = vec2(a.x * 0.5 + 0.5, 0.5 - a.y * 0.5); gl_Position = vec4(a, 0.0, 1.0); }`
  const fs = `#version 300 es
precision highp float;
uniform sampler2D uTex; uniform vec2 uRes; uniform float uP, uTime, uBlur; uniform vec3 uPaper;
in vec2 vUv; out vec4 o;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y); }
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
vec3 soft(vec2 uv, float r) {   // a disc of taps on a coarser mip level: a deep, smooth blur
  float lod = log2(max(r, 1.0) / 3.0);
  vec3 c = vec3(0.0);
  for (int i = 0; i < 12; i++) { float a = float(i) * 2.39996, rr = r * sqrt((float(i) + 0.5) / 12.0); c += textureLod(uTex, uv + vec2(cos(a), sin(a)) * rr / uRes, lod).rgb; }
  return c / 12.0;
}
void main() {
  vec2 uv = vUv;
  if (uP >= 1.0) { o = vec4(texture(uTex, uv).rgb, 1.0); return; }
  float e = uP * uP * (3.0 - 2.0 * uP);
  vec2 px = (uv - 0.5) * uRes;
  float inset = mix(0.075, -0.14, e) * uRes.x;          // the shape grows past the page
  float feather = mix(0.18, 0.02, e) * uRes.x;          // and its faded rim gets narrower
  float d = box(px, 0.5 * uRes - inset, 0.24 * uRes.x);
  d += (fbm(uv * vec2(2.4, 3.6) + vec2(0.0, uTime * 0.05)) - 0.5) * 0.06 * uRes.x * (1.0 - e);   // and breathes a little
  float a = 1.0 - smoothstep(-feather, feather * 0.55, d);
  float r = uBlur * 2.4 * pow(1.0 - e, 1.15);
  vec3 col = r > 0.7 ? soft(uv, r) : texture(uTex, uv).rgb;
  col = mix(col, vec3(1.0), 0.1 * (1.0 - e));           // a little milky while it is far from done
  o = vec4(mix(uPaper, col, a), 1.0);
}`
  const sh = (type, src) => { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x }
  const prog = gl.createProgram()
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(prog)
  gl.useProgram(prog)
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, "a"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  const tex = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, tex)
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
  const u = (n) => gl.getUniformLocation(prog, n)
  const U = { res: u("uRes"), p: u("uP"), time: u("uTime"), blur: u("uBlur"), paper: u("uPaper") }
  const paperRGB = oklch(0.992, 0.0025, 95)
  return (source, p, time, blur) => {
    gl.viewport(0, 0, el.pic.width, el.pic.height)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    // the blur reads the mipmaps; a finished picture is read directly (without mipmaps a mipmap filter samples black)
    if (p < 1) gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, p < 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
    gl.uniform2f(U.res, el.pic.width, el.pic.height)
    gl.uniform1f(U.p, p); gl.uniform1f(U.time, time); gl.uniform1f(U.blur, blur); gl.uniform3f(U.paper, ...paperRGB)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
})()

const toBook = (x, y) => [(x - BOOK.x) / BOOK.s, (y - BOOK.y) / BOOK.s]
const toSrc = (bx, by) => [SRC.x + ((bx - PIC.x) * SRC.w) / PIC.w, SRC.y + ((by - PIC.y) * SRC.h) / PIC.h]
const inPic = (bx, by) => bx > PIC.x + 4 && bx < PIC.x + PIC.w - 4 && by > 4 && by < PIC.h - 4

/* ---------------- the dots of coloured pencil ----------------
   Seven small dots in a loose row at the top of the left page. Before anything is painted they are the colours
   of the watercolour on the table; while a place is painted they turn into its colours, as if tried out first. */
const DOTS = [[188, 52, 8, 6.5, -12], [206, 47, 6.5, 7, 8], [222, 54, 4.5, 4.3, 0], [239, 48, 7.5, 6, -6], [256, 53, 6.8, 6.4, 4], [273, 47, 7, 6.2, -9], [290, 53, 5.6, 5.4, 0]]
const DOT_BASE = ["oklch(0.82 0.06 245)", "oklch(0.8 0.07 15)", "oklch(0.36 0.05 260)", "oklch(0.88 0.06 80)", "oklch(0.8 0.06 130)", "oklch(0.68 0.12 40)", "oklch(0.58 0.1 258)"]
const DOT_PLACE = [
  ["oklch(0.5 0.13 290)", "oklch(0.78 0.15 65)", "oklch(0.25 0.08 268)", "oklch(0.9 0.15 110)", "oklch(0.45 0.09 150)", "oklch(0.72 0.09 300)", "oklch(0.3 0.05 170)"],   // the meadow at night
  ["oklch(0.75 0.13 330)", "oklch(0.85 0.09 50)", "oklch(0.45 0.05 20)", "oklch(0.94 0.1 95)", "oklch(0.6 0.08 250)", "oklch(0.72 0.1 310)", "oklch(0.65 0.12 315)"], // the pier at dawn
]
const dotEls = DOTS.map(([x, y, rx, ry, r]) => { const e = svgEl("ellipse", { cx: x, cy: y, rx, ry, transform: `rotate(${r} ${x} ${y})` }); $("dots").append(e); return e })
function drawDots(pic) {
  const k = pic ? clamp(pic.p * 1.3, 0, 1) : 0
  const place = pic?.palette || (pic && pic.which >= 0 ? DOT_PLACE[pic.which] : null)
  dotEls.forEach((e, i) => set(e, "fill", k < 0.001 || !place ? DOT_BASE[i] : `color-mix(in oklch, ${place[i]} ${f2(k * 100)}%, ${DOT_BASE[i]})`))
}

/* ---------------- handwriting ---------------- */
const K = 1.22                     // px per glyph unit: capitals about 25 px, as on the reference page
const GAP = 1.9, SPACE = 6.2       // between letters, between words (glyph units)
const X0 = 101, BASE = 528, LH = 46, MAXW = 322   // the written memory on the left page (book px), above the prompt box
// marks the model did not write cleanly: drawn by hand in the same units
const MARKS = {
  ".": [1.4, [[0.5, -0.5, 0.9, 0.2]]],
  ",": [1.8, [[1.4, -0.7, 1.2, 0.9, 0, 2.8]]],
  "'": [1.6, [[1.3, -19.5, 0.6, -14.2]]],
  "’": [1.6, [[1.3, -19.5, 0.6, -14.2]]],
  "\"": [3.6, [[1.3, -19.5, 0.6, -14.2], [3.6, -19.5, 2.9, -14.2]]],
  "-": [5.6, [[0, -6.3, 2.8, -6.8, 5.6, -7.1]]],
  "!": [2.2, [[2, -19.5, 1.5, -11, 0.9, -4.6], [0.6, -0.6, 0.8, 0.1]]],
  ":": [1.6, [[0.9, -10.2, 1.1, -9.6], [0.6, -0.6, 0.8, 0.1]]],
  ";": [2, [[1.3, -10.2, 1.5, -9.6], [1.4, -0.7, 1.2, 0.9, 0, 2.8]]],
  "/": [6, [[6, -20, 3, -9, 0, 2]]],
}
const ACCENT = { "ä": "a", "ö": "o", "ü": "u", "Ä": "A", "Ö": "O", "Ü": "U", "é": "e", "è": "e", "ê": "e", "á": "a", "à": "a", "â": "a", "ó": "o", "ò": "o", "í": "i", "ñ": "n", "ç": "c" }
function shapeOf(ch, i) {
  const pick = (list) => list[(i * 7 + ch.charCodeAt(0) * 3) % list.length]
  if (MARKS[ch]) return { w: MARKS[ch][0], strokes: MARKS[ch][1] }
  if (ch === "?" && GLYPHS["?"]) { const [w, s] = pick(GLYPHS["?"]); return { w, strokes: [...s.map((st) => st.map((v, j) => (j % 2 ? v * 1.35 - 5.8 : v))), [1.9, -0.6, 2.1, 0.1]] } }
  let key = ch, k = 1
  if (!GLYPHS[key] && GLYPHS[key.toLowerCase()]) { key = key.toLowerCase(); k = 1.3 }   // X, Y, Z: the model has no capitals for them
  const base = ACCENT[ch]
  if (base) {
    const g = shapeOf(base, i), top = base === base.toUpperCase() ? -24 : -17.5
    const marks = "äöüÄÖÜ".includes(ch) ? [[g.w * 0.3, top, g.w * 0.3 + 0.3, top + 0.4], [g.w * 0.72, top, g.w * 0.72 + 0.3, top + 0.4]]
      : ch === "ñ" ? [[g.w * 0.15, top, g.w * 0.4, top - 1.2, g.w * 0.65, top, g.w * 0.9, top - 1.2]]
      : ch === "ç" ? [[g.w * 0.45, 0.3, g.w * 0.55, 2.6]]
      : "èàò".includes(ch) ? [[g.w * 0.35, top - 3, g.w * 0.6, top + 0.5]] : [[g.w * 0.62, top - 3, g.w * 0.38, top + 0.5]]
    return { w: g.w, strokes: [...g.strokes, ...marks] }
  }
  if (!GLYPHS[key]) return null
  const [w, s] = pick(GLYPHS[key])
  if (key === "5") { const [x, y] = s[0]; return { w: 9.2, strokes: [s[0], [x, y, x + 2.6, y - 0.4, x + 5.4, y - 0.6]] } }
  return { w: w * k, strokes: k === 1 ? s : s.map((st) => st.map((v) => v * k)) }
}
// a smooth line through the pen's points (Catmull-Rom as cubic Béziers), in px
function curve(flat) {
  const p = []
  for (let i = 0; i < flat.length; i += 2) p.push([flat[i] * K, flat[i + 1] * K])
  if (p.length === 2) return `M${f2(p[0][0])} ${f2(p[0][1])}L${f2(p[1][0])} ${f2(p[1][1])}`
  let d = `M${f2(p[0][0])} ${f2(p[0][1])}`
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c
    d += `C${f2(b[0] + (c[0] - a[0]) / 6)} ${f2(b[1] + (c[1] - a[1]) / 6)} ${f2(c[0] - (e[0] - b[0]) / 6)} ${f2(c[1] - (e[1] - b[1]) / 6)} ${f2(c[0])} ${f2(c[1])}`
  }
  return d
}
const LIFT = 0.045   // the pen leaves the paper between two strokes
function makeGlyph(ch, i, parent) {
  if (ch === " ") return { ch, space: true, w: SPACE * K }
  const shape = shapeOf(ch, i)
  if (!shape) return { ch, space: true, w: SPACE * K * 0.6 }
  const g = svgEl("g")
  parent.append(g)
  let off = 0
  const paths = shape.strokes.map((st) => {
    const path = svgEl("path", { d: curve(st) })
    g.append(path)
    const len = Math.max(0.01, path.getTotalLength())
    const dot = len < 2.2
    if (!dot) { path.style.strokeDasharray = `${f2(len)} ${f2(len + 2)}`; path.style.strokeDashoffset = f2(len) }
    else path.style.opacity = "0"
    const o = { el: path, len, dot, off, dur: dot ? 0.02 : len / P.pen }
    off += o.dur + LIFT
    return o
  })
  return { ch, node: g, paths, total: off, w: shape.w * K, x: 0, y: 0, tx: 0, ty: 0, start: 0, drawn: false, die: null }
}
// greedy wrap by words; a word longer than a line breaks where it must
function layout(glyphs) {
  const lines = [{ w: 0, items: [] }]
  let word = [], wordW = 0
  const flush = () => {
    if (!word.length) return
    let line = lines[lines.length - 1]
    if (line.items.length && line.w + wordW > MAXW) { lines.push({ w: 0, items: [] }); line = lines[lines.length - 1] }
    for (const g of word) {
      if (line.w + g.w > MAXW && line.items.length) { lines.push({ w: 0, items: [] }); line = lines[lines.length - 1] }
      g.tx = X0 + line.w; g.ty = BASE + (lines.length - 1) * LH; line.items.push(g); line.w += g.w + GAP * K
    }
    word = []; wordW = 0
  }
  for (const g of glyphs) {
    if (g.die != null) continue
    if (g.space) { flush(); const line = lines[lines.length - 1]; if (line.items.length) { g.tx = X0 + line.w; g.ty = BASE + (lines.length - 1) * LH; line.w += g.w } continue }
    word.push(g); wordW += g.w + GAP * K
  }
  flush()
  for (const l of lines) { const last = [...l.items].reverse().find((g) => !g.space); l.w = last ? last.tx + last.w - X0 : 0 }
  return lines
}


/* ---------------- the question and its doodles ----------------
   A few things drawn with the same pen around the question, a little uneven, drawn in one after the other when
   the page opens: a sun, a heart, two sparkles, a paper plane with its loop, a cloud, a flower, and an arrow that
   points down to the box. */
const DOODLE_INK = [], ASK_INK = []
const QUESTION = "What’s your favourite memory with the person you’re sending it to?"
const ANOTHER = "Add another memory you share with them."   // the question on every spread after the first
const SIGN = "Now sign it with your name, so they know it’s from you."   // once the picture is done and only the name is missing
const QS = 1.18, QLH = 40, QW = 300, QY = 318   // the question is written a little larger than a memory, in lines up to 300 px, centred on 318
// the question, in the same calligrapher.ai hand, written in with the pen when the page opens
function writeQuestion(text, t0) {
  const g = svgEl("g", { class: "ink ask-ink", transform: `scale(${QS})` })
  $("doodles").append(g)
  const lines = [[]], width = (ws) => ws.reduce((a, w) => a + w.w, 0) + SPACE * K * Math.max(0, ws.length - 1)
  let n = 0
  for (const word of text.split(" ")) {
    const gs = [...word].map((ch) => makeGlyph(ch, n++, g)).filter((x) => !x.space)
    n++
    const w = { gs, w: gs.reduce((a, x) => a + x.w, 0) + GAP * K * (gs.length - 1) }
    const line = lines[lines.length - 1]
    if (line.length && width([...line, w]) > QW / QS) lines.push([w]); else line.push(w)
  }
  const cx = 240 / QS, top = QY / QS - ((lines.length - 1) * QLH) / 2 + 9
  let at = t0 + 0.3, maxW = 0
  lines.forEach((line, li) => {
    const lw = width(line); maxW = Math.max(maxW, lw)
    let x = cx - lw / 2
    for (const w of line) {
      for (const gl of w.gs) {
        gl.node.setAttribute("transform", `translate(${f2(x)} ${f2(top + li * QLH)})`)
        for (const p of gl.paths) { p.off /= 1.8; p.dur /= 1.8 }   // a quicker hand than for a memory
        gl.start = at; at += (gl.total / 1.8) * 0.7
        ASK_INK.push(gl)
        x += gl.w + GAP * K
      }
      x += SPACE * K - GAP * K
    }
  })
  // where the ink really is, so the doodles keep clear of it
  for (const p of g.querySelectorAll("path")) { p.style.strokeDashoffset = "0" }
  const b = g.getBBox()
  for (const gl of ASK_INK) for (const p of gl.paths) if (!p.dot) p.el.style.strokeDashoffset = f2(p.len)
  return { x0: b.x * QS - 4, x1: (b.x + b.width) * QS + 4, y0: b.y * QS, y1: (b.y + b.height) * QS }
}
function buildAsk(text, t0) {
  $("doodles").replaceChildren(); ASK_INK.length = 0; DOODLE_INK.length = 0
  const r = writeQuestion(text, t0)
  const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2
  const rnd = seeded(23), j = (a) => (rnd() - 0.5) * a
  const smoothPath = (pts) => {
    let d = `M${f2(pts[0][0])} ${f2(pts[0][1])}`
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i - 1] || pts[i], b = pts[i], c = pts[i + 1], e = pts[i + 2] || c
      d += `C${f2(b[0] + (c[0] - a[0]) / 6)} ${f2(b[1] + (c[1] - a[1]) / 6)} ${f2(c[0] - (e[0] - b[0]) / 6)} ${f2(c[1] - (e[1] - b[1]) / 6)} ${f2(c[0])} ${f2(c[1])}`
    }
    return d
  }
  const hand = (pts, a = 0.9) => pts.map(([x, y]) => [x + j(a), y + j(a)])
  const ring = (x, y, rx, ry, turns = 1.06, n = 16, from = -1.9) => Array.from({ length: n + 1 }, (_, i) => { const t = from + (turns * TAU * i) / n, k = 1 + j(0.08); return [x + Math.cos(t) * rx * k, y + Math.sin(t) * ry * k] })
  const strokes = []
  const add = (pts, opt = {}) => strokes.push({ d: smoothPath(opt.raw ? pts : hand(pts)), ...opt })
  // a sun
  const sx = r.x0 + 14, sy = r.y0 - 38
  add(ring(sx, sy, 10, 10))
  for (let k = 0; k < 8; k++) { const t = (k * TAU) / 8 + 0.3; add([[sx + Math.cos(t) * 15, sy + Math.sin(t) * 15], [sx + Math.cos(t) * (21 + j(3)), sy + Math.sin(t) * (21 + j(3))]], { raw: true }) }
  // a heart
  const hx = r.x1 - 40, hy = r.y0 - 30
  add([[hx, hy + 13], [hx - 8, hy + 5], [hx - 12, hy - 2], [hx - 9, hy - 8], [hx - 3, hy - 8], [hx, hy - 3], [hx + 3, hy - 8], [hx + 9, hy - 8], [hx + 12, hy - 2], [hx + 8, hy + 5], [hx + 0.5, hy + 13]], { raw: false })
  // two sparkles
  for (const [x, y, s] of [[r.x0 - 24, cy - 8, 9], [r.x0 - 10, cy + 26, 5]]) { add([[x, y - s], [x + j(1), y + s]]); add([[x - s, y + j(1)], [x + s, y]]) }
  // a paper plane, with the loop it flew
  const px = r.x1 + 30, py = r.y0 - 6
  add([[px - 14, py + 6], [px + 14, py - 10], [px - 2, py + 16], [px - 3, py + 3], [px + 14, py - 10]], { raw: true })
  add([[px - 4, py + 18], [px + 2, py + 32], [px + 14, py + 36], [px + 16, py + 26], [px + 6, py + 26], [px + 4, py + 44], [px + 10, py + 62]], { dash: "2.5 5" })
  // a cloud
  const ux = r.x0 + 22, uy = r.y1 + 40
  add([[ux - 20, uy + 6], [ux - 22, uy - 1], [ux - 15, uy - 6], [ux - 9, uy - 5], [ux - 5, uy - 12], [ux + 4, uy - 13], [ux + 9, uy - 7], [ux + 16, uy - 8], [ux + 21, uy - 1], [ux + 18, uy + 6], [ux - 20, uy + 6]])
  // a flower
  const fx = r.x1 - 18, fy = r.y1 + 30
  add(ring(fx, fy, 3, 3, 1.1, 8))
  for (let k = 0; k < 5; k++) { const t = (k * TAU) / 5 - 1.2, ax = fx + Math.cos(t) * 4, ay = fy + Math.sin(t) * 4; add([[ax, ay], [fx + Math.cos(t - 0.45) * 11, fy + Math.sin(t - 0.45) * 11], [fx + Math.cos(t) * 13, fy + Math.sin(t) * 13], [fx + Math.cos(t + 0.45) * 11, fy + Math.sin(t + 0.45) * 11], [fx + Math.cos(t + 0.9) * 4, fy + Math.sin(t + 0.9) * 4]], { raw: true }) }
  add([[fx, fy + 13], [fx + 1, fy + 24], [fx - 1, fy + 36]])
  add([[fx, fy + 27], [fx + 8, fy + 22], [fx + 12, fy + 24], [fx + 6, fy + 29], [fx, fy + 28]])
  // an arrow down to the box
  const ay0 = r.y1 + 30, ay1 = 614
  add([[cx - 4, ay0], [cx - 14, ay0 + (ay1 - ay0) * 0.3], [cx + 6, ay0 + (ay1 - ay0) * 0.62], [cx + 2, ay1]])
  add([[cx - 6, ay1 - 9], [cx + 2, ay1 + 0.5], [cx + 10, ay1 - 8]], { raw: true, after: true })   // the head only once the line is down
  strokes.forEach((st, i) => {
    const path = svgEl("path", { d: st.d })
    $("doodles").append(path)
    const len = path.getTotalLength()
    if (st.dash) path.setAttribute("stroke-dasharray", st.dash)
    else { path.style.strokeDasharray = `${f2(len)} ${f2(len + 2)}`; path.style.strokeDashoffset = f2(len) }
    const prev = DOODLE_INK[DOODLE_INK.length - 1]
    DOODLE_INK.push({ el: path, len, dash: !!st.dash, at: st.after && prev ? prev.at + prev.dur + 0.04 : t0 + 1.2 + i * 0.07, dur: Math.max(0.08, len / 380) })
  })
}
buildAsk(QUESTION, 0)
function drawDoodles(T) {
  for (const g of ASK_INK) {
    if (g.drawn && !FILM) continue   // the film may go back in time: there every stroke follows the clock
    let done = true
    for (const p of g.paths) {
      const u = clamp((T - g.start - p.off) / p.dur, 0, 1)
      if (u < 1) done = false
      if (p.dot) set(p.el, "opacity", u > 0 ? "1" : "0")
      else set(p.el, "strokeDashoffset", f2(p.len * (1 - (0.5 * u + 0.5 * (0.5 - 0.5 * Math.cos(Math.PI * u))))))
    }
    if (done) g.drawn = true
  }
  for (const d of DOODLE_INK) {
    const u = clamp((T - d.at) / d.dur, 0, 1)
    if (d.dash) set(d.el, "opacity", f3(u))   // a dotted line simply appears
    else set(d.el, "strokeDashoffset", f2(d.len * (1 - (0.5 * u + 0.5 * (0.5 - 0.5 * Math.cos(Math.PI * u))))))
  }
}

/* the line under the writing, one per line of text: a pen line, a little uneven, drawn as far as the words reach */
const UNDER = []
function underline(n) {
  while (UNDER.length <= n) {
    const y = BASE + UNDER.length * LH + 12.5, k = UNDER.length
    const d = `M${X0 - 5} ${f2(y + 0.4)}C${X0 + 80} ${f2(y - 0.6 + k * 0.3)} ${X0 + 200} ${f2(y + 0.9)} ${X0 + MAXW + 14} ${f2(y - 0.5 - k * 0.2)}`
    const path = svgEl("path", { d, class: "under" })
    el.lines.append(path)
    UNDER.push({ el: path, len: path.getTotalLength(), cur: 0 })
  }
  return UNDER[n]
}

/* ---------------- print grain over everything ----------------
   The technique of metalforge.xyz/gustwise: not a shader, a tile of single-pixel specks in the page's own
   colours. Of every pixel about 46 % is a speck of ink, 44 % a speck of paper, the rest is left open; each
   speck gets a random strength that is mostly faint and now and then strong (a power curve), so the
   surface crunches like a print instead of hissing like noise. The tile lies over the whole frame and jumps
   to another place a few times a second, like film grain. Here it jumps from the simulation, not by CSS. */
const GRAIN_N = 384
const GRAIN_INK = oklch(0.255, 0.018, 262).map((v) => Math.round(v * 255))      // the ink of the handwriting
const GRAIN_PAPER = oklch(0.995, 0.012, 95).map((v) => Math.round(v * 255))     // a warm white
const GRAIN_JUMPS = (() => { const r = seeded(41); return Array.from({ length: 8 }, (_, i) => (i ? [Math.round((r() - 0.5) * 96), Math.round((r() - 0.5) * 96)] : [0, 0])) })()
let grainAmount = -1
function makeGrain(amount) {
  const c = document.createElement("canvas")
  c.width = c.height = GRAIN_N
  const g = c.getContext("2d"), img = g.createImageData(GRAIN_N, GRAIN_N), d = img.data, r = seeded(0x51a7)
  for (let i = 0; i < GRAIN_N * GRAIN_N; i++) {
    const k = r(), o = i * 4
    const [col, a] = k < 0.46 ? [GRAIN_INK, r() ** 1.6 * 46] : k < 0.9 ? [GRAIN_PAPER, r() ** 1.4 * 54] : [null, 0]
    if (!col) continue
    d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = Math.round(a * amount)
  }
  g.putImageData(img, 0, 0)
  $("grain").style.backgroundImage = `url(${c.toDataURL()})`
}

/* ---------------- the toast (as in the letter: Sonner places it, the scene draws inside) ---------------- */
function swapper(box) {
  const [old, cur] = box.children
  let text = "", at = -9
  return {
    set(v, t, instant) { if (v === text) return; old.textContent = instant ? "" : text; cur.textContent = v; text = v; at = instant ? -9 : t },
    draw(t) {
      const u = t - at, x = clamp(u / 0.16, 0, 1), e = EASE_OUT(clamp((u - 0.06) / 0.4, 0, 1))
      set(old, "opacity", f3(1 - x)); set(old, "transform", `translateY(${f2(-5 * x)}px)`); set(old, "filter", blurOf(x < 1 ? 3 * x : 0))
      set(cur, "opacity", f3(e)); set(cur, "transform", `translateY(${f2((1 - e) * 6)}px)`); set(cur, "filter", blurOf((1 - e) * 4))
    },
  }
}
const RING = TAU * 9.5
const TW = 280, TH = 50, TOAST_PATH = squircle(TW, TH, 18)
function makeToast() {
  const node = document.createElement("div")
  node.className = "mtoast"
  node.innerHTML = `<svg class="mt-bg" viewBox="0 0 ${TW} ${TH}" aria-hidden="true"><path class="mt-ring" d="${TOAST_PATH}"/><path class="mt-fill" d="${TOAST_PATH}"/></svg><svg class="mring" viewBox="0 0 24 24" aria-hidden="true"><circle class="bg" cx="12" cy="12" r="9.5"/><circle class="arc" cx="12" cy="12" r="9.5"/><circle class="disc" cx="12" cy="12" r="12"/><path class="tick" d="m7.4 12.4 3.1 3.1 6.1-6.9"/></svg><span class="mcopy"><span class="swap mtitle"><i class="old"></i><i></i></span><span class="msub"><span class="pct"></span><span class="swap"><i class="old"></i><i></i></span></span></span>`
  const q = (s) => node.querySelector(s)
  return { node, title: swapper(q(".mtitle")), part: swapper(q(".msub .swap")), pct: q(".pct"), bg: q(".bg"), arc: q(".arc"), disc: q(".disc"), tick: q(".tick"), id: null, hideAt: null, doneAt: null, gen: false }
}
const toaster = mountToaster($("toasts"))
const genToast = makeToast(), copyToast = makeToast()
genToast.gen = true
let toastN = 0
function showToast(tt, title, part, t) {
  if (tt.id) toaster.hide(tt.id)
  tt.id = "t" + ++toastN; tt.hideAt = null; tt.doneAt = null
  tt.title.set(title, t, true); tt.part.set(part, t, true)
  toaster.show(tt.id, tt.node)
}
function hideToast(tt) { if (tt.id) { toaster.hide(tt.id); tt.id = null; tt.hideAt = null } }

/* ---------------- the card while the place is painted ----------------
   Gabriel's reference, rebuilt in its own pixels (633 × 208, radius 52, 60 % smoothing) and shown at 52 % over
   the book: a ring that fills with the per cent, the line under it, and three small pictures that are always
   the same (three painted scenes of this folder: Glow Stars, Sun Patch, Low Tide). They come down one gently
   curved path from above the card, the lowest first. */
const GEN = { w: 633, h: 208, k: 0.42, top: 22 }
const genEl = $("gen"), genCard = $("genCard"), genArc = $("genArc"), genPct = $("genPct")
const GEN_PATH = squircle(GEN.w, GEN.h, 52), GEN_RING = TAU * 27.5
genCard.style.clipPath = `path("${GEN_PATH}")`
$("genEdge").setAttribute("d", GEN_PATH)
genEl.style.left = `${(W - GEN.w) / 2}px`
const genTitle = swapper($("genTitle"))
const PHOTOS = [...genCard.querySelectorAll(".gen-ph")].map((node) => {
  const w = parseFloat(node.style.width), h = parseFloat(node.style.height), path = squircle(w, h, 14)
  node.style.clipPath = `path("${path}")`
  const svg = node.querySelector("svg")
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`); svg.querySelector("path").setAttribute("d", path)
  return { node, w, h }
})
/* the curve each photo falls along: a cubic Bézier from its start (above the card) through two controls to its
   place (0, 0), in card px, and how far it is turned at the start */
// one soft curve, the same for every photo: from high up on the left, above the card, bowing down into its place
const CURVE = [[-300, -250], [-150, -275], [-35, -95], [0, 0]]   // a cubic Bézier, relative to the photo's place
function onCurve(t) {
  const u = 1 - t, w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]
  return [0, 1].map((d) => CURVE.reduce((a, p, k) => a + p[d] * w[k], 0))
}
const PHOTO_EASE = bezier(0.33, 0, 0.15, 1)   // a gentle start and a long, soft landing
function showGen(T) { S.gen = { appearAt: T, hideAt: null, hidden: false }; S.genAt = T; S.genHideAt = null; genTitle.set("Being painted…", T, true) }

const COPY_W = { long: 0, short: 0 }
function drawGen(T, pic) {
  const v = vis(S.gen, T)
  set(genEl, "visibility", v.o < 0.003 ? "hidden" : "visible")
  if (v.o < 0.003) return
  // it slides down from above the frame, without blur, and goes the same way
  set(genEl, "opacity", f3(clamp(v.o * 1.6, 0, 1)))
  set(genEl, "transform", `translateY(${f2(GEN.top - BLEED.y - 150 * (1 - v.o))}px) scale(${GEN.k})`)
  const p = pic ? pic.p : 1
  const pct = `${Math.round(p * 100)}%`
  if (genPct.textContent !== pct) genPct.textContent = pct
  set(genArc, "strokeDasharray", `${f2(Math.max(0.01, p) * GEN_RING)} ${f2(GEN_RING)}`)
  genTitle.draw(T)
  // "Being painted…" shimmers, every 1.6 s a band of light runs through it, left to right
  for (const w of $("genTitle").children) {
    const on = w.textContent.startsWith("Being")
    if (w.classList.contains("shim") !== on) w.classList.toggle("shim", on)
    if (on) set(w, "backgroundPosition", `${f2(130 - ((T % 1.6) / 1.6) * 160)}% 0`)
  }
  PHOTOS.forEach((ph, i) => {
    // all along the one path: the lower right photo first and furthest, the other two behind it
    const t = T - S.genAt - 0.3 - (2 - i) * 0.2
    const e = PHOTO_EASE(clamp(t / 1.9, 0, 1))
    const [x, y] = onCurve(e)
    set(ph.node, "opacity", t > 0 ? "1" : "0")
    set(ph.node, "transform", `translate(${f2(x)}px, ${f2(y)}px)`)
  })
}

/* ---------------- state ---------------- */
const params = new URLSearchParams(location.search)
const SHARED = params.getAll("m")      // a copied link: the memories and their places (m, p in pairs, up to four)
// the skill's saved book lives next to the page, in book.json (null until it is saved)
const BOOK_STATE = LIVE ? await fetch("./book.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null
const DEMO = params.has("demo")        // for the poster: a memory is written by itself
// for checking frames headless: ?turn=3:1,6:0 turns to page 1 at 3 s and back to page 0 at 6 s
const TURNS = (params.get("turn") || "").split(",").filter(Boolean).map((x) => x.split(":").map(Number))
/* ?film=write | read: the promo film (experiments/2026-11-30-memory-book-film) drives the book frame by frame
   through window.filmSeek(ms). "write": the question writes itself, a memory is typed and painted, the book is
   signed and sent. "read": the book as it arrives, three painted pages, turned one after the other. Times in s. */
const FILM = params.get("film")
const FILM_WRITE = { memory: PAINTINGS.kitchen.memory, typeAt: 4.6, cps: 17, name: "Anna", nameAt: 13.8, copyAt: 18.2 }
const FILM_READ = { pages: ["kitchen", "lake", "snow"], name: "Anna", turns: [[2.3, 1], [4.4, 2]] }
const FILM_LP = {}
const filmPage = (key) => { const pg = PAINTINGS[key]; FILM_LP[key] ??= livePaper(pg.glsl); return { text: pg.memory, which: 0, glsl: pg.glsl, look: pg.look, lp: FILM_LP[key] } }
if (FILM === "read") TURNS.push(...FILM_READ.turns)
if (FILM) { P.loadTime = 6; document.documentElement.dataset.film = FILM }
const S = {}

function clearHand() { for (const g of S.glyphs || []) g.node?.remove(); S.glyphs = []; clearName() }
function reset() {
  clearHand()
  hideToast(genToast); hideToast(copyToast)
  S.gen = { appearAt: null, hideAt: null, hidden: true }; S.genAt = -9; S.genHideAt = null
  for (const tu of TURNS) tu.done = false
  S.t = 0; S.mode = "write"; S.text = ""; S.made = 0; S.demo = 0
  S.sheet = { from: 0, to: 0, at: -9 }; S.sheetBtn = { o: 0, s: 0.85, to: 0, at: -9 }; S.infoPress = 0; S.infoDown = false; S.photoK = 0; S.queued = null; setPhoto(null); if (FILM || (S.askText !== QUESTION && S.askText !== undefined)) buildAsk(QUESTION, 0); S.askText = QUESTION; S.leftShown = "compose"; S.addBtn = { appearAt: null, hideAt: null, hidden: true }; S.nudgeAt = -9
  S.own = []; S.pages = S.own; S.flip = null; S.cand = null; S.dotK = [1, 0, 0, 0]; setCur(0)
  S.lines = [{ w: 0, items: [] }]; S.typedAt = -9; S.underAt = null; S.compose = { appearAt: null, hideAt: null, hidden: false }; S.camPress = 0; S.camDown = false; S.sendK = 0; S.sendPress = 0; S.sendDown = false; S.step = "memory"; S.memo = ""; S.name = ""; S.nameK = 0; S.nameGlyphs = []; S.nameLine = null; S.shareName = ""; S.emptyK = 1
  S.copyBtn = { appearAt: null, hideAt: null, hidden: true }; S.copiedAt = -9; S.copied = 0; S.viewAt = null; S.press = 0; S.pressing = false
  S.ptr = { x: 823, y: 200, k: 0 }; S.shoot = { x: 0, y: 0, k: -1 }; S.rips = []; S.ripAt = null; S.wasDown = false; S.req = []
  for (const u of UNDER) u.cur = 0
  S.writeAt = null
  el.field.value = ""
  setStep("memory")
  if (LIVE && BOOK_STATE?.pages?.length) {
    // a book that was saved: its owner goes on writing it, everyone else reads it
    S.name = String(BOOK_STATE.name || "").slice(0, 40)
    S.own = BOOK_STATE.pages.slice(0, MAX_PAGES).map((pg) => ({ text: String(pg.text || ""), which: Number.isInteger(pg.which) ? pg.which : -1, glsl: pg.glsl || null, palette: pg.palette || null, look: pg.look || null, t0: 0, p: 1, gen: false, ready: true }))
    for (const pg of S.own) if (!pg.glsl && pg.which < 0) pg.which = 0
    S.pages = S.own; S.made = S.own.length
    openShared(shareList(), 0, S.name)
    return
  }
  S.film = {}
  if (FILM === "read") { openShared(FILM_READ.pages.map(filmPage), 0, FILM_READ.name); return }
  if (SHARED.length) { const ps = params.getAll("p"); openShared(SHARED.slice(0, MAX_PAGES).map((text, i) => ({ text, which: (Number(ps[i]) || 0) % MEMORIES.length })), 0, params.get("n") || "") }
}

/* ---------------- pages ----------------
   A book holds up to four memories, one spread each: the memory on the left (for the one who reads), its place
   on the right. A new memory turns the page to a new spread and is painted there; the dots under the book show
   the pages and take you to one. Turning is a leaf that rotates about the spine: its front is the right page it
   leaves, its back the paper of the left page it lands on. It can be dragged, and it lands or falls back. */
const MAX_PAGES = 4
// a draft is a spread opened by "Add another memory": blank, waiting for its memory
function setCur(i) { S.cur = i; const pg = S.pages[i]; S.pic = pg && !pg.draft ? pg : null }
const realPages = () => S.own.filter((pg) => !pg.draft)
const leafCtx = $("leafFront").getContext("2d")
// the leaf's front: a page's finished painting, drawn once when the turn starts
function snapshot(page) {
  if (!page || page.draft) { leafCtx.fillStyle = "oklch(0.992 0.0025 95)"; leafCtx.fillRect(0, 0, 958, 1536); return }
  if (page.live && !page.ready) { waitingWash(leafCtx, 958, 1536); return }
  const cv = renderPlane(page, 1)
  leafCtx.drawImage(cv, SRC.x * GK, SRC.y * GK, SRC.w * GK, SRC.h * GK, 0, 0, 958, 1536)
}
const FLIP_EASE = bezier(0.45, 0, 0.2, 1)
function startFlip(to, T, { drag = false, x0 = 0 } = {}) {
  if (S.flip || to === S.cur || to < 0 || to >= S.pages.length) return false
  const dir = to > S.cur ? 1 : -1
  S.flip = { from: S.cur, to, dir, k: 0, e: 0, drag, x0, v: 0, k0: 0, target: 1, at: T, dur: 1.05 }
  snapshot(S.pages[dir > 0 ? S.cur : to])
  // the leaf's back is a left page. Going back it is the one you are on: its dots, its memory and its name lift
  // off with it. Going on it is the paper of the next spread, with its dots (its memory is written when it lands).
  leafBack(dir < 0)
  // going back: under the lifting leaf the earlier page is already on the left
  if (dir < 0) applyLeft(to, T, true)
  S.rips = []
  return true
}
function leafBack(whole) {
  const back = el.leaf.querySelector(".leaf-back"), dim = $("leafDimB")
  back.replaceChildren(dim)
  const copy = (whole ? el.left : el.left.querySelector(".dots")).cloneNode(true)
  for (const n of [copy, ...copy.querySelectorAll("[id]")]) n.removeAttribute("id")   // a picture of the page, not a second page
  copy.classList.add("leaf-copy")
  copy.style.pointerEvents = "none"
  back.insertBefore(copy, dim)
}
function releaseFlip(T) {
  const F = S.flip
  if (!F || !F.drag) return
  F.drag = false
  F.target = F.k > 0.33 || F.v > 1.4 ? 1 : 0
  F.k0 = F.k; F.at = T; F.dur = 0.25 + 0.5 * Math.abs(F.target - F.k); F.soft = true
}
function landFlip(T) {
  const F = S.flip
  S.flip = null
  if (F.target === 0) { if (F.dir < 0) applyLeft(F.from, T, true); return }   // it fell back
  setCur(F.to)   // going on, the new left page is written in the next step
  const pg = S.pic
  if (pg?.wait) { pg.wait = false; pg.t0 = T + 0.35; showGen(T) }   // a new page: now it is painted
}
/* What the left page of a spread shows. While a spread is being made (blank, painting, or asking for the name)
   it is the box with its question; once it is done it looks exactly as the other one will see it: the memory
   written by hand, the name under it. So going back through your own book is going through theirs. */
function composerFor(i) {
  if (S.mode !== "write") return false
  if (realPages().length >= MAX_PAGES && S.step !== "name") return false   // the book is full: no box, no camera, only the pages
  const pg = S.pages[i]
  return !pg || pg.draft || pg.gen || pg.wait || (S.step === "name" && i === realPages().length - 1)
}
function applyLeft(i, T, instant = false) {
  const want = composerFor(i) ? "compose" : `page${i}`
  if (want === S.leftShown) return
  S.leftShown = want
  if (want === "compose") { clearHand(); show(S.compose, T); return }
  hide(S.compose, T)
  if (document.activeElement === el.field) el.field.blur()
  if (S.mode === "write") S.shareName = S.name
  showMemory(i, T, { instant })
}
/* the one who reads: a page's memory written on the left, the name under it */
function showMemory(i, T, { instant = false } = {}) {
  clearHand(); S.underAt = null; S.writeAt = null
  syncText(S.pages[i].text, T, { stagger: 1 })
  if (instant) for (const g of S.glyphs) g.start = T - 99
  if (S.shareName) writeName(S.shareName, T - 99)   // the name is simply there, on every page; only the memory is written
}

/* writing: the glyphs follow the text; what is kept stays, what is new is drawn, what is gone is lifted off */
function syncText(text, T, { stagger = 0 } = {}) {
  text = text.normalize("NFC").replace(/\s+/g, " ").replace(/^ /, "")
  const old = S.glyphs.filter((g) => g.die == null)
  let k = 0
  while (k < old.length && k < text.length && old[k].ch === text[k]) k++
  for (const g of old.slice(k)) g.die = T
  // one pen: a letter starts when the one before is nearly finished
  let at = T
  const prev = old.slice(0, k).reverse().find((g) => !g.space)
  if (prev && !prev.drawn) at = Math.max(at, prev.start + prev.total * 0.85)
  const fresh = []
  for (let i = k; i < text.length; i++) {
    const g = makeGlyph(text[i], i, el.glyphs)
    if (!g.space) {
      // typed faster than the pen writes: the pen hurries instead of falling behind
      const lag = at - T
      if (!stagger && lag > 0.12) { const k = 1 + (lag - 0.12) * 5; for (const p of g.paths) { p.off /= k; p.dur /= k } g.total /= k }
      g.start = at; at += g.total * (stagger ? 0.72 : 0.85)
    }
    fresh.push(g)
  }
  S.glyphs = [...old.slice(0, k), ...fresh, ...old.slice(k)]
  S.text = text
  S.lines = layout(S.glyphs)
  // every line centred on the page, the block a little above the middle
  const top = 360 - ((S.lines.length - 1) * LH) / 2
  S.lines.forEach((l, i) => { const dx = PAGE / 2 - l.w / 2 - X0; for (const g of l.items) { g.tx += dx; g.ty = top + i * LH } })
  for (const g of fresh) { g.x = g.tx; g.y = g.ty }
  S.typedAt = T
}

/* the name of the one who sent it: at the bottom of the page, centred, with a quick, uneven line under it */
const NAME_BASE = 712
function writeName(name, T) {
  const gs = [...name].map((ch, i) => makeGlyph(ch, i + 11, el.glyphs))
  let w = 0
  for (const g of gs) w += g.w + (g.space ? 0 : GAP * K)
  w -= GAP * K
  let x = PAGE / 2 - w / 2, at = T
  for (const g of gs) {
    g.tx = g.x = x; g.ty = g.y = NAME_BASE
    if (!g.space) { g.start = at; at += g.total * 0.8 }
    x += g.w + (g.space ? 0 : GAP * K)
  }
  S.nameGlyphs = gs.filter((g) => g.node)
  // the line: a little wave out to the right, then a short stroke back, as a hand does it
  const rnd = seeded(name.length * 13 + 5), x0 = PAGE / 2 - w / 2 - 10, x1 = PAGE / 2 + w / 2 + 14, y = NAME_BASE + 12
  const pts = []
  for (let k = 0; k <= 8; k++) pts.push([x0 + ((x1 - x0) * k) / 8, y + Math.sin(k * 1.7) * 1.4 + (rnd() - 0.5) * 1.6 - k * 0.25])
  pts.push([x1 - 6, y + 2.6], [x1 - 26, y + 3.8])
  let d = `M${f2(pts[0][0])} ${f2(pts[0][1])}`
  for (let i = 0; i < pts.length - 1; i++) { const a = pts[i - 1] || pts[i], b = pts[i], c = pts[i + 1], e = pts[i + 2] || c; d += `C${f2(b[0] + (c[0] - a[0]) / 6)} ${f2(b[1] + (c[1] - a[1]) / 6)} ${f2(c[0] - (e[0] - b[0]) / 6)} ${f2(c[1] - (e[1] - b[1]) / 6)} ${f2(c[0])} ${f2(c[1])}` }
  const path = svgEl("path", { d, class: "under" })
  el.lines.append(path)
  const len = path.getTotalLength()
  path.style.strokeDasharray = `${f2(len)} ${f2(len + 4)}`; path.style.strokeDashoffset = f2(len)
  S.nameLine = { el: path, len, at: at + 0.1, dur: len / 420 }
}
function clearName() { for (const g of S.nameGlyphs || []) g.node?.remove(); S.nameGlyphs = []; S.nameLine?.el.remove(); S.nameLine = null }

/* The box has two steps. First the memory; once it is sent (and painting), the box turns into "From …" for
   the name of the one who sends it, so the other one sees who it is from. Then it shows the memory again. */
const PH = { memory: "Write a memory you share…", name: "your name…" }
// the box says which memory comes next, so it is clear the book holds more than one
const NEXT = ["Write a memory you share…", "Add a second memory…", "Add a third memory…", "Add a fourth, last memory…", "Your book is full…"]
function setStep(step) {
  S.step = step
  el.field.placeholder = step === "memory" ? NEXT[Math.min(S.own ? realPages().length : 0, MAX_PAGES)] : PH[step]
  el.field.maxLength = step === "name" ? 40 : 160
  el.field.setAttribute("aria-label", step === "name" ? "Your name" : "A memory you share")
  el.send.setAttribute("aria-label", step === "name" ? "Add your name" : "Paint this memory")
  el.field.wrap = step === "name" ? "off" : "soft"   // a name is always one line
  autosize()
}
/* The caret: the system draws a hairline that is easy to lose, so the field hides it (caret-color: transparent)
   and draws its own, a little thicker and round at both ends. Where it stands is measured with a copy of the
   field's text up to the caret, laid out the same way; it stays solid while you type and blinks softly after. */
const caret = document.createElement("i"); caret.className = "caret"; caret.setAttribute("aria-hidden", "true")
const mirror = document.createElement("div"); mirror.className = "caret-mirror"; mirror.setAttribute("aria-hidden", "true")
el.field.parentElement.append(caret, mirror)
let caretKey = "", caretXY = [0, 0]
S.caretAt = 0
for (const ev of ["input", "keydown", "pointerdown", "focus", "select"]) el.field.addEventListener(ev, () => { S.caretAt = S.t })
document.addEventListener("selectionchange", () => { if (document.activeElement === el.field) S.caretAt = S.t })
function drawCaret(T) {
  const f = el.field, on = document.activeElement === f && !f.disabled && f.selectionStart === f.selectionEnd
  if (!on) { set(caret, "opacity", "0"); return }
  const key = [f.value, f.selectionEnd, f.clientWidth, f.wrap, f.scrollLeft, f.scrollTop, f.offsetLeft, f.offsetTop].join("|")
  if (key !== caretKey) {
    caretKey = key
    const cs = getComputedStyle(f)
    Object.assign(mirror.style, { width: f.clientWidth + "px", font: cs.font, letterSpacing: cs.letterSpacing, whiteSpace: f.wrap === "off" ? "pre" : "pre-wrap" })
    mirror.textContent = f.value.slice(0, f.selectionEnd)
    const mark = document.createElement("span"); mark.textContent = f.value.slice(f.selectionEnd) || "\u200b"
    mirror.append(mark)
    // in sub-pixels (offsetLeft rounds to whole ones), undoing the stage's scale
    const mr = mirror.getBoundingClientRect(), kr = mark.getClientRects()[0] || mark.getBoundingClientRect(), k = mirror.offsetWidth / (mr.width || 1)
    const x = (kr.left - mr.left) * k
    // after a letter its middle stands half a pixel past it; at the start of a line it stands just before the text
    caretXY = [f.offsetLeft + x - f.scrollLeft + (x < 0.5 ? -2.6 : -1), f.offsetTop + (kr.top - mr.top) * k - f.scrollTop]
  }
  set(caret, "transform", `translate(${f2(caretXY[0])}px, ${f2(caretXY[1] - 0.5)}px)`)
  // solid for half a second after anything you do, then on and off once a second, each change a short fade
  const u = T - S.caretAt
  const ph = u < 0.5 ? 0 : (u - 0.5) % 1.06, k = ph < 0.53 ? 1 - clamp((ph - 0.43) / 0.1, 0, 1) : clamp((ph - 0.96) / 0.1, 0, 1)
  set(caret, "opacity", f3(u < 0.5 ? 1 : k))
}
function autosize() {
  const f = el.field
  f.style.height = "24px"
  if (S.step === "name") { f.style.overflowY = "hidden"; return }   // the name: one line, however long the memory was
  const h = Math.min(f.scrollHeight, 72)   // up to three lines, then it scrolls
  f.style.height = `${h}px`
  f.style.overflowY = f.scrollHeight > 72 ? "auto" : "hidden"
}
function submit(text, T) {
  if (S.mode !== "write") return
  if (S.step === "name") {
    S.name = text.replace(/\s+/g, " ").trim().slice(0, 40)
    if (S.name) S.queued = { title: `Signed by ${S.name}`, sub: "It goes under your memories" }   // shown once the card at the top has gone
    // back to the start: an empty box, ready for the next memory
    el.field.value = ""
    setStep("memory")
    return
  }
  const n0 = realPages().length
  send(text, T)
  if (realPages().length === n0) return   // nothing new was sent
  S.memo = realPages().at(-1).text; el.field.value = ""
  if (!S.name) setStep("name"); else autosize()   // with a name already given, the box is simply empty again
}
function send(text, T) {
  if (S.mode !== "write" || busy()) return
  text = text.replace(/\s+/g, " ").trim()
  if (!text || S.pages.some((pg) => pg.text === text)) return
  // on a blank spread opened with "Add another memory": it is painted right here
  const here = S.pages[S.cur]
  if (here?.draft && !S.flip) {
    Object.assign(here, { draft: false, which: paint(text, S.made++, S.photo), text, t0: T + 0.35, p: 0, gen: true, photo: S.photo })
    if (LIVE) startPaint(here, S.photoFile)
    setPhoto(null); setCur(S.cur); S.rips = []; hide(S.copyBtn, T); showGen(T)
    if (S.step === "memory") el.field.placeholder = NEXT[Math.min(realPages().length, MAX_PAGES)]
    return
  }
  if (realPages().length >= MAX_PAGES) { showToast(copyToast, "Your book is full", "Four is all it holds. Send it", T); copyToast.hideAt = T + 2.6; return }
  const which = paint(text, S.made++, S.photo)
  // nothing is written on the page here (the one who gets the link sees it written); a new memory gets a new spread
  const page = { which, text, t0: T + 0.35, p: 0, gen: true, photo: S.photo }
  if (FILM === "write") { const f = filmPage("kitchen"); Object.assign(page, { glsl: f.glsl, look: f.look, lp: f.lp }) }
  if (LIVE) startPaint(page, S.photoFile)
  setPhoto(null)   // the photo belongs to this page now; the camera is free for the next one
  S.pages.push(page)
  if (S.step === "memory") el.field.placeholder = NEXT[Math.min(realPages().length, MAX_PAGES)]
  S.rips = []
  hide(S.copyBtn, T)
  if (S.pages.length === 1) { setCur(0); showGen(T) }
  else { page.wait = true; startFlip(S.pages.length - 1, T) }
}
/* the Memory Book skill: Claude paints the page; until it is back the page shows a blurred wash that slowly
   gathers, and if it cannot paint it, one of the book's own places stands in */
function startPaint(page, file) {
  Object.assign(page, { live: true, ready: false, chars: 0, which: -1 })
  paintMemory(page.text, file, (glsl) => { page.lp = livePaper(glsl) }, (n) => { page.chars = n })
    .then((r) => { Object.assign(page, r); page.ready = true })
    .catch((e) => { Object.assign(page, { glsl: null, lp: null, which: S.made % MEMORIES.length, ready: true, fallback: e?.code || "error" }) })
}
/* "Add another memory": the page turns to a new, blank spread, and everything builds up there */
function addPage(T) {
  if (S.mode !== "write" || busy()) return
  const d = S.pages.findIndex((pg) => pg.draft)
  if (d >= 0) { if (d !== S.cur) startFlip(d, T); return }
  if (realPages().length >= MAX_PAGES) return
  S.pages.push({ draft: true, text: "", which: 0, p: 0, gen: false })
  startFlip(S.pages.length - 1, T)
}
const painting = () => S.pages.some((pg) => pg.gen)
const busy = () => painting() || !!S.flip

function copyLink(T) {
  if (S.mode !== "write" || !realPages().length || busy()) return
  S.copiedAt = T; S.viewAt = T + 0.8
  hide(S.gen, T)
  showToast(copyToast, "Link copied", "This is what they will see", T)
  copyToast.hideAt = T + 2
}
/* The Memory Book skill: "Save and send" saves the book into this artifact (its book.json, the page itself
   stays as it is). The one who opens the artifact later reads the book; its owner can go on writing. */
async function saveBook(T) {
  if (S.mode !== "write" || !realPages().length || busy() || !S.name || S.saving) return
  const artifact = window.claude?.use ? await window.claude.use("artifact") : null
  const say = (title, sub) => { showToast(copyToast, title, sub, S.t); copyToast.hideAt = S.t + 3.2 }
  if (!artifact) { say("Saving is not available here", "Open the book in Claude to send it"); return }
  S.saving = true; S.copiedAt = T
  const state = { name: S.name, pages: realPages().map((pg) => ({ text: pg.text, which: pg.which, glsl: pg.glsl || null, palette: pg.palette || null, look: pg.look || null })) }
  try {
    await artifact.publish({ "book.json": { content: JSON.stringify(state), contentType: "application/json" } })
    say("Your book is saved", "Share this page to send it")
  } catch (e) {
    if (e?.code === "conflict") return   // a newer version is already loading
    say(e?.code === "not_writer" || e?.code === "not_granted" ? "This book is read-only for you" : "The book could not be saved", e?.code === "too_large" ? "It is too large to save" : e?.code === "capability_disabled" ? "Saving is not available here" : "Please try again in a moment")
  } finally { S.saving = false }
}
/* what the other one sees: the book, the memory writing itself, the place painting in */
function openShared(list, T, name = "") {
  S.mode = "view"
  S.shareName = name.replace(/\s+/g, " ").trim().slice(0, 40)
  hide(S.compose, T)
  if (document.activeElement === el.field) el.field.blur()
  clearHand()
  for (const u of UNDER) u.cur = 0
  S.text = ""
  hide(S.copyBtn, T)
  // the pages it was given, all of them already painted
  S.pages = list.map((m) => ({ ...m, t0: T, p: 1, gen: false, ready: true }))   // painted already: nothing loads again
  S.flip = null; setCur(0)
  S.writeAt = T + 0.9; S.writeText = list[0].text; S.underAt = null; S.leftShown = "page0"
}
const shareList = () => realPages().map((pg) => ({ text: pg.text, which: pg.which, glsl: pg.glsl || null, palette: pg.palette || null, look: pg.look || null, lp: pg.lp || null }))
function showRecipient(T) {
  if (S.mode === "view") return
  for (const pg of S.own) { pg.gen = false; pg.wait = false; pg.p = 1 }   // a picture still being painted is done at once
  S.own = realPages()
  S.flip = null
  hide(S.gen, T)
  openShared(realPages().length ? shareList() : MEMORIES.map((m, i) => ({ text: m.memory, which: i })), T, S.name)
}
function showWriter(T) {
  if (S.mode !== "view") return
  S.mode = "write"; S.writeAt = null
  S.pages = S.own; S.flip = null; setCur(Math.max(0, S.own.length - 1))
  S.askText = null; S.leftShown = null; S.shareName = S.name
  syncText("", T)
  show(S.compose, T)
  el.field.value = ""; autosize()
  if (S.pic && S.name) show(S.copyBtn, T)
}
function request(r, T) {
  if (r.type === "send") submit(r.text, T)
  else if (r.type === "text") { if (S.mode === "write") syncText(r.text, T) }
  else if (r.type === "copy") copyLink(T)
  else if (r.type === "save") saveBook(T)
  else if (r.type === "pageRecipient") showRecipient(T)
  else if (r.type === "pageWriter") showWriter(T)
  else if (r.type === "goto") { if (!busy()) startFlip(r.i, T) }
  else if (r.type === "nudge") S.nudgeAt = T
  else if (r.type === "addPage") { addPage(T); S.nudgeAt = T + 1.1 }
  else if (r.type === "sheet") sheetTo(1, T)
  else if (r.type === "unsheet") sheetTo(0, T)
  else if (r.type === "writeBack") { sheetTo(0, T); if (S.mode === "view") { if (SHARED.length) location.href = location.pathname; else showWriter(T) } }
}

/* ---------------- the film's script (write) ---------------- */
function typeAt(text, at, cps, T) {
  const n = Math.min(text.length, Math.floor(Math.max(0, T - at) * cps))
  if (T >= at && document.activeElement !== el.field) el.field.focus({ preventScroll: true })
  if (n !== S.film.typed) { S.film.typed = n; el.field.value = text.slice(0, n); autosize(); S.caretAt = T }
  return n === text.length
}
function filmWrite(T) {
  const F = FILM_WRITE, f = S.film
  if (S.mode !== "write") return
  if (!f.sent && T >= F.typeAt) {
    const sendAt = F.typeAt + F.memory.length / F.cps + 0.45
    if (typeAt(F.memory, F.typeAt, F.cps, T)) { S.sendDown = T > sendAt - 0.14; if (T >= sendAt) { f.sent = true; f.typed = -1; S.sendDown = false; submit(F.memory, T) } }
  }
  if (f.sent && !f.signed && T >= F.nameAt && S.step === "name") {
    const sendAt = F.nameAt + F.name.length / 10 + 0.45
    if (typeAt(F.name, F.nameAt, 10, T)) { S.sendDown = T > sendAt - 0.14; if (T >= sendAt) { f.signed = true; S.sendDown = false; submit(F.name, T); el.field.blur() } }
  }
  if (f.signed && !f.copied && T >= F.copyAt - 0.16) { S.pressing = true; if (T >= F.copyAt) { f.copied = true; S.pressing = false; copyLink(T) } }
}

/* ---------------- simulation ---------------- */
function step(dt, input) {
  S.t += dt
  const T = S.t
  if (DEMO && S.mode === "write") {
    // typed at about 15 characters a second, then Enter
    const text = MEMORIES[0].memory, n = Math.min(text.length, Math.floor(Math.max(0, T - 0.6) * 15))
    if (n > S.demo) { S.demo = n; el.field.value = text.slice(0, n); autosize() }
    if (S.demo === text.length && !S.pic && T > 0.6 + text.length / 15 + 0.5) submit(text, T)
  }
  if (FILM === "write") filmWrite(T)
  for (const r of S.req.splice(0)) request(r, T)
  for (const tu of TURNS) if (!tu.done && T >= tu[0]) { tu.done = true; startFlip(tu[1], T) }
  if (S.viewAt != null && T >= S.viewAt) { S.viewAt = null; openShared(shareList(), T, S.name) }
  if (S.writeAt != null && T >= S.writeAt) { S.writeAt = null; syncText(S.writeText, T, { stagger: 1 }) }

  // the painting of whichever page is being made
  for (const pg of S.pages) {
    if (!pg.gen || pg.wait) continue
    if (pg.live && !pg.ready) {
      // waiting for Claude: the bar creeps on with time and with what has been written so far, never to the end
      pg.p = Math.max(pg.p, Math.min(0.88, 0.6 * (1 - Math.exp(-Math.max(0, T - pg.t0) / 28)) + 0.28 * Math.min(1, (pg.chars || 0) / 9000)))
      continue
    }
    if (pg.live) {
      if (pg.readyAt == null) { pg.readyAt = T; pg.p0 = pg.p; if (pg.fallback) { S.queued = { title: "Painted from the book", sub: "Claude could not paint this one" } } }
      pg.p = mix(pg.p0, 1, EASE_OUT(clamp((T - pg.readyAt) / 3.2, 0, 1)))
    } else pg.p = clamp((T - pg.t0) / (pg.quick ? 4.5 : P.loadTime), 0, 1)
    if (pg.p >= 1) {
      pg.gen = false
      if (!S.gen.hidden && S.gen.hideAt == null) { genTitle.set("Ready to send", T); S.genHideAt = T + 2.6 }
      if (S.mode === "write" && S.name) show(S.copyBtn, T)   // the link only once they know who it is from
    }
  }
  const pic = S.pic

  // a leaf turning: dragged by the hand, or on its own
  const F = S.flip
  if (F) {
    if (F.drag) {
      const [fx] = toBook(input.x, input.y)
      const k = clamp(((F.x0 - fx) * F.dir) / 620, 0, 1)
      F.v = damp(F.v, (k - F.k) / dt, 18, dt); F.k = k
      if (!input.down) releaseFlip(T)
    } else {
      const u = clamp((T - F.at) / F.dur, 0, 1)
      F.k = mix(F.k0, F.target, F.soft ? EASE_OUT(u) : FLIP_EASE(u))
      if (u >= 1) landFlip(T)
    }
    if (S.flip) F.e = F.k
  }
  if (S.genHideAt != null && T >= S.genHideAt) { S.genHideAt = null; hide(S.gen, T) }
  settle(S.gen, T)
  for (const tt of [genToast, copyToast]) if (tt.id && tt.hideAt != null && T >= tt.hideAt) hideToast(tt)
  // one thing at a time at the top: a waiting toast comes when the painting card has gone
  if (S.queued && S.gen.hidden && S.gen.hideAt == null && !copyToast.id) { showToast(copyToast, S.queued.title, S.queued.sub, T); copyToast.hideAt = T + 2.4; S.queued = null }
  // the link: once something is painted and nothing is being made, and not while a new memory is being written
  const canAdd = S.mode === "write" && !!S.name && realPages().length && realPages().length < MAX_PAGES && !painting() && S.step === "memory" && !el.field.value.trim() && !S.pages[S.cur]?.draft
  if (canAdd) show(S.addBtn, T); else hide(S.addBtn, T)
  settle(S.addBtn, T)
  if (S.mode === "write" && realPages().length && !painting() && S.name) { const typed = el.field.value.replace(/\s+/g, " ").trim(); if (!typed || S.pages.some((pg) => pg.text === typed)) show(S.copyBtn, T); else hide(S.copyBtn, T) }
  settle(S.copyBtn, T)

  // inside the painting
  const [bx, by] = toBook(input.x, input.y)
  const downEdge = input.down && !S.wasDown
  S.wasDown = !!input.down
  const [sx, sy] = toSrc(bx, by)
  const inside = !!pic && !pic.gen && !S.flip && inPic(bx, by)
  // the one who reads turns the pages: drag a page across, or tap the outer edge (the left page anywhere)
  // (the one who writes too, through their own book; not while something is being painted)
  if (!S.flip && S.pages.length > 1 && !busy() && S.sheet.to !== 1) {
    const inBook = bx > 0 && bx < BOOK.w && by > 0 && by < BOOK.h
    if (downEdge && inBook && !(S.leftShown === "compose" && bx < PAGE)) S.cand = { x0: bx, y0: by }
    const C = S.cand
    if (C && input.down && Math.abs(bx - C.x0) > 10) {
      const dir = bx < C.x0 ? 1 : -1
      S.cand = null
      startFlip(S.cur + dir, T, { drag: true, x0: C.x0 })
    }
    if (C && !input.down) {
      S.cand = null
      if (Math.abs(bx - C.x0) < 8) { if (C.x0 > BOOK.w - 90) startFlip(S.cur + 1, T); else if (C.x0 < PAGE) startFlip(S.cur - 1, T) }
    }
  } else if (!input.down) S.cand = null
  S.ptr.k = damp(S.ptr.k, inside ? 1 : 0, 7, dt)
  if (inside) { S.ptr.x = damp(S.ptr.x, sx, 22, dt); S.ptr.y = damp(S.ptr.y, sy, 22, dt) }
  if (inside && downEdge && pic.which === 0 && sy < 306) S.shoot = { x: clamp(sx + 70, 680, 1000), y: Math.max(70, sy - 48), k: 0 }
  if (S.shoot.k >= 0) { S.shoot.k += dt / 0.95; if (S.shoot.k >= 1) S.shoot.k = -1 }
  for (const r of S.rips) r.age += dt
  S.rips = S.rips.filter((r) => r.age < 3.4)
  if (inside && pic.which === 1 && sy > 266) {
    const far = !S.ripAt || Math.hypot(sx - S.ripAt[0], (sy - S.ripAt[1]) * 2.2) > 36
    if (downEdge || far) { S.rips.push({ x: sx, y: sy, age: 0, amp: downEdge ? 1.5 : 0.6 }); S.ripAt = [sx, sy]; if (S.rips.length > 6) S.rips.shift() }
  } else S.ripAt = null

  // the hand
  for (const g of S.glyphs) if (g.node) { g.x = damp(g.x, g.tx, 20, dt); g.y = damp(g.y, g.ty, 20, dt) }
  S.glyphs = S.glyphs.filter((g) => { if (g.die != null && T - g.die > 0.2) { g.node?.remove(); return false } return true })
  const empty = !S.glyphs.some((g) => g.die == null && !g.space)
  if (!S.flip) applyLeft(S.cur, T)
  settle(S.compose, T)
  S.camPress = damp(S.camPress, S.camDown ? 1 : 0, 26, dt)
  // the send button is there while there is something new to paint
  const typed = el.field.value.trim()
  S.sendK = damp(S.sendK, S.mode === "write" && typed && (S.step === "name" || (!busy() && (realPages().length < MAX_PAGES || S.pages[S.cur]?.draft) && !S.pages.some((pg) => pg.text === typed.replace(/\s+/g, " ")))) ? 1 : 0, 13, dt)
  S.dotK = S.dotK.map((k, i) => damp(k, i === (S.flip && !S.flip.drag && S.flip.target ? S.flip.to : S.cur) ? 1 : 0, 14, dt))
  S.nameK = damp(S.nameK, S.step === "name" ? 1 : 0, 12, dt)
  const underNow = S.flip ? S.pages[S.flip.dir > 0 ? S.flip.to : S.flip.from] : S.pages[S.cur]
  S.emptyK = damp(S.emptyK, underNow && !underNow.draft ? 0 : 1, 6, dt)
  // the question of the spread you are on: the first asks for the favourite memory, the others for another one
  if (S.mode === "write" && !S.flip) { const want = S.step === "name" && !painting() ? SIGN : S.cur === 0 ? QUESTION : ANOTHER; if (want !== S.askText) { if (S.askText != null || want !== QUESTION) buildAsk(want, T); S.askText = want } }
  S.sendPress = damp(S.sendPress, S.sendDown ? 1 : 0, 26, dt)
  // the line under the words: while you write it reaches as far as the pen; for the one who reads it is drawn after the words, line by line
  const allDrawn = S.glyphs.length > 0 && S.glyphs.every((g) => g.space || g.drawn || g.die != null)
  if (allDrawn && S.underAt == null) S.underAt = T + 0.15
  if (S.leftShown !== "compose" && S.shareName && !S.nameGlyphs.length) writeName(S.shareName, T - 99)
  S.lines.forEach((l, i) => {
    let reach = 0
    for (const g of l.items) if (!g.space && (g.drawn || T >= g.start)) reach = Math.max(reach, g.tx + g.w - X0)
    const want = 0   // the memory is not underlined; only the name is
    const u = underline(i)
    u.cur = damp(u.cur, want, 5, dt)
  })
  for (let i = S.lines.length; i < UNDER.length; i++) UNDER[i].cur = damp(UNDER[i].cur, 0, 12, dt)
  S.copied = damp(S.copied, T - S.copiedAt < 1.9 ? 1 : 0, 14, dt)
  S.press = damp(S.press, S.pressing ? 1 : 0, 26, dt)
  S.infoPress = damp(S.infoPress, S.infoDown ? 1 : 0, 26, dt)
  S.photoK = damp(S.photoK, S.photo ? 1 : 0, 12, dt)
  S.lockK = damp(S.lockK ?? 0, S.mode === "write" && S.step === "memory" && painting() ? 1 : 0, 10, dt)   // the camera rests while a memory is painted
  S.addPress = damp(S.addPress ?? 0, S.addDown ? 1 : 0, 26, dt)
}

/* ---------------- drawing ---------------- */
function renderPlane(pic, p = pic.p) {
  const lp = paperOf(pic)
  if (lp) {
    const lk = { night: NIGHT, dawn: DAWN, day: DAY }[pic.look] || DAY
    Object.assign(lp.paper.post, lk)
    lp.paper.post.veil = lk.veil + (1 - p) * 0.25
    lp.paper.render({ uTime: S.t, uLoop: (TAU * (S.t % L)) / L, uRise: easeInOut(p), uPtr: [S.ptr.x, S.ptr.y, S.ptr.k] })
    return lp.canvas
  }
  const look = pic.which === 0 ? NIGHT : DAWN
  Object.assign(paper.post, look)
  paper.post.veil = look.veil + (1 - p) * 0.25
  const [topC, mid, glow] = MEMORIES[pic.which].sky.map((v) => oklch(...v))
  rips.fill(0)
  S.rips.forEach((r, i) => { rips[i * 4] = r.x; rips[i * 4 + 1] = r.y; rips[i * 4 + 2] = r.age; rips[i * 4 + 3] = r.amp })
  paper.render({
    uTime: S.t, uLoop: (TAU * (S.t % L)) / L, uWhich: pic.which, uRise: easeInOut(p),
    uTop: topC, uMid: mid, uGlow: glow, uStarK: P.stars, uSway: P.sway, uGlit: P.glitter,
    uPtr: [S.ptr.x, S.ptr.y, S.ptr.k],
    uShoot: [S.shoot.x, S.shoot.y, Math.max(0, S.shoot.k), S.shoot.k >= 0 ? 1 : 0],
    uRip: { v4: rips },
  })
  return glCanvas
}
// while Claude is still painting a page there is nothing to show yet: a soft, quiet wash of colour, blurred
function waitingWash(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, "oklch(0.8 0.05 262)"); g.addColorStop(0.5, "oklch(0.88 0.04 300)"); g.addColorStop(1, "oklch(0.86 0.045 80)")
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
}
function renderPic(pic) {
  if (pic.live && !pic.ready) { waitingWash(srcCtx, srcCanvas.width, srcCanvas.height); reveal(srcCanvas, pic.p, S.t, P.blur); return }
  const cv = renderPlane(pic)
  srcCtx.drawImage(cv, SRC.x * GK, SRC.y * GK, SRC.w * GK, SRC.h * GK, 0, 0, srcCanvas.width, srcCanvas.height)
  reveal(srcCanvas, pic.p, S.t, P.blur)
}

function draw() {
  const T = S.t, F = S.flip
  // the page under a turning leaf: going on, the next one; going back, still this one
  const under = F ? S.pages[F.dir > 0 ? F.to : F.from] : S.pages[S.cur]
  const pic = under && !under.draft ? under : null

  // the painting: it spreads from the heart of the place over the page (the reveal pass above)
  if (pic) renderPic(pic)
  set(el.pic, "opacity", pic ? "1" : "0")
  // the line in the middle while it loads
  const lt = $("loadingTxt"), lk = pic && pic.p < 1 ? clamp((T - pic.t0 + 0.3) / 0.4, 0, 1) * (1 - clamp((pic.p - 0.72) / 0.2, 0, 1)) : 0
  set(lt, "opacity", f3(lk))
  set(lt, "filter", `${lk < 1 ? blurOf((1 - lk) * 6) + " " : ""}drop-shadow(0 1px 8px oklch(0 0 0 / 0.16))`)
  // a shimmer runs through the words, left to right, every 1.6 s
  set(lt, "backgroundPosition", `${f2(130 - ((T % 1.6) / 1.6) * 160)}% 0`)

  drawGen(T, pic)
  drawDots(pic)
  drawLeaf(F)
  drawPager(T)
  drawSheet(T)

  // the hand: every stroke drawn the way the pen went
  for (const g of [...S.glyphs, ...S.nameGlyphs]) {
    if (!g.node) continue
    set(g.node, "transform", `translate(${f2(g.x)}px, ${f2(g.y)}px)`)
    if (g.die != null) { const k = clamp((T - g.die) / 0.18, 0, 1); set(g.node, "opacity", f3(1 - k)); set(g.node, "filter", blurOf(3 * k)); continue }
    if (g.drawn) continue
    let done = true
    for (const p of g.paths) {
      const u = clamp((T - g.start - p.off) / p.dur, 0, 1)
      if (u < 1) done = false
      if (p.dot) { set(p.el, "opacity", u > 0 ? "1" : "0"); continue }
      const e = 0.5 * u + 0.5 * (0.5 - 0.5 * Math.cos(Math.PI * u))   // a pen speeds up and slows down
      set(p.el, "strokeDashoffset", f2(p.len * (1 - e)))
    }
    if (done) { g.drawn = true; for (const p of g.paths) if (!p.dot) { p.el.style.strokeDasharray = ""; p.el.style.strokeDashoffset = "" } }
  }
  set(el.glyphs, "strokeWidth", f2(P.ink))
  if (S.nameLine) { const u = clamp((T - S.nameLine.at) / S.nameLine.dur, 0, 1); set(S.nameLine.el, "strokeDashoffset", f2(S.nameLine.len * (1 - (0.5 * u + 0.5 * (0.5 - 0.5 * Math.cos(Math.PI * u)))))) }
  UNDER.forEach((u) => { set(u.el, "strokeDasharray", `${f2(Math.min(u.cur, u.len))} ${f2(u.len + 10)}`); set(u.el, "opacity", u.cur < 0.5 ? "0" : "1") })

  // the prompt box, the question and its doodles, while the page is yours
  const vb = vis(S.compose, T)
  drawDoodles(T)
  set($("doodles"), "opacity", f3(vb.o)); set($("doodles"), "filter", blurOf(vb.b))
  set(el.compose, "visibility", vb.o < 0.003 ? "hidden" : "visible")
  set(el.compose, "opacity", f3(vb.o))
  const nu = clamp((T - S.nudgeAt) / 0.6, 0, 1), nudge = 1 + 0.04 * Math.sin(Math.PI * nu) * (1 - nu)   // a small "here" when you want to add one
  set(el.compose, "transform", `scale(${(vb.s * nudge).toFixed(4)})`)
  set(el.compose, "filter", blurOf(vb.b))
  set(el.cam, "transform", `scale(${f3(1 - 0.06 * S.camPress)})`)
  // an attached photo comes into the circle out of a blur, and the camera goes
  const pk = S.photoK
  set(el.cam.firstElementChild, "opacity", f3(1 - pk)); set(el.cam.firstElementChild, "filter", blurOf(pk * 5))
  set($("camPhoto"), "opacity", f3(pk)); set($("camPhoto"), "filter", blurOf((1 - pk) * 6)); set($("camPhoto"), "transform", `scale(${f3(1.12 - 0.12 * pk)})`)
  set($("camRing"), "opacity", f3(pk))
  // while a picture is being painted the box does not yet offer the next memory
  if (S.step === "memory") { const ph = painting() ? "Your memory is being painted…" : NEXT[Math.min(realPages().length, MAX_PAGES)]; if (el.field.placeholder !== ph) el.field.placeholder = ph }
  // and you cannot go into it until the picture is fully painted (the name can still be written meanwhile)
  const lock = S.mode === "write" && S.step === "memory" && painting()
  if (el.field.disabled !== lock) {
    if (lock && document.activeElement === el.field) el.field.blur()
    el.field.disabled = lock; el.cam.disabled = lock
  }
  // the morph into the name step: the camera goes, the box takes its room, "From" comes in front
  const nk = S.nameK
  set(el.cam, "width", `${f2(57 * (1 - nk))}px`)
  set(el.cam, "opacity", f3((1 - nk) * (1 - 0.45 * (S.lockK ?? 0))))
  set(el.cam, "filter", blurOf(nk * 6))
  set(el.compose, "gap", `${f2(12.6 * (1 - nk))}px`)
  set($("fromLbl"), "maxWidth", `${f2(58 * nk)}px`)
  set($("fromLbl"), "opacity", f3(nk))
  // the empty right page, before anything is painted on it
  set($("picEmpty"), "opacity", f3(S.emptyK * (S.mode === "write" ? 1 : 0)))
  const ord = ["Your memory will be painted here", "Your second memory will be painted here", "Your third memory will be painted here", "Your fourth memory will be painted here"]
  const emptyLine = ord[Math.min(3, F ? (F.dir > 0 ? F.to : F.from) : S.cur)]
  if ($("picEmptyTxt").textContent !== emptyLine) $("picEmptyTxt").textContent = emptyLine
  drawCaret(T)
  const k = S.sendK
  set(el.field, "marginRight", `${f2(43 * k)}px`)   // the words make room for it, and take the room back
  set(el.send, "visibility", k < 0.004 ? "hidden" : "visible")
  set(el.send, "opacity", f3(k))
  set(el.send, "filter", blurOf((1 - k) * 8))
  set(el.send, "transform", `scale(${((0.82 + 0.18 * k) * (1 - 0.06 * S.sendPress)).toFixed(4)})`)

  // the link, once the painting is done
  const vc = vis(S.copyBtn, T)
  set(el.copy, "visibility", vc.o < 0.003 ? "hidden" : "visible")
  set(el.copy, "opacity", f3(vc.o))
  set(el.copy, "transform", `scale(${(vc.s * (1 - 0.06 * S.press)).toFixed(4)})`)
  set(el.copy, "filter", blurOf(vc.b))
  // the add button beside it; the two stand centred together under the book
  const va = vis(S.addBtn, T), add = $("addBtn")
  set(add, "visibility", va.o < 0.003 ? "hidden" : "visible")
  set(add, "opacity", f3(va.o)); set(add, "filter", blurOf(va.b))
  set(add, "transform", `scale(${(va.s * (1 - 0.06 * S.addPress)).toFixed(4)})`)
  const wC = el.copy.offsetWidth, wA = add.offsetWidth, ka = va.o, W = wC + ka * (wA + 8)
  set(add, "left", `${f2(W / -2 + 600)}px`)
  set(el.copy, "left", `${f2(600 - W / 2 + ka * (wA + 8))}px`)
  const face = el.copyFace, [iLink, iCheck] = face.querySelector(".ic").children
  set($("copyLbl"), "opacity", f3(1 - S.copied)); set($("copiedLbl"), "opacity", f3(S.copied))
  // the pill takes the width of the words it shows, so both states sit in the middle with even padding
  COPY_W.long ||= $("copyLbl").offsetWidth; COPY_W.short ||= $("copiedLbl").offsetWidth
  if (COPY_W.long) set(face.querySelector(".lbl"), "width", `${f2(mix(COPY_W.long, COPY_W.short, S.copied))}px`)
  set(face, "background", `color-mix(in oklch, var(--blue) ${f2(S.copied * 100)}%, oklch(1 0 0))`)
  set(face, "color", `color-mix(in oklch, oklch(1 0 0) ${f2(S.copied * 100)}%, var(--gray-1200))`)
  set(iLink, "opacity", f3(1 - S.copied)); set(iCheck, "opacity", f3(S.copied))
  set(iLink, "transform", `scale(${f3(1 - 0.3 * S.copied)})`); set(iCheck, "transform", `scale(${f3(0.7 + 0.3 * S.copied)})`)

  for (const tt of [genToast, copyToast]) {
    if (!tt.id) continue
    tt.title.draw(T); tt.part.draw(T)
    if (tt.gen && pic) {
      const pct = `${Math.round(pic.p * 100)} % · `
      if (tt.pct.textContent !== pct) tt.pct.textContent = pct
      const k = tt.doneAt == null ? 0 : EASE_OUT(clamp((T - tt.doneAt) / 0.35, 0, 1))
      set(tt.arc, "strokeDasharray", `${f2(pic.p * RING)} ${f2(RING)}`)
      set(tt.arc, "opacity", f3(1 - k)); set(tt.bg, "opacity", f3(1 - k))
      set(tt.disc, "opacity", f3(k)); set(tt.tick, "opacity", f3(k))
      set(tt.disc, "transform", `translate(12px, 12px) scale(${f3(0.8 + 0.2 * k)}) translate(-12px, -12px)`)
    } else if (!tt.gen && tt.pct._s !== 1) { tt.pct._s = 1; tt.pct.textContent = ""; tt.arc.style.opacity = 0; tt.bg.style.opacity = 0; tt.disc.style.opacity = 1; tt.tick.style.opacity = 1 }
  }

  // the watercolour behind the book keeps to the scene's clock, so a recording (held clock) still shows it moving
  const bg = $("bg")
  if (bg.readyState >= 2 && bg.duration) {
    const want = T % bg.duration
    if (Math.abs(bg.currentTime - want) > 0.06 && Math.abs(bg.currentTime - want) < bg.duration - 0.06) bg.currentTime = want
    if (bg.paused) bg.play().catch(() => {})
  }

  // the print grain: a new place a few times a second
  if (P.printGrain !== grainAmount) { grainAmount = P.printGrain; makeGrain(P.printGrain) }
  const [gx, gy] = GRAIN_JUMPS[Math.floor(T * P.grainFps) % GRAIN_JUMPS.length]
  set($("grain"), "transform", `translate(${gx}px, ${gy}px)`)

  // the shadow of something outside the frame lies over everything, multiplied, moving very slowly
  set(el.veil, "opacity", f3(P.veil))
  const a = TAU * T / 26, b = TAU * T / 17
  set(el.veil, "transform", `translate(${f2((14 * Math.sin(a) + 5 * Math.sin(b)) * P.drift)}px, ${f2((8 * Math.cos(a * 0.5) + 4 * Math.sin(b)) * P.drift)}px)`)
}

function drawLeaf(F) {
  set(el.leaf, "visibility", F ? "visible" : "hidden")
  set(el.flipShade, "opacity", "0")
  if (!F) return
  const ang = F.dir > 0 ? -180 * F.e : -180 * (1 - F.e)
  set(el.leaf, "transform", `perspective(2600px) rotateY(${f2(ang)}deg)`)
  const up = Math.sin((Math.PI * -ang) / 180)   // 0 lying flat, 1 standing on the spine
  set($("leafDimF"), "opacity", f3(up * 0.55)); set($("leafDimB"), "opacity", f3(up * 0.45))
  // the shadow it throws on the half it is about to cover
  const right = ang > -90
  set(el.flipShade, "left", right ? "480px" : "0px")
  set(el.flipShade, "background", `linear-gradient(${right ? 90 : 270}deg, oklch(0.2 0.01 260 / 0.28), oklch(0.2 0.01 260 / 0) ${f2(30 + 70 * (1 - up))}%)`)
  set(el.flipShade, "opacity", f3(up))
}
const dotEls2 = Array.from({ length: MAX_PAGES }, (_, i) => {
  const b = document.createElement("button")
  b.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("aria-label", `Page ${i + 1}`)
  b.append(document.createElement("i"))
  b.addEventListener("pointerdown", (e) => e.stopPropagation())
  b.addEventListener("click", () => ask("goto", { i }))
  $("pager").append(b)
  return b
})
function drawPager(T) {
  // only the pages there are, and only once there is a second one
  const n = S.pages.length
  set($("pager"), "visibility", n < 2 ? "hidden" : "visible")
  dotEls2.forEach((b, i) => {
    set(b, "display", i < n ? "grid" : "none")
    b.classList.toggle("empty", i >= S.pages.length)
    const k = S.dotK[i] || 0
    set(b, "width", `${f2(12 + 12 * k)}px`)
    set(b.firstChild, "width", `${f2(6 + 12 * k)}px`)
    set(b.firstChild, "background", i >= S.pages.length ? "none" : `oklch(0.3 0.01 260 / ${f3(0.3 + 0.55 * k)})`)
    b.setAttribute("aria-selected", i === S.cur ? "true" : "false")
  })
}

/* ---------------- the sheet behind the i ----------------
   As on tutundzhian.com (measured there): one value drives it, cubic-bezier(.395,.023,.592,1.038) over 607 ms;
   the card is clipped into a pill in its middle while it closes, the white layer fades with it, and the close
   button comes 300 ms later from 85 %. Same as in the Memory Letter. */
const SHEET_EASE = bezier(0.395, 0.023, 0.592, 1.038), SHEET_DUR = 0.607
const BTN_IN_O = bezier(0.051, 0.071, 0.593, 1.034), BTN_IN_S = bezier(0.211, 0.099, 0.489, 0.844)
const BTN_OUT_O = bezier(0.026, -0.096, 0.456, 0.803), BTN_OUT_S = bezier(0.142, 0.265, 0.636, 0.98)
const sheetP = (T) => mix(S.sheet.from, S.sheet.to, SHEET_EASE(clamp((T - S.sheet.at) / SHEET_DUR, 0, 1)))
function sheetBtn(T) {
  const B = S.sheetBtn, open = B.to === 1
  const uo = clamp((T - B.at - (open ? 0.3 : 0.293)) / (open ? 0.257 : 0.241), 0, 1)
  const us = clamp((T - B.at - (open ? 0.298 : 0.321)) / (open ? 0.257 : 0.243), 0, 1)
  return { o: mix(B.o, B.to, (open ? BTN_IN_O : BTN_OUT_O)(uo)), s: mix(B.s, open ? 1 : 0.85, (open ? BTN_IN_S : BTN_OUT_S)(us)) }
}
function sheetTo(to, T) {
  if (S.sheet.to === to) return
  const b = sheetBtn(T)
  S.sheet = { from: sheetP(T), to, at: T }
  S.sheetBtn = { o: b.o, s: b.s, to, at: T }
  if (to === 1 && document.activeElement === el.field) el.field.blur()
}
let clipKey = ""
function drawSheet(T) {
  const p = sheetP(T), up = S.sheet.to === 1 || p > 0.0005
  set($("sheetLayer"), "display", up ? "flex" : "none")
  set($("info"), "transform", `scale(${f3(1 - 0.06 * S.infoPress)})`)
  if (!up) return
  set($("sheetLayer"), "opacity", f3(p))
  const k = 1 - p, W0 = 411, H0 = 680
  const ix = k * 0.33 * W0, iy = k * (H0 / 2 - 28), w = W0 - 2 * ix, h = H0 - 2 * iy
  const key = f2(ix) + "|" + f2(iy)
  if (key !== clipKey) { clipKey = key; $("sheet").style.clipPath = `path("${shiftPath(squircle(w, h, 30 + 70 * k), ix, iy)}")` }
  const b = sheetBtn(T)
  set($("sheetClose"), "opacity", f3(b.o))
  set($("sheetClose"), "transform", `scale(${b.s.toFixed(4)})`)
  set($("sheetClose"), "visibility", b.o < 0.003 ? "hidden" : "visible")
}
const shiftPath = (d, dx, dy) => d.replace(/([ML]) (-?[\d.]+) (-?[\d.]+)/g, (_, c, x, y) => `${c} ${(+x + dx).toFixed(3)} ${(+y + dy).toFixed(3)}`)
// the signature, in the same hand as the book
;(() => { let x = 4; for (const [i, ch] of [..."Gabriel Obholz"].entries()) { const g = makeGlyph(ch, i + 5, $("sign")); if (!g.node) { x += g.w; continue } g.node.setAttribute("transform", `translate(${f2(x)} 32) rotate(-3)`); for (const p of g.paths) { p.el.style.strokeDasharray = ""; p.el.style.strokeDashoffset = ""; p.el.style.opacity = "" } x += g.w + GAP * K } $("sign").classList.add("ink") })()

/* ---------------- no loop: the real pointer from the first frame ---------------- */
const scene = {
  loop: 1e9,
  idle: 1e15,
  reset,
  step: (dt, input) => step(dt, input),
  draw,
  script: () => ({ x: -999, y: -999, down: false, type: "arrow", visible: false }),
  cursorFor(real) {
    const [bx, by] = toBook(real.x, real.y)
    if (S.mode === "write" && bx > 110 && bx < 440 && by > 661 && by < 724) return "text"
    return "default"
  },
}

/* ---------------- the real controls ---------------- */
const ask = (type, extra) => S.req.push({ type, ...extra })
// the whole left page is the line to write on
// the box takes its own clicks; anywhere else on the left page puts you in the box too
el.left.addEventListener("pointerdown", (e) => {
  if (S.mode !== "write" || S.leftShown !== "compose") return   // a finished page can be turned like any other
  e.stopPropagation()
  if (el.compose.contains(e.target)) return
  requestAnimationFrame(() => { el.field.focus(); const n = el.field.value.length; el.field.setSelectionRange(n, n) })
})
el.compose.addEventListener("submit", (e) => { e.preventDefault(); ask("send", { text: el.field.value }) })
// the camera: pick a photo of the place; it shows in the circle and goes with the next memory
function setPhoto(url, file = null) {
  S.photo = url; S.photoFile = file
  if (url) $("camPhoto").src = url
  el.cam.setAttribute("aria-label", url ? "Change the photo" : "Attach a photo of the place")
}
el.cam.addEventListener("click", () => { if (S.mode === "write" && S.step === "memory") $("camFile").click() })
$("camFile").addEventListener("change", () => {
  const f = $("camFile").files?.[0]
  if (f && f.type.startsWith("image/")) setPhoto(URL.createObjectURL(f), f)
  $("camFile").value = ""
})
// add another memory: the box takes you, with a little nudge
$("addBtn").addEventListener("pointerdown", (e) => { e.stopPropagation(); S.addDown = true })
for (const ev of ["pointerup", "pointerleave", "pointercancel"]) $("addBtn").addEventListener(ev, () => { S.addDown = false })
$("addBtn").addEventListener("click", () => { el.field.focus(); ask("addPage") })
el.send.addEventListener("pointerdown", () => { S.sendDown = true })
for (const ev of ["pointerup", "pointerleave", "pointercancel"]) el.send.addEventListener(ev, () => { S.sendDown = false })
el.cam.addEventListener("pointerdown", () => { S.camDown = true })
for (const ev of ["pointerup", "pointerleave", "pointercancel"]) el.cam.addEventListener(ev, () => { S.camDown = false })
el.field.addEventListener("input", () => { if (/\n/.test(el.field.value)) el.field.value = el.field.value.replace(/\n+/g, " "); autosize() })
el.field.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); ask("send", { text: el.field.value }) }
  else if (e.key === "Escape") { el.field.blur(); e.preventDefault() }
})
// the i, and closing its sheet (the button, a press on the white around it, Esc)
for (const n of ["info", "sheetLayer"]) $(n).addEventListener("pointerdown", (e) => e.stopPropagation())
$("info").addEventListener("pointerdown", () => { S.infoDown = true })
for (const ev of ["pointerup", "pointerleave", "pointercancel"]) $("info").addEventListener(ev, () => { S.infoDown = false })
$("info").addEventListener("click", () => ask(S.sheet.to === 1 ? "unsheet" : "sheet"))
$("sheetClose").addEventListener("click", () => ask("unsheet"))
$("sheetLayer").addEventListener("pointerdown", (e) => { if (e.target.id === "sheetLayer" || e.target.id === "sheetCol") ask("unsheet") })
$("writeBack").addEventListener("click", (e) => { e.preventDefault(); ask("writeBack") })
// a new tab, never this page: opened by script where that works, else the link itself (target=_blank) does it
$("ravaLink").addEventListener("click", (e) => { let w = null; try { w = window.open("https://www.ravalabs.com", "_blank", "noopener,noreferrer") } catch {} if (w) e.preventDefault() })
addEventListener("keydown", (e) => { if (e.key === "Escape" && S.sheet.to === 1) { e.preventDefault(); ask("unsheet") } })
// the arrow keys and the wheel turn the pages too (not while you type)
addEventListener("keydown", (e) => {
  if (document.activeElement === el.field || S.sheet.to === 1) return
  if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); ask("goto", { i: S.cur + (e.key === "ArrowRight" ? 1 : -1) }) }
})
let wheelAt = 0
dom.stage.addEventListener("wheel", (e) => {
  if (S.pages.length < 2 || Math.abs(e.deltaX) + Math.abs(e.deltaY) < 6 || performance.now() - wheelAt < 700) return
  e.preventDefault(); wheelAt = performance.now()
  ask("goto", { i: S.cur + ((Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) > 0 ? 1 : -1) })
}, { passive: false })
el.copy.addEventListener("pointerdown", (e) => { e.stopPropagation(); S.pressing = true })
for (const ev of ["pointerup", "pointerleave", "pointercancel"]) el.copy.addEventListener(ev, () => { S.pressing = false })
el.copy.addEventListener("click", () => {
  if (!realPages().length || busy() || !S.name) return
  if (LIVE) { ask("save"); return }
  const q = new URLSearchParams()
  for (const pg of realPages()) { q.append("m", pg.text); q.append("p", pg.which) }
  if (S.name) q.set("n", S.name)
  navigator.clipboard?.writeText(`${location.origin}${location.pathname}?${q}`).catch(() => {})
  ask("copy")
})

window.StyleKit?.panel?.("Pages", {
  writer: { type: "action", label: "Writer: the empty line" },
  recipient: { type: "action", label: "Recipient: the link" },
}, null, { onAction: (path) => ask(path === "writer" ? "pageWriter" : "pageRecipient") })

window.StyleKit?.panel?.("Sketchbook", {
  loadTime: [9, 2, 16, 0.1], blur: [46, 0, 80, 1], pen: [640, 200, 1600, 10], ink: [1.8, 0.8, 3, 0.05],
  stars: [1, 0, 2, 0.01], sway: [1, 0, 2.5, 0.01], glitter: [1, 0, 2, 0.01], veil: [0.5, 0, 1, 0.01], drift: [1, 0, 2, 0.01], printGrain: [0.35, 0, 1.5, 0.01], grainFps: [8, 0, 24, 1],
  reset: { type: "action" },
}, (v) => Object.assign(P, v), { onAction: () => scene.reset() })

if (FILM) {
  // the film holds the clock: every frame it asks for one moment; going back starts the book again
  const IDLE = { x: -999, y: -999, down: false }, DT = 1 / 120
  reset()
  window.filmSeek = (ms) => {
    const t = Math.max(0, ms / 1000)
    if (t < S.t - 1e-6) reset()
    for (let i = 0; S.t + DT <= t + 1e-9 && i < 24000; i++) step(DT, IDLE)
    draw()
  }
  // when the question and its doodles are done (for timing the film)
  window.filmInk = () => ({ ask: Math.max(...ASK_INK.map((g) => g.start + g.total / 1.8)), doodles: Math.max(...DOODLE_INK.map((d) => d.at + d.dur)) })
  window.filmReady = true
} else {
  const handle = play(scene, dom)
  handle.touch()   // it is yours from the first frame: no demo, no loop
}

if (LIVE) {
  // the button says what it does here; the sheet has no "write one back" (that needs the skill)
  $("copyLbl").textContent = "Save and send to a friend"
  $("copiedLbl").textContent = "Book saved"
  el.copy.setAttribute("aria-label", "Save the book to send it to a friend")
  $("writeBack").parentNode.textContent = "Take your time with it, turn the pages. Nothing here needs an answer."
  // the one who made it goes on writing; everyone else reads
  if (BOOK_STATE?.pages?.length) window.claude?.use?.("user").then((u) => u?.canEdit?.()).then((ok) => { if (ok) ask("pageWriter") }).catch(() => {})
}
