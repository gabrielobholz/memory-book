/*
  Shared runtime of the scene: the 4:3 stage, a demo cursor, and a player
  that runs the same simulation either from a script (the loop that gets
  recorded) or from the real pointer.

  The simulation advances in fixed steps and restarts with every loop, so a
  frame depends on nothing but its time. That is what makes the loop exact.
*/
export const W = 1200, H = 900
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
export const mix = (a, b, t) => a + (b - a) * t
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
export const easeOut = (t) => 1 - Math.pow(1 - t, 3)
export function seeded(seed) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

export function fitStage() {
  const frame = document.getElementById("frame"), stage = document.getElementById("stage")
  const fit = () => {
    const s = Math.min(innerWidth / W, innerHeight / H)
    frame.style.width = W * s + "px"; frame.style.height = H * s + "px"
    stage.style.transform = `scale(${s})`
  }
  fit(); addEventListener("resize", fit)
  return { frame, stage }
}

/* A path for the demo pointer: keys are [ms, x, y, ease?]. Between two keys
   the pointer eases; `down` and `type` come from their own lists of [ms, value]. */
export function track(keys) {
  return (t) => {
    if (t <= keys[0][0]) return [keys[0][1], keys[0][2]]
    for (let i = 1; i < keys.length; i++) {
      if (t <= keys[i][0]) {
        const a = keys[i - 1], b = keys[i]
        const u = (b[3] || easeInOut)((t - a[0]) / (b[0] - a[0]))
        return [mix(a[1], b[1], u), mix(a[2], b[2], u)]
      }
    }
    const l = keys[keys.length - 1]
    return [l[1], l[2]]
  }
}
export const stepped = (keys) => (t) => { let v = keys[0][1]; for (const k of keys) if (t >= k[0]) v = k[1]; return v }

const HOT = { arrow: [7, 5], openhand: [16, 16], closedhand: [16, 16], pointinghand: [13, 6] }
export function makeCursor(stage) {
  const el = document.createElement("div")
  el.className = "demo-cursor"
  // the pictures load only once the demo cursor is first shown (a scene that is live from the start never needs them)
  el.innerHTML = Object.keys(HOT).map((k) => `<img data-type="${k}" data-src="./assets/cursors/${k}.png" width="${k === "arrow" ? 28 : 32}" height="${k === "arrow" ? 40 : 32}" alt="">`).join("")
  stage.append(el)
  const imgs = [...el.querySelectorAll("img")]
  return {
    el,
    set(x, y, type, visible = true) {
      const h = HOT[type] || HOT.arrow
      el.style.transform = `translate(${(x - h[0]).toFixed(2)}px, ${(y - h[1]).toFixed(2)}px)`
      el.style.opacity = visible ? 1 : 0
      if (visible) for (const i of imgs) if (!i.src) i.src = i.dataset.src
      for (const i of imgs) i.style.display = i.dataset.type === type ? "block" : "none"
    },
  }
}

/* scene: { loop, reset(), step(dt, input, t), draw(input, t), script(t) -> {x, y, down, type}, cursorFor?(input) } */
export function play(scene, { frame, stage }) {
  const DT = 1 / 120
  const cursor = makeCursor(stage)
  let simT = 0, origin = null, live = false, lastInput = 0
  const real = { x: W / 2, y: H / 2, down: false }
  // every pointer event gets its own step, so a press and release within one frame is not lost
  const queue = []
  const toStage = (e) => {
    const r = frame.getBoundingClientRect(); real.x = ((e.clientX - r.left) / r.width) * W; real.y = ((e.clientY - r.top) / r.height) * H
    if (queue.length < 240) queue.push({ x: real.x, y: real.y, down: e.type === "pointerdown" ? true : e.type === "pointerup" || e.type === "pointercancel" ? false : real.down })
  }
  stage.addEventListener("pointerdown", (e) => {
    real.down = true; toStage(e); lastInput = performance.now()
    if (!live) { live = true; stage.classList.add("is-live") }
    stage.setPointerCapture(e.pointerId)
  })
  stage.addEventListener("pointermove", (e) => {
    toStage(e)
    // scenes that react to a mere hover take over as soon as the real pointer moves
    if (scene.hoverLive && !live && e.isTrusted) { live = true; stage.classList.add("is-live") }
    if (live) lastInput = performance.now()
  })
  const up = (e) => { real.down = false; toStage(e); lastInput = performance.now() }
  stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up)

  scene.reset()
  function frameTick(now) {
    if (origin == null) origin = 0
    if (live) {
      // the real pointer drives the same steps; hand back to the loop after a while without input
      const steps = Math.min(12, Math.max(1, Math.round((now - (frameTick.last ?? now)) / (DT * 1000))))
      for (const ev of queue.splice(0)) scene.step(DT, ev, -1)
      for (let i = 0; i < steps; i++) scene.step(DT, real, -1)
      scene.draw(real, -1)
      const type = scene.cursorFor ? scene.cursorFor(real) : "default"
      stage.style.cursor = type
      cursor.set(0, 0, "arrow", false)
      if (!real.down && now - lastInput > (scene.idle ?? 4000)) { live = false; stage.classList.remove("is-live"); stage.style.cursor = ""; origin = now; simT = 0; scene.reset() }
    } else {
      queue.length = 0
      const t = (now - origin) % scene.loop
      if (t < simT) { scene.reset(); simT = 0 }
      let input = scene.script(simT)
      while (simT + DT * 1000 <= t + 1e-6) { input = scene.script(simT); scene.step(DT, input, simT); simT += DT * 1000 }
      input = scene.script(t)
      scene.draw(input, t)
      cursor.set(input.x, input.y, input.type || "arrow", input.visible !== false)
    }
    frameTick.last = now
    requestAnimationFrame(frameTick)
  }
  requestAnimationFrame(frameTick)
  // for scenes with their own controls (a text field, buttons): input that never reaches the stage's pointer listeners
  return {
    touch() { lastInput = performance.now(); if (!live) { live = true; stage.classList.add("is-live") } },
    get live() { return live },
  }
}
