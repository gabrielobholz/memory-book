/*
  The two memories of the Memory Letter, painted by hand as one shader:
  the meadow under the stars and the pier at dawn. There are never people
  in them, only the place and what was left there (a blanket and a candle
  jar, two cups where the pier ends).
*/
import { palette } from "./paper.js"

export const pal = palette({
  lanC: [0.93, 0.115, 78], grassA: [0.3, 0.065, 172], grassB: [0.4, 0.09, 148],
  blanketA: [0.52, 0.13, 28], blanketB: [0.87, 0.04, 85],
  fireC: [0.94, 0.17, 112], starCool: [0.95, 0.03, 240], starWarm: [0.975, 0.05, 85],
  sunC: [0.99, 0.045, 95], woodA: [0.38, 0.045, 340], woodB: [0.5, 0.06, 45], inkC: [0.21, 0.04, 285],
})

export const SCENE = pal.glsl + `
uniform vec3 uTop, uMid, uGlow;     // the sky of the chosen orb
uniform float uLoop, uWhich, uRise, uStarK, uSway, uGlit;
uniform vec3 uPtr;                  // x, y, presence
uniform vec4 uShoot;                // x, y, progress, on
uniform vec4 uRip[6];               // x, y, age, strength

const vec2 FIG = vec2(823.0, 329.0);
const vec2 LAN = vec2(820.0, 344.0);
const float HY = 258.0;             // the horizon of the dawn
const float PE = 334.0;             // where the pier ends

float cap(vec2 p, vec2 a, vec2 b, float r) { return sdSeg(p, a, b) - r; }

/* ================= the meadow, at night ================= */
float crest(float x) { return 334.0 - 14.0 * sin((x - 640.0) * 0.0078) - 4.0 * sin(x * 0.031 + 1.0); }

vec3 starLayer(vec2 p, float s, float seed, float keepK, float size, float band) {
  vec2 id = floor(p / s);
  vec2 h = hash22(id + seed);
  if (hash12(id * 1.7 + seed + 3.1) > keepK + 0.45 * band) return vec3(0.0);
  vec2 pos = (id + 0.22 + 0.56 * h) * s;
  vec2 dp = p - pos;
  float b = 0.3 + 0.7 * hash12(id + seed + 9.4);
  float born = hash12(id + seed + 5.2) * 0.75;           // they come out one after the other
  float vis = smoothstep(born, born + 0.25, uRise);
  float tw = 0.74 + 0.26 * sin(uLoop * (2.0 + floor(h.x * 5.0)) + h.y * TAU);
  vec2 dq = pos - uPtr.xy;
  float np = uPtr.z * exp(-dot(dq, dq) / (2.0 * 62.0 * 62.0));   // the ones you point at
  float r = size * (0.55 + 0.75 * b) * (1.0 + 0.7 * np);
  float I = exp(-dot(dp, dp) / (r * r)) * (b * tw + np * 1.1);
  if (size > 1.6) I += (exp(-abs(dp.x) / (r * 2.6)) * exp(-abs(dp.y) / 0.55) + exp(-abs(dp.y) / (r * 2.6)) * exp(-abs(dp.x) / 0.55)) * 0.3 * (b * tw + np);
  return mix(starCool, starWarm, h.y) * I * vis * uStarK;
}

vec3 nightSky(vec2 p, float cy) {
  float v = sat((cy - p.y) / (cy - 62.0));
  vec3 c = mix(uMid, uTop, smoothstep(0.08, 0.95, v));
  float hump = exp(-v * v * 9.0) * (0.35 + 0.65 * exp(-pow((p.x - 900.0) / 190.0, 2.0)));
  c = mix(c, uGlow, hump * 0.66);
  c *= 0.93 + 0.14 * fbm3(p * vec2(0.006, 0.016) + 4.0);
  // the band of the galaxy
  float dist = dot(p - vec2(800.0, 172.0), vec2(0.53, 0.848));
  float band = exp(-dist * dist / (2.0 * 44.0 * 44.0));
  float cloud = fbm(p * 0.012 + 2.0);
  float dust = smoothstep(0.48, 0.7, fbm3(p * 0.024 + 7.0));
  c += (uGlow * 0.55 + 0.1) * band * smoothstep(0.25, 0.75, cloud) * 0.34 * (1.0 - 0.6 * dust) * uRise;
  c += starLayer(p, 15.0, 1.0, 0.34, 0.9, band) + starLayer(p, 27.0, 21.0, 0.42, 1.25, band) + starLayer(p, 58.0, 47.0, 0.5, 2.0, 0.0);
  if (uShoot.w > 0.5) {
    vec2 dir = vec2(-0.82, 0.572);
    float k = uShoot.z;
    vec2 d = p - (uShoot.xy + dir * 190.0 * k);
    float along = -dot(d, dir), across = abs(dot(d, vec2(-dir.y, dir.x)));
    float tail = 90.0 * sin(PI * sat(k * 1.05));
    float I = exp(-across * across / 1.3) * step(0.0, along) * sat(1.0 - along / max(tail, 1.0));
    I += exp(-dot(d, d) / 5.0) * 1.3;
    c += vec3(1.0, 0.97, 0.9) * I * sin(PI * sat(k)) * 1.2;
  }
  return c;
}

// one row of grass along the hill: the nearest blade that covers this pixel
float blades(vec2 p, float yOff, float sc, float seed, float flatK, out float tip, out float hue) {
  float wc = 6.5 * sc, cov = 0.0;
  tip = 0.0; hue = 0.0;
  float ci = floor(p.x / wc);
  for (int k = -5; k <= 5; k++) {
    float i = ci + float(k);
    vec2 h = hash22(vec2(i, seed));
    float x0 = (i + h.x) * wc;
    float by = crest(x0) + yOff + (h.y - 0.5) * 8.0 * sc;
    float hb = (15.0 + 26.0 * hash12(vec2(i, seed + 4.0))) * sc;
    hb *= mix(1.0, mix(0.3, 1.0, smoothstep(64.0, 130.0, abs(x0 - FIG.x))), flatK);   // pressed down around the blanket
    float t = (by - p.y) / hb;
    if (t <= 0.0 || t >= 1.0) continue;
    float wind = 0.16 * sin(uLoop * 2.0 + x0 * 0.012 + h.x * 2.0) + 0.07 * sin(uLoop * 5.0 + x0 * 0.031);
    vec2 dpt = vec2(x0, by - hb * 0.6) - uPtr.xy;
    wind += uPtr.z * 0.6 * sign(dpt.x) * exp(-dot(dpt, dpt) / (2.0 * 46.0 * 46.0));
    float lean = (h.y - 0.5) * 0.7 + wind * uSway;
    float cx = x0 + lean * hb * t * t;
    float hw = wc * 0.36 * pow(1.0 - t, 0.75) + 0.25;
    float c = smoothstep(hw + 0.7, hw - 0.3, abs(p.x - cx));
    if (c > cov) { cov = c; tip = t; hue = h.x; }
  }
  return cov;
}
vec3 bladeCol(float tip, float hue, float depth, float lg) {
  vec3 a = mix(grassA, grassB, hue) * mix(0.7, 1.05, tip) * mix(1.0, 0.5, depth);
  return a * (uMid * 1.5 + 0.22) + uGlow * 0.14 * tip * (1.0 - depth) + mix(a, lanC * 0.42, 0.4) * lanC * lg * 1.15 * (0.45 + 0.55 * tip);
}

vec3 sceneA(vec2 p) {
  float cy = crest(p.x);
  vec3 col = nightSky(p, cy);
  vec2 dl = p - LAN;
  float lg = exp(-dot(dl, dl) / (2.0 * 56.0 * 56.0)), lg2 = exp(-dot(dl, dl) / (2.0 * 150.0 * 150.0));
  float lamp = lg + lg2 * 0.3;
  float tip, hue, cov;

  // trees far away, where the meadow ends
  float tx = p.x * 0.05;
  float trees = cy - (7.0 + 13.0 * vnoise(vec2(tx * 0.35, 2.0)) + 5.0 * vnoise(vec2(tx * 1.6, 5.0)) + 2.5 * vnoise(vec2(tx * 5.0, 8.0))) * (0.25 + 0.75 * smoothstep(760.0, 640.0, p.x) + 0.6 * smoothstep(930.0, 1010.0, p.x));
  col = mix(col, mix(uTop, uMid, 0.3) * 0.72, smoothstep(-1.2, 1.2, p.y - trees));

  float depth = sat((p.y - cy) / 120.0);
  vec3 ga = mix(grassA, grassB, fbm3(p * vec2(0.02, 0.05) + 1.0)) * mix(0.8, 0.5, depth);
  vec3 ground = ga * (uMid * 1.5 + 0.22) + mix(ga, lanC * 0.4, 0.35) * lanC * (lg * 0.95 + lg2 * 0.22);
  col = mix(col, ground, smoothstep(-1.5, 1.5, p.y - cy));
  cov = blades(p, 1.0, 0.7, 3.0, 1.0, tip, hue);
  col = mix(col, bladeCol(tip, hue, 0.0, lamp), cov);

  // the blanket
  vec2 bq = p - (FIG + vec2(0.0, 3.0));
  float bl = sdRound(bq, vec2(84.0, 6.5), 5.0);
  vec3 ba = mix(blanketA, blanketB, 0.16 + 0.42 * smoothstep(-1.5, -5.5, bq.y) + 0.1 * step(0.5, fract(p.x / 42.0)));
  col = mix(col, ba * (uMid * 1.3 + 0.2) + ba * lanC * (lg * 0.62 + lg2 * 0.2), smoothstep(1.0, -1.0, bl));

  cov = blades(p, 22.0, 1.0, 11.0, 1.0, tip, hue);
  col = mix(col, bladeCol(tip, hue, 0.12, lamp), cov);
  // a jar with a candle in it
  float jar = sdRound(p - LAN, vec2(6.5, 9.0), 3.0);
  vec2 fl = (dl - vec2(0.0, 1.5)) / vec2(2.6, 5.0);
  col = mix(col, lanC * (0.74 + 0.5 * exp(-dot(fl, fl))), smoothstep(1.0, -1.0, jar));
  col = mix(col, lanC * 0.5, smoothstep(1.2, 0.2, abs(jar)) * 0.5);
  col = mix(col, inkC * 1.5, smoothstep(1.0, -0.5, sdBox(p - (LAN + vec2(0.0, -10.5)), vec2(5.4, 1.8))));
  col += lanC * exp(-length(dl) / 15.0) * 0.26;

  cov = blades(p, 48.0, 1.35, 23.0, 0.6, tip, hue);
  col = mix(col, bladeCol(tip, hue, 0.35, lamp), cov);
  cov = blades(p, 80.0, 1.8, 37.0, 0.0, tip, hue);
  col = mix(col, bladeCol(tip, hue, 0.6, lamp), cov);
  cov = blades(p, 116.0, 2.4, 51.0, 0.0, tip, hue);
  col = mix(col, bladeCol(tip, hue, 0.85, lamp), cov);

  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    vec2 h = hash22(vec2(fi, 4.0));
    vec2 fp = vec2(668.0 + 310.0 * h.x, 286.0 + 120.0 * h.y) + vec2(sin(uLoop * (1.0 + mod(fi, 3.0)) + fi * 2.1) * 22.0, cos(uLoop * (2.0 + mod(fi, 2.0)) + fi * 1.3) * 12.0);
    float on = pow(max(0.0, sin(uLoop * (3.0 + mod(fi, 4.0)) + fi * 1.9)), 2.0);
    vec2 d = p - fp;
    col += fireC * (exp(-dot(d, d) / 4.5) * 1.5 + exp(-dot(d, d) / 160.0) * 0.28) * on * uRise;
  }
  return col;
}

/* ================= the pier, at dawn ================= */
vec3 dawnSky(vec2 p, vec2 sun, float up) {
  float v = sat((HY - p.y) / (HY - 62.0));
  vec3 c = mix(uGlow, uMid, smoothstep(0.0, 0.5, v));
  c = mix(c, uTop, smoothstep(0.35, 1.0, v));
  c *= mix(0.8, 1.0, up);
  float ds = length(p - sun);
  c = mix(c, sunC, exp(-ds * ds / (2.0 * 92.0 * 92.0)) * 0.6 * up);
  c *= 0.95 + 0.1 * fbm3(p * vec2(0.005, 0.014) + 8.0);
  return c;
}

vec3 sceneB(vec2 p) {
  float up = smoothstep(0.0, 0.7, uRise);
  vec2 sun = vec2(823.0, HY + 36.0 - 56.0 * uRise);   // it comes up from behind the water
  vec2 o = vec2(cos(uLoop), sin(uLoop));
  vec3 col;
  if (p.y < HY + 1.0) {
    col = dawnSky(p, sun, up);
    col = mix(col, sunC * 1.25, smoothstep(28.5, 26.5, length(p - sun)));
    // clouds, lit from below
    vec2 cq = vec2(p.x * 0.0075 + 0.3 * o.y, p.y * 0.034);
    float n = fbm(cq);
    float cl = smoothstep(0.5, 0.68, n) * smoothstep(232.0, 190.0, p.y) * smoothstep(70.0, 120.0, p.y);
    float under = sat((n - fbm(cq - vec2(0.0, 0.16))) * 5.0 + 0.45);
    col = mix(col, mix(mix(uTop, inkC, 0.25) * 1.02, mix(uGlow, sunC, 0.6) * 1.06, under * up), cl * 0.8);
    // three birds
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      vec2 b = vec2(748.0 + fi * 26.0 + 18.0 * sin(uLoop + fi * 1.7), 138.0 + fi * 13.0 - 7.0 * cos(uLoop + fi)) - p;
      float flap = 0.35 + 0.3 * sin(uLoop * 9.0 + fi * 2.0);
      float d = abs(b.y - abs(b.x) * flap + 2.0 * flap);
      col = mix(col, inkC * 1.5, smoothstep(1.5, 0.5, d) * smoothstep(7.5, 6.0, abs(b.x)) * 0.8);
    }
    // the far shore
    float far = smoothstep(775.0, 690.0, p.x) + smoothstep(880.0, 960.0, p.x);
    float hill = HY - (5.0 + 15.0 * vnoise(vec2(p.x * 0.013, 3.0)) + 5.0 * vnoise(vec2(p.x * 0.05, 9.0))) * far;
    col = mix(col, mix(uMid, uTop, 0.65) * 0.8, smoothstep(-1.0, 1.0, p.y - hill));
  } else {
    float w = (p.y - HY) / 184.0;
    // rings where a hand went through the water
    float rp = 0.0;
    for (int i = 0; i < 6; i++) {
      vec4 r = uRip[i];
      if (r.w <= 0.0) continue;
      float dist = length((p - r.xy) * vec2(1.0, 2.7));
      float R = 6.0 + r.z * 62.0;
      rp += r.w * sin((dist - R) * 0.42) * exp(-r.z * 1.25) * smoothstep(R + 5.0, R - 4.0, dist) * smoothstep(R - 46.0, R - 20.0, dist);
    }
    vec2 q = vec2(p.x / (26.0 + 200.0 * w), log(w + 0.035) * 5.5);
    float h1 = vnoise(q * vec2(1.0, 1.7) + o * 0.55 + 3.0);
    float h2 = vnoise(q * vec2(2.3, 4.1) - o.yx * 0.8 + 11.0);
    float hgt = h1 * 0.62 + h2 * 0.38 + rp * 0.5;
    vec2 m = vec2(p.x + (hgt - 0.5) * 60.0 * (0.2 + w), HY - (p.y - HY) * 1.1 - (hgt - 0.5) * 16.0);
    col = dawnSky(m, sun, up);
    col = mix(col, uTop * 0.82, 0.1 + 0.28 * w);
    col *= 0.9 + 0.22 * hgt;
    // the road of light to the sun
    float dx = (p.x - sun.x) / (20.0 + 120.0 * w);
    float sp = smoothstep(0.58, 0.8, vnoise(vec2(p.x * 0.11 / (0.3 + w), p.y * 0.5) + o * 1.6 + 5.0) + rp * 0.4);
    col += sunC * exp(-dx * dx) * (0.14 + 0.9 * sp) * up * uGlit * smoothstep(0.0, 0.03, w);
    col = mix(col, uGlow, exp(-w * 16.0) * 0.45);
    col += vec3(1.0) * rp * 0.07;
  }

  // the pier, seen from where we sat
  float dxp = abs(p.x - 823.0);
  vec3 sil = mix(uTop * 0.3, inkC, 0.55);
  if (p.y > PE - 1.0) {
    float hw = 40.0 + (p.y - PE) * 0.6;
    float deck = smoothstep(hw + 1.0, hw - 1.0, dxp) * smoothstep(PE - 1.0, PE + 1.0, p.y);
    float pk = 900.0 / (p.y - (PE - 67.0));
    float line = smoothstep(0.42, 0.5, abs(fract(pk) - 0.5));
    float plank = floor(pk + 0.5);
    vec3 wa = mix(woodA, woodB, hash12(vec2(plank, 2.0)) * 0.7 + 0.3 * vnoise(vec2(p.x * 0.04, plank * 7.0)));
    float sheen = exp(-pow((p.x - 823.0) / (hw * 0.75), 2.0)) * mix(0.75, 0.2, sat((p.y - PE) / 110.0));
    vec3 pc = wa * (uTop * 0.55 + 0.45) + sunC * sheen * 0.42 * up;
    pc *= 1.0 - 0.5 * line;
    pc *= 1.0 - 0.35 * smoothstep(hw - 5.0, hw - 1.0, dxp);
    col = mix(col, pc, deck);
  }
  // posts
  float post = min(sdBox(vec2(dxp - 40.0, p.y - (PE - 6.0)), vec2(3.2, 11.0)), sdBox(vec2(dxp - 64.0, p.y - (PE + 27.0)), vec2(4.6, 15.0))) - 1.0;
  col = mix(col, mix(sil, mix(uGlow, sunC, 0.5), smoothstep(-3.0, -0.3, post) * step(dxp, 62.0) * 0.6 * up), smoothstep(1.0, -0.5, post));

  // two cups, left where the pier ends
  float cups = min(sdRound(p - vec2(811.0, PE - 7.5), vec2(5.2, 6.5), 1.6), sdRound(p - vec2(833.0, PE - 7.5), vec2(5.2, 6.5), 1.6));
  cups = min(cups, min(abs(length(p - vec2(817.5, PE - 8.0)) - 3.2) - 1.0, abs(length(p - vec2(839.5, PE - 8.0)) - 3.2) - 1.0));
  col = mix(col, mix(sil, mix(uGlow, sunC, 0.5), smoothstep(-2.6, -0.3, cups) * 0.7 * up), smoothstep(1.0, -0.5, cups));
  return col;
}

vec3 scene(vec2 p) { return uWhich < 0.5 ? sceneA(p) : sceneB(p); }`
