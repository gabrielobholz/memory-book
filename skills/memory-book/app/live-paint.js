/*
  Live painting for the Memory Book skill.

  Published as a claude.ai Artifact, the book asks Claude itself (the `sample` capability, on the viewer's
  own account) to paint each memory: the memory is the prompt, an attached photo the reference, and the rules
  are the ones of design-system/PAINTED.md. Claude answers with a GLSL `scene(p)` for paper.js, a palette
  and a look; the page compiles it into its own paper. If it does not compile, Claude gets the error and one
  more try; if that fails too, the page paints one of the book's own places instead.

  In the gallery (no memory-book meta tag) none of this runs: the walkthrough keeps its two painted places.
*/
import { SCENE } from "./letter-scenes.js"

export const LIVE = !!document.querySelector('meta[name="memory-book"]')   // only the skill's page carries this

/* what the generated scene may use besides paper.js's own head (uTime, W, H, helpers) */
export const LIVE_HEAD = `
uniform float uLoop;   // 0..2π, one cycle every 22 s
uniform float uRise;   // 0..1 while the painting comes alive
uniform vec3 uPtr;     // pointer x, y in stage px, and its presence 0..1
`

const RULES = `Style: a painted miniature (rules of the book's design system):
- One warm light against one cool shade. Light is warmer or cooler, never just brighter or darker: mix(shade, sun, lit) with a cream-yellow sun and a lavender shade. No black anywhere; the deepest tone is ink blue (about oklch(0.16 0.035 265)). Form and cast shadow fall into the same shade (use paintLight). Light comes from the upper left and has structure (leaves, window bars, dapple), never a smooth spot. Highlights turn cream, not orange.
- Every surface is noise at several scales: 2-3 tones mixed with fbm, fine grain, grit. Wood: planks with floor() and stretched noise grain. Sand: stippled grains. Grass: clumps and blades. Everything sits on a soft contact shadow. Objects a little bigger than the world, like a miniature.
- Water: crests from 1 - |sin| octaves rotated by mat2(1.6, 1.2, -1.2, 1.6); colour painted by depth; a little sparkle.
- Leave the camera to the book: it adds focus, halation, mist, an ink-to-cream grade, grain and paper. Do not add vignettes, grain or borders yourself.
- Everything breathes in slow layered rhythms through uLoop with whole-number frequencies (sin(uLoop * 2.0)); something always moves by itself: dust in the light, birds, smoke, fireflies, water, leaves.
- One gesture of the pointer means something (uPtr.xy, presence uPtr.z): stars brighten near it, water rings, grass leans, a lamp glows warmer. Nothing happens when uPtr.z is 0.
- uRise goes from 0 to 1 while the picture arrives: let lights, stars or the sun come up with it, and be complete at 1.
- Calm over spectacle. No text, letters, labels or UI in the picture.
- Never people: no figures, faces, hands, silhouettes, or shadows of people. Show only the place, its light and time of day, and what was left there (a blanket, two cups, a bicycle, a candle).`

function prompt(memory, hasPhoto, previous) {
  return `You paint one page of a small "memory book" that someone sends to a person they love. On each page one memory they share becomes the place where it happened, as a small living painting.

The memory, written by the sender:
"""${memory.replace(/"""/g, "'''")}"""
${hasPhoto ? "\nThe attached photo shows the real place. Take the place, its light, season and colours from it. Never paint the people in it.\n" : ""}
Reply with only a JSON object, nothing before or after it:
{"title": "<2-4 words naming the place>", "look": "night" | "dawn" | "day", "palette": ["oklch(L C H)", ... exactly 7 colours that carry this picture, light to dark], "scene": "<GLSL>"}

"scene" is GLSL ES 3.00 source that defines vec3 scene(vec2 p). It returns the colour (0..1 RGB) of the stage pixel p: x to the right, y DOWN, in px of a 1200 × 900 stage. Paint the whole area x 560..1090, y 0..660. The page shows the portrait cut x 642..1004, y 0..580 (centre x 823), so compose for that portrait: the main subject or horizon around y 300..380, sky above it, ground below.

Already declared, do not declare them again: uniform float uTime (seconds); ${LIVE_HEAD.trim().replace(/\n/g, " ")}; the constants W, H, PI, TAU; and the functions hash12(vec2), hash22(vec2), vnoise(vec2), fbm(vec2), fbm3(vec2), sat(float), remap(float a, float b, float x), rot(float angle) -> mat2, sdBox(vec2 p, vec2 b), sdRound(vec2 p, vec2 b, float r), sdSeg(vec2 p, vec2 a, vec2 b), smin(float a, float b, float k), paintLight(vec3 albedo, float lit, vec3 sunCol, vec3 shadeCol), tooth(vec2 p).
Declare your own constants and helper functions above scene(). No #version line, no precision line, no other uniforms, no textures, no main(). Keep it fast: at most about 40 loop iterations per pixel in total, so it runs at 60 frames a second.

${RULES}

A finished example of this style follows. It paints two places in one shader and uses uniforms of its own (uWhich, uTop, uStarK and others) that you do NOT have: learn from its technique, write your own scene with only the uniforms above.

${SCENE}
${previous ? `\nYour previous answer did not compile. The error was:\n${previous.error}\n\nYour previous scene was:\n${previous.scene}\n\nFix it and answer again with the whole JSON object.` : ""}`
}

const clean = (s) => String(s || "").replace(/^\s*#version.*$/gm, "").replace(/^\s*precision .*$/gm, "")
const goodColour = (c) => typeof c === "string" && /^oklch\(\s*[\d.]+%?\s+[\d.]+\s+[\d.]+\s*(\/\s*[\d.]+%?)?\)$/.test(c.trim())

/*
  paintMemory(memory, photo, compile, onProgress) → { glsl, palette, look, title } or throws.
  compile(glsl) must build the scene (throwing on a shader error) so a broken answer gets one fix round.
*/
export async function paintMemory(memory, photo, compile, onProgress = () => {}) {
  const claude = window.claude
  const sample = claude?.use ? await claude.use("sample") : null
  if (!sample) throw Object.assign(new Error("Painting is not available here"), { code: "unavailable" })
  let images
  if (photo) {
    const lim = await sample.limits().catch(() => null)
    if (lim?.images && lim.images.mediaTypes.includes(photo.type) && photo.size <= lim.images.maxInputBytes) images = [photo]
  }
  let previous = null
  for (let round = 0; round < 2; round++) {
    const out = await sample.json(prompt(memory, !!images, previous), {
      modelTier: "complex", images, cache: false,
      onText: ({ text }) => onProgress(text.length),
    })
    const glsl = clean(out?.scene)
    if (!/vec3\s+scene\s*\(\s*vec2/.test(glsl)) { previous = { error: "There was no function vec3 scene(vec2 p).", scene: glsl.slice(0, 6000) }; continue }
    try {
      compile(glsl)
    } catch (e) {
      previous = { error: String(e.message || e).slice(0, 1200), scene: glsl.slice(0, 12000) }
      continue
    }
    const palette = Array.isArray(out.palette) ? out.palette.filter(goodColour).slice(0, 7) : []
    return { glsl, palette: palette.length === 7 ? palette.map((c) => c.trim()) : null, look: ["night", "dawn", "day"].includes(out.look) ? out.look : "day", title: String(out.title || "").slice(0, 60) }
  }
  throw Object.assign(new Error("The painting did not compile"), { code: "compile" })
}
