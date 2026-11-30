/*
  Three more places for the Memory Book, painted by hand in the format Claude answers with in the skill
  (a GLSL `scene(p)` with only uTime, uLoop, uRise and uPtr; region x 560..1090, y 0..660, portrait cut
  x 642..1004, centre x 823). They serve the promo film: as pages of the book, and as the round paintings
  that float around its opening. The rules are those of design-system/PAINTED.md, and never people.
*/

/* ================= Sunday morning in the kitchen ================= */
const KITCHEN = `
const vec3 SUN = vec3(1.0, 0.95, 0.82);
const vec3 SHADE = vec3(0.71, 0.67, 0.83);
const vec3 INKB = vec3(0.17, 0.17, 0.29);
const vec3 WALL = vec3(0.95, 0.85, 0.73);
const vec3 WALL2 = vec3(0.90, 0.76, 0.66);
const vec3 FRAMEC = vec3(0.97, 0.95, 0.90);
const vec3 SKYC = vec3(0.82, 0.90, 0.97);
const vec3 LEAF = vec3(0.56, 0.70, 0.42);
const vec3 LEAF2 = vec3(0.30, 0.46, 0.34);
const vec3 CLOTH = vec3(0.47, 0.60, 0.88);
const vec3 CLOTHW = vec3(0.98, 0.96, 0.91);
const vec3 WOOD = vec3(0.56, 0.38, 0.27);
const vec3 RADIO = vec3(0.53, 0.77, 0.69);
const vec3 CUPC = vec3(0.98, 0.95, 0.89);
const vec3 TEA = vec3(0.58, 0.35, 0.21);
const vec3 POT = vec3(0.80, 0.47, 0.33);
const vec2 WC = vec2(790.0, 190.0);     // the window
const vec2 WR = vec2(106.0, 118.0);
const float TY = 396.0;                 // the back edge of the table
const float FY = 548.0;                 // its front edge
const vec2 RC = vec2(918.0, 362.0);     // the radio
const vec2 C1 = vec2(752.0, 452.0), C2 = vec2(812.0, 476.0);   // two cups
const vec2 LD = vec2(0.34, 1.0);        // the way the light falls, on the screen

// the light of the window on a plane: 1 in the light, 0 behind a bar or a leaf
float pane(vec2 q) {
  float inside = smoothstep(1.03, 0.97, max(abs(q.x), abs(q.y)));
  float bars = smoothstep(0.035, 0.06, abs(q.x)) * smoothstep(0.03, 0.055, abs(q.y + 0.12));
  float lf = fbm3(q * vec2(2.2, 1.8) + vec2(0.35 * sin(uLoop * 2.0), 0.25 * cos(uLoop * 3.0)) + 4.0);
  float leaves = mix(1.0, 0.35, smoothstep(0.5, 0.6, lf) * smoothstep(0.1, 0.9, q.y * 0.5 + 0.55));
  return inside * bars * leaves;
}
// where on the window a point of the table gets its light from
vec2 tableToPane(vec2 p) {
  float t = sat((p.y - TY) / (FY - TY));
  return vec2((p.x - (WC.x + 40.0 + 120.0 * t)) / (WR.x * (0.62 + 0.4 * t)), (t - 0.5) / 0.3);
}
float cup(vec2 p, vec2 c) {
  float body = sdRound(p - c - vec2(0.0, 2.0), vec2(16.0, 15.0), 6.0);
  return min(body, abs(length(p - c - vec2(19.0, 2.0)) - 7.0) - 2.2);
}
vec3 steam(vec3 col, vec2 p, vec2 c, float seed) {
  float s = (c.y - 18.0 - p.y) / 130.0;
  if (s <= 0.0 || s >= 1.0) return col;
  float lean = uPtr.z * clamp((c.x - uPtr.x) / 90.0, -1.0, 1.0) * exp(-abs(uPtr.y - (c.y - 60.0)) / 120.0) * 26.0;
  float off = sin(s * 7.0 - uTime * 1.4 + seed) * 7.0 * s + sin(s * 3.0 - uTime * 0.7 + seed * 2.0) * 5.0 * s + lean * s * s;
  float w = 2.4 + 9.0 * s;
  float wisp = exp(-pow((p.x - c.x - off) / w, 2.0)) * smoothstep(0.0, 0.12, s) * pow(1.0 - s, 1.6);
  wisp *= 0.55 + 0.9 * fbm3(vec2(p.x * 0.05, p.y * 0.035 + uTime * 0.5 + seed));
  return mix(col, vec3(1.0, 0.99, 0.97), wisp * 0.42);
}

vec3 scene(vec2 p) {
  float rise = smoothstep(0.0, 0.85, uRise);
  vec3 sunC = SUN * mix(1.0, 1.32, rise);

  // the wall: warm plaster in its own shade, the window throws a little warmth around itself
  vec3 wa = mix(WALL2, WALL, fbm3(p * 0.009 + 3.0)) * (0.97 + 0.03 * step(0.5, fract(p.x / 24.0)));
  float dw = sdBox(p - WC, WR + 10.0);
  float glow = exp(-max(dw, 0.0) / 120.0) * 0.5 + 0.12;
  vec3 col = paintLight(wa, glow * (0.5 + 0.5 * rise), sunC, SHADE);

  // the window: the garden outside, bright, its leaves moving
  float glass = sdBox(p - WC, WR);
  if (glass < 1.0) {
    vec2 q = (p - WC) / WR;
    vec3 view = mix(SKYC * 1.06, SKYC * 0.92, sat(q.y * 0.5 + 0.5));
    float f = fbm(p * 0.016 + vec2(0.4 * sin(uLoop * 2.0), 0.3 * cos(uLoop * 2.0)) + 1.0);
    float leaves = smoothstep(0.52 - 0.22 * (q.y * 0.5 + 0.5), 0.6 - 0.22 * (q.y * 0.5 + 0.5), f);
    vec3 lc = mix(LEAF2, LEAF * 1.15, smoothstep(0.45, 0.8, fbm3(p * 0.05 + 7.0)) * (0.6 + 0.4 * rise));
    view = mix(view, lc, leaves);
    view = mix(view, sunC, 0.18 + 0.18 * rise);
    col = mix(col, view, smoothstep(1.0, -1.0, glass));
  }
  // the frame, its cross, the sill, and a small plant on it
  float frame = max(dw, -glass);
  frame = min(frame, sdBox(p - vec2(WC.x, WC.y), vec2(3.5, WR.y)));
  frame = min(frame, sdBox(p - vec2(WC.x, WC.y - 14.0), vec2(WR.x, 3.5)));
  float sill = sdRound(p - vec2(WC.x, WC.y + WR.y + 16.0), vec2(WR.x + 26.0, 7.0), 2.0);
  vec3 fc = paintLight(FRAMEC, 0.35 + 0.3 * rise - 0.25 * smoothstep(-6.0, 6.0, p.y - (WC.y + WR.y + 10.0)), sunC, SHADE);
  col = mix(col, fc, smoothstep(1.0, -1.0, min(frame, sill)));
  col = mix(col, SHADE * WALL2 * 0.8, smoothstep(14.0, 0.0, p.y - (WC.y + WR.y + 23.0)) * step(WC.y + WR.y + 23.0, p.y) * step(abs(p.x - WC.x), WR.x + 26.0) * 0.35);
  vec2 pp = p - vec2(WC.x - 66.0, WC.y + WR.y - 4.0);
  float pot = sdRound(pp, vec2(11.0 - pp.y * 0.12, 11.0), 2.0);
  float plant = 1e5;
  for (int i = 0; i < 5; i++) {
    float a = -1.1 + 0.55 * float(i) + 0.05 * sin(uLoop * 2.0 + float(i));
    plant = min(plant, length((pp - vec2(0.0, -12.0) - vec2(sin(a), -cos(a)) * 15.0) * vec2(1.0, 1.6)) - 6.0);
  }
  col = mix(col, paintLight(LEAF2 * 1.2, 0.3 + 0.4 * rise, sunC, SHADE), smoothstep(1.0, -1.0, plant));
  col = mix(col, paintLight(POT, 0.4 + 0.3 * rise - 0.3 * sat(pp.x / 11.0), sunC, SHADE), smoothstep(1.0, -1.0, pot));

  // the table, under a checked cloth
  if (p.y > TY) {
    float t = sat((p.y - TY) / (FY - TY));
    float sc = mix(1.0, 1.9, t);
    vec2 cq = vec2((p.x - 823.0) / sc, 1.0 / (0.012 + 0.03 * t));
    float a = step(0.5, fract(cq.x / 26.0)), b = step(0.5, fract(cq.y / 9.0));
    vec3 cl = mix(CLOTHW, CLOTH, (a + b) * 0.36);
    cl *= 0.96 + 0.06 * vnoise(p * vec2(0.6, 1.2));
    float lit = pane(tableToPane(p)) * rise;
    // what stands on the table keeps the light off behind itself
    float sh = smoothstep(4.0, -10.0, sdRound(p - RC - vec2(30.0, 44.0), vec2(56.0, 11.0), 10.0));
    sh = max(sh, smoothstep(5.0, -8.0, sdRound(p - C1 - vec2(18.0, 20.0), vec2(20.0, 7.0), 7.0)));
    sh = max(sh, smoothstep(5.0, -8.0, sdRound(p - C2 - vec2(18.0, 20.0), vec2(20.0, 7.0), 7.0)));
    lit *= 1.0 - sh;
    vec3 tc = paintLight(cl, 0.22 + 0.78 * lit, sunC, SHADE);
    tc = mix(tc, tc * 0.82, sh * 0.6);
    col = mix(col, tc, smoothstep(-1.0, 1.0, p.y - TY));
  }
  // the cloth falls over the front edge in soft folds; under it, the shade
  float hem = FY + 34.0 + 3.0 * sin(p.x * 0.07) + 2.0 * sin(p.x * 0.19);
  if (p.y > FY) {
    float fold = 0.85 + 0.15 * sin(p.x * 0.07 + 1.2);
    float a = step(0.5, fract((p.x - 823.0) / 1.9 / 26.0));
    vec3 cl = mix(CLOTHW, CLOTH, a * 0.36 + 0.18) * fold;
    col = mix(col, paintLight(cl, 0.18, sunC, SHADE) * 0.92, smoothstep(-1.0, 1.0, p.y - FY));
    vec3 under = mix(INKB * 1.9, SHADE * WOOD * 1.1, sat((p.y - hem) / 120.0) * 0.4);
    col = mix(col, under, smoothstep(-1.0, 1.0, p.y - hem));
  }

  // the light through the air, and the dust in it
  vec2 q0 = vec2(WC.x - WR.x, WC.y - WR.y), q1 = vec2(WC.x + WR.x, WC.y + WR.y);
  float l0 = max(p.y - q1.y, 0.0), l1 = min(p.y - q0.y, max(TY + 40.0 - q0.y, 0.0));
  float beam = 0.0;
  if (l1 > l0) {
    float lm = (l0 + l1) * 0.5;
    vec2 w = p - LD * lm;
    float inx = smoothstep(q0.x - 8.0, q0.x + 14.0, w.x) * smoothstep(q1.x + 8.0, q1.x - 14.0, w.x);
    beam = inx * smoothstep(0.0, 60.0, l1 - l0) * pane((w - WC) / WR * vec2(1.0, 0.6)) * smoothstep(TY + 60.0, TY - 30.0, p.y);
    beam *= smoothstep(-2.0, 20.0, glass) * 0.75 + 0.25 * step(0.0, glass);
  }
  beam *= rise;
  col += sunC * beam * (0.06 + 0.05 * fbm3(vec2(dot(p, vec2(1.0, -LD.x)) * 0.02, uTime * 0.05)));
  vec2 dp = p + vec2(0.0, uTime * 3.0);
  vec2 gid = floor(dp / 37.0);
  vec2 h = hash22(gid + 5.0);
  vec2 mp = (gid + 0.2 + 0.6 * h) * 37.0 + vec2(sin(uLoop * 2.0 + h.x * 6.0), cos(uLoop * 3.0 + h.y * 6.0)) * 7.0;
  vec2 dm = dp - mp;
  col += sunC * exp(-dot(dm, dm) / 1.4) * beam * step(0.8, hash12(gid + 2.0)) * 2.2;

  // the radio: a little warm light in its dial
  vec2 rq = p - RC;
  float body = sdRound(rq, vec2(54.0, 34.0), 12.0);
  float handle = max(abs(length(rq - vec2(0.0, -20.0)) - 32.0) - 2.6, rq.y + 34.0);
  float ant = sdSeg(rq, vec2(34.0, -30.0), vec2(78.0, -132.0)) - 1.3;
  float knob = length(rq - vec2(78.0, -132.0)) - 2.6;
  vec3 rd = paintLight(RADIO, (0.25 + 0.55 * smoothstep(50.0, -40.0, rq.x) - 0.25 * smoothstep(10.0, 34.0, rq.y)) * (0.7 + 0.3 * rise), sunC, SHADE);
  col = mix(col, paintLight(FRAMEC * 0.8, 0.5, sunC, SHADE), smoothstep(1.0, -1.0, min(min(ant, knob), handle)));
  col = mix(col, rd, smoothstep(1.0, -1.0, body));
  col = mix(col, rd * 1.08, smoothstep(1.0, -1.0, abs(body + 4.0) - 0.8) * step(rq.y, -10.0) * 0.6);
  vec2 gq = rq - vec2(-20.0, 3.0);
  float grille = length(gq) - 21.0;
  float holes = length(fract(gq / 5.0) - 0.5) - 0.22;
  col = mix(col, mix(rd * 0.72, INKB * 2.0, 0.35 * smoothstep(0.05, -0.05, holes)), smoothstep(1.0, -1.0, grille));
  float near = uPtr.z * exp(-dot(uPtr.xy - RC, uPtr.xy - RC) / (2.0 * 90.0 * 90.0));
  vec2 dq = rq - vec2(29.0, -2.0);
  float dial = length(dq) - 12.0;
  vec3 dc = mix(vec3(0.98, 0.88, 0.62), vec3(1.0, 0.8, 0.45), near) * (0.95 + 0.25 * near);
  col = mix(col, dc, smoothstep(1.0, -1.0, dial));
  col = mix(col, INKB * 1.6, smoothstep(1.0, 0.0, sdSeg(dq, vec2(0.0), vec2(sin(0.6 + 0.08 * sin(uLoop)), -cos(0.6)) * 9.0) - 0.4) * step(dial, 0.0));
  col += vec3(1.0, 0.78, 0.45) * exp(-length(dq) / (10.0 + 10.0 * near)) * (0.12 + 0.3 * near);

  // two cups on their saucers, still warm
  for (int i = 0; i < 2; i++) {
    vec2 c = i == 0 ? C1 : C2;
    vec2 sq = (p - c - vec2(0.0, 17.0)) / vec2(32.0, 7.0);
    float saucer = length(sq) - 1.0;
    float lp = pane(tableToPane(c + vec2(-10.0, 10.0))) * rise;
    col = mix(col, paintLight(CUPC, 0.3 + 0.55 * lp - 0.2 * sq.y, sunC, SHADE), smoothstep(0.04, -0.04, saucer));
    float cb = cup(p, c);
    float side = smoothstep(14.0, -14.0, p.x - c.x);
    col = mix(col, paintLight(CUPC, (0.25 + 0.6 * side) * (0.55 + 0.45 * lp), sunC, SHADE), smoothstep(1.0, -1.0, cb));
    vec2 rim = (p - c - vec2(0.0, -12.0)) / vec2(16.0, 4.6);
    col = mix(col, paintLight(CUPC, 0.7, sunC, SHADE), smoothstep(0.08, -0.04, length(rim) - 1.0));
    col = mix(col, TEA * mix(0.8, 1.15, lp), smoothstep(0.08, -0.06, length(rim * vec2(1.13, 1.35) + vec2(0.0, 0.08)) - 1.0));
    col = steam(col, p, c, float(i) * 2.7);
  }
  return col;
}`

/* ================= Summer evenings at the lake ================= */
const LAKE = `
const vec3 TOP = vec3(0.47, 0.47, 0.72);
const vec3 MID = vec3(0.93, 0.68, 0.66);
const vec3 GLOW = vec3(1.0, 0.86, 0.66);
const vec3 SUNC = vec3(1.0, 0.95, 0.82);
const vec3 TREE = vec3(0.27, 0.24, 0.40);
const vec3 INKB = vec3(0.16, 0.15, 0.27);
const vec3 WOODA = vec3(0.45, 0.33, 0.30);
const vec3 WOODB = vec3(0.62, 0.45, 0.34);
const vec3 BOAT = vec3(0.78, 0.36, 0.30);
const vec3 BOATW = vec3(0.96, 0.92, 0.85);
const vec3 LAMP = vec3(1.0, 0.82, 0.48);
const float HY = 316.0;
const vec2 SUN = vec2(748.0, 322.0);

vec3 sky(vec2 p) {
  float v = sat((HY - p.y) / (HY - 40.0));
  vec3 c = mix(GLOW, MID, smoothstep(0.0, 0.45, v));
  c = mix(c, TOP, smoothstep(0.35, 1.0, v));
  float ds = length((p - SUN) * vec2(0.6, 1.0));
  c = mix(c, SUNC, exp(-ds * ds / (2.0 * 70.0 * 70.0)) * (0.35 + 0.4 * uRise));
  vec2 cq = vec2(p.x * 0.006 + 0.15 * sin(uLoop), p.y * 0.05);
  float n = fbm(cq);
  float cl = smoothstep(0.5, 0.7, n) * smoothstep(250.0, 200.0, p.y) * smoothstep(60.0, 110.0, p.y);
  float under = sat((n - fbm(cq - vec2(0.0, 0.18))) * 5.0 + 0.4);
  c = mix(c, mix(mix(TOP, MID, 0.4), mix(GLOW, MID, 0.3) * 1.05, under), cl * 0.75);
  return c * (0.96 + 0.08 * fbm3(p * vec2(0.004, 0.012) + 3.0));
}
float trees(float x) {
  float h = 16.0 + 26.0 * vnoise(vec2(x * 0.012, 1.0)) + 10.0 * vnoise(vec2(x * 0.04, 4.0));
  float pine = abs(fract(x / 11.0 + vnoise(vec2(x * 0.02, 7.0))) - 0.5) * 2.0;
  h += (1.0 - pine) * 14.0 * vnoise(vec2(x * 0.08, 2.0));
  return h * (0.55 + 0.45 * smoothstep(700.0, 640.0, x) + 0.7 * smoothstep(900.0, 1010.0, x));
}
float boatSd(vec2 p) {
  vec2 q = p - vec2(770.0, 452.0 + 2.0 * sin(uLoop * 3.0));
  q = rot(0.02 * sin(uLoop * 2.0)) * q;
  float hull = max((length(q / vec2(78.0, 30.0)) - 1.0) * 30.0, -q.y - 4.0);
  return hull;
}

vec3 scene(vec2 p) {
  vec3 col;
  vec2 o = vec2(cos(uLoop), sin(uLoop));
  // rings where the pointer touches the water
  float rp = 0.0;
  if (uPtr.z > 0.0 && p.y > HY) {
    float d = length((p - uPtr.xy) * vec2(1.0, 2.6));
    rp = uPtr.z * sin(d * 0.35 - uTime * 4.0) * exp(-d / 70.0);
  }
  if (p.y < HY + 0.5) {
    col = sky(p);
    float th = HY - trees(p.x);
    col = mix(col, mix(TREE, MID, 0.12 + 0.18 * smoothstep(th + 30.0, th, p.y)), smoothstep(-1.0, 1.0, p.y - th));
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      vec2 b = vec2(690.0 + fi * 24.0 + 20.0 * sin(uLoop + fi * 1.9), 120.0 + fi * 12.0 - 8.0 * cos(uLoop + fi)) - p;
      float flap = 0.35 + 0.3 * sin(uLoop * 9.0 + fi * 2.0);
      float d = abs(b.y - abs(b.x) * flap + 2.0 * flap);
      col = mix(col, INKB * 1.5, smoothstep(1.5, 0.5, d) * smoothstep(7.0, 5.5, abs(b.x)) * 0.8);
    }
  } else {
    float w = (p.y - HY) / 344.0;
    vec2 q = vec2(p.x / (24.0 + 180.0 * w), log(w + 0.03) * 5.0);
    float hgt = vnoise(q * vec2(1.0, 1.7) + o * 0.5 + 3.0) * 0.6 + vnoise(q * vec2(2.4, 4.0) - o.yx * 0.7 + 9.0) * 0.4 + rp * 0.6;
    vec2 m = vec2(p.x + (hgt - 0.5) * 40.0 * (0.2 + w), HY - (p.y - HY) * 1.05 - (hgt - 0.5) * 12.0);
    col = sky(m);
    float th = HY - trees(m.x);
    col = mix(col, mix(TREE, MID, 0.2), smoothstep(-1.0, 1.0, m.y - th) * 0.92);
    col = mix(col, TOP * 0.8, 0.08 + 0.3 * w);
    col *= 0.9 + 0.2 * hgt;
    float dx = (p.x - SUN.x) / (18.0 + 110.0 * w);
    float sp = smoothstep(0.6, 0.8, vnoise(vec2(p.x * 0.1 / (0.3 + w), p.y * 0.5) + o * 1.5 + 5.0) + rp * 0.4);
    col += SUNC * exp(-dx * dx) * (0.08 + 0.7 * sp) * (0.3 + 0.7 * uRise) * smoothstep(0.0, 0.04, w);
    col = mix(col, GLOW, exp(-w * 18.0) * 0.4);
    col += vec3(1.0) * rp * 0.05;
    // the boat in the water, upside down and broken by the ripples
    float rb = boatSd(vec2(p.x + (hgt - 0.5) * 8.0, 2.0 * 452.0 - p.y + 30.0));
    col = mix(col, mix(col, BOAT * 0.6, 0.45), smoothstep(1.5, -1.5, rb) * step(470.0, p.y));
  }

  // the jetty, from where we stand out into the water
  float tj = sat((660.0 - p.y) / (660.0 - 396.0));
  float cx = mix(990.0, 872.0, pow(tj, 0.8)), hw = mix(110.0, 15.0, pow(tj, 0.7));
  if (p.y > 396.0) {
    float deck = smoothstep(hw + 1.0, hw - 1.0, abs(p.x - cx));
    float pk = 700.0 / (p.y - 352.0);
    float line = smoothstep(0.4, 0.5, abs(fract(pk) - 0.5));
    float plank = floor(pk + 0.5);
    vec3 wa = mix(WOODA, WOODB, hash12(vec2(plank, 3.0)) * 0.6 + 0.4 * vnoise(vec2(p.x * 0.05, plank * 5.0)));
    float sheen = exp(-pow((p.x - cx + hw * 0.3) / (hw * 0.8), 2.0)) * 0.5;
    vec3 jc = wa * (MID * 0.55 + 0.4) + GLOW * sheen * 0.35 * uRise;
    jc *= 1.0 - 0.45 * line;
    jc *= 1.0 - 0.35 * smoothstep(hw - 6.0, hw - 1.0, abs(p.x - cx));
    col = mix(col, jc, deck);
  }
  float post = sdBox(vec2(p.x - 860.0, p.y - 372.0), vec2(3.0, 26.0));
  post = min(post, sdBox(vec2(p.x - 888.0, p.y - 380.0), vec2(3.2, 18.0)));
  post = min(post, sdBox(vec2(p.x - 1046.0, p.y - 622.0), vec2(7.0, 40.0)));
  col = mix(col, mix(TREE * 0.9, WOODB * 0.7, 0.4), smoothstep(1.0, -1.0, post));
  // a lantern on the last post, and its light on the boards
  vec2 lq = p - vec2(860.0, 340.0);
  float lan = sdRound(lq, vec2(6.0, 8.0), 2.0);
  float flick = 0.92 + 0.08 * sin(uTime * 9.0) * sin(uTime * 5.3);
  col = mix(col, LAMP * 1.1 * flick, smoothstep(1.0, -1.0, lan));
  col += LAMP * (exp(-length(lq) / 14.0) * 0.5 + exp(-length(lq * vec2(1.0, 1.6)) / 70.0) * 0.18) * flick * (0.6 + 0.4 * uRise);

  // the old rowboat, tied up and bobbing
  float hull = boatSd(p);
  vec2 bq = p - vec2(770.0, 452.0 + 2.0 * sin(uLoop * 3.0));
  vec3 bc = mix(BOAT, BOATW, smoothstep(-1.0, 1.0, -bq.y - 6.0) * step(bq.y, 0.0) + smoothstep(9.0, 7.0, abs(bq.y - 9.0)) * 0.0);
  bc = mix(bc, BOATW, smoothstep(2.0, 0.0, abs(bq.y - 2.0)) * 0.9);
  bc *= 0.75 + 0.35 * smoothstep(60.0, -60.0, bq.x);
  col = mix(col, bc * (GLOW * 0.4 + 0.65), smoothstep(1.0, -1.0, hull));
  float inner = max((length(bq / vec2(70.0, 9.0)) - 1.0) * 9.0, bq.y - 2.0);
  col = mix(col, WOODA * 0.8, smoothstep(1.0, -1.0, inner) * step(bq.y, 4.0));
  float rope = abs(p.y - (452.0 - 4.0 + (p.x - 842.0) * -0.25 + 9.0 * sin(sat((p.x - 842.0) / 18.0) * PI))) - 0.9;
  col = mix(col, INKB * 2.0, smoothstep(1.0, 0.0, rope) * step(842.0, p.x) * step(p.x, 860.0) * 0.8);

  // the first fireflies over the reeds
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    vec2 h = hash22(vec2(fi, 9.0));
    vec2 fp = vec2(650.0 + 340.0 * h.x, 290.0 + 60.0 * h.y) + vec2(sin(uLoop * (1.0 + mod(fi, 3.0)) + fi * 2.0) * 18.0, cos(uLoop * (2.0 + mod(fi, 2.0)) + fi) * 9.0);
    float on = pow(max(0.0, sin(uLoop * (3.0 + mod(fi, 4.0)) + fi * 1.7)), 2.0);
    vec2 d = p - fp;
    col += LAMP * (exp(-dot(d, d) / 4.0) * 1.3 + exp(-dot(d, d) / 140.0) * 0.22) * on * uRise;
  }
  return col;
}`

/* ================= The first snow, walking home ================= */
const SNOW = `
const vec3 SKYT = vec3(0.12, 0.14, 0.29);
const vec3 SKYB = vec3(0.30, 0.29, 0.47);
const vec3 HOUSE = vec3(0.34, 0.36, 0.55);
const vec3 HOUSE2 = vec3(0.27, 0.28, 0.45);
const vec3 WARM = vec3(1.0, 0.80, 0.48);
const vec3 SNOWC = vec3(0.80, 0.84, 0.97);
const vec3 INKB = vec3(0.13, 0.13, 0.25);
const vec2 LAMPP = vec2(944.0, 178.0);
const float GY = 452.0;   // where the street meets the houses

float flakes(vec2 p, float s, float speed, float size, float seed) {
  vec2 q = p + vec2(sin(uTime * 0.4 + p.y * 0.01 + seed) * 10.0, -uTime * speed);
  vec2 away = p - uPtr.xy;
  q += uPtr.z * normalize(away + 0.001) * 26.0 * exp(-dot(away, away) / (2.0 * 70.0 * 70.0));
  vec2 id = floor(q / s);
  vec2 h = hash22(id + seed);
  vec2 c = (id + 0.25 + 0.5 * h) * s;
  vec2 d = q - c;
  float r = size * (0.6 + 0.6 * hash12(id + seed + 3.0));
  return exp(-dot(d, d) / (r * r)) * step(0.35, hash12(id * 1.3 + seed));
}

vec3 scene(vec2 p) {
  float on = smoothstep(0.0, 0.8, uRise);
  // the sky, the town lights low in the clouds
  vec3 col = mix(SKYB, SKYT, smoothstep(330.0, 40.0, p.y));
  col *= 0.94 + 0.12 * fbm3(p * vec2(0.006, 0.014) + uTime * 0.01);
  col += WARM * 0.06 * smoothstep(300.0, 420.0, p.y);

  // two houses, one window still lit, snow on the roofs and sills
  float roof1 = 196.0 + abs(p.x - 712.0) * 0.5, roof2 = 120.0 + abs(p.x - 900.0) * 0.55;
  float house1 = step(p.x, 812.0) * step(roof1, p.y);
  float house2 = step(812.0, p.x) * step(p.x, 1000.0) * step(roof2, p.y);
  vec3 hc = mix(HOUSE2, HOUSE, fbm3(p * vec2(0.03, 0.08)));
  float brick = smoothstep(0.42, 0.5, abs(fract(p.y / 13.0) - 0.5)) * 0.12 + smoothstep(0.46, 0.5, abs(fract(p.x / 26.0 + 0.5 * step(0.5, fract(p.y / 26.0))) - 0.5)) * 0.08;
  hc *= 1.0 - brick;
  float lampLit = exp(-length((p - LAMPP) * vec2(0.8, 1.0)) / 240.0);
  hc = mix(hc, hc * WARM * 1.5, lampLit * 0.45 * on);
  col = mix(col, hc, sat(house1 + house2));
  float rs1 = abs(p.y - roof1 + 4.0) - 4.5, rs2 = abs(p.y - roof2 + 4.0) - 5.0;
  float roofSnow = min(mix(1e5, rs1, step(p.x, 812.0)), mix(1e5, rs2, step(812.0, p.x) * step(p.x, 1006.0)));
  col = mix(col, SNOWC * (0.75 + 0.2 * lampLit), smoothstep(1.0, -1.0, roofSnow));
  // windows
  for (int i = 0; i < 3; i++) {
    vec2 wc = i == 0 ? vec2(700.0, 300.0) : i == 1 ? vec2(770.0, 300.0) : vec2(905.0, 262.0);
    vec2 wr = i == 2 ? vec2(26.0, 34.0) : vec2(22.0, 32.0);
    float lit = i == 1 ? 0.15 : 1.0;
    float wd = sdBox(p - wc, wr);
    vec3 inside = mix(WARM * 0.95, vec3(1.0, 0.9, 0.7), smoothstep(wr.y, -wr.y, p.y - wc.y)) * mix(0.35, 1.0, lit);
    inside *= 0.85 + 0.15 * smoothstep(0.35, 0.6, fbm3((p - wc) * 0.08 + 2.0));   // a curtain
    float bars = smoothstep(2.6, 1.6, abs(p.x - wc.x)) + smoothstep(2.6, 1.6, abs(p.y - wc.y + 4.0));
    inside = mix(inside, HOUSE2 * 0.7, sat(bars));
    col = mix(col, inside * mix(0.4, 1.0, on), smoothstep(1.0, -1.0, wd));
    col += WARM * exp(-max(wd, 0.0) / 22.0) * 0.12 * lit * on;
    float sill = sdRound(p - wc - vec2(0.0, wr.y + 4.0), vec2(wr.x + 6.0, 3.5), 2.0);
    col = mix(col, SNOWC * 0.9, smoothstep(1.0, -1.0, sill));
  }
  // the door of the right house, a warm light over it
  float door = sdRound(p - vec2(870.0, 412.0), vec2(16.0, 40.0), 3.0);
  col = mix(col, HOUSE2 * 0.6 + WARM * 0.08 * on, smoothstep(1.0, -1.0, door));

  // the street, under new snow
  if (p.y > GY) {
    float t = sat((p.y - GY) / 208.0);
    vec3 sn = SNOWC * mix(0.78, 0.98, fbm3(p * vec2(0.02, 0.06)));
    sn *= 0.92 + 0.08 * smoothstep(0.55, 0.75, vnoise(p * 0.6));
    vec2 pool = (p - vec2(LAMPP.x - 30.0, GY + 90.0)) / vec2(180.0, 70.0);
    float pl = exp(-dot(pool, pool));
    sn = mix(sn * mix(SKYB * 1.3, vec3(1.0), 0.35), sn * WARM * 1.08, pl * on);
    // two rows of footprints, side by side, going home
    for (int k = 0; k < 2; k++) {
      float side = k == 0 ? -1.0 : 1.0;
      float lane = mix(812.0, 690.0, t) + side * mix(9.0, 30.0, t);
      float stepLen = mix(9.0, 40.0, t);
      float ph = (p.y - GY) / stepLen + float(k) * 0.5;
      float foot = fract(ph);
      float lr = mod(floor(ph), 2.0) * 2.0 - 1.0;
      vec2 fq = vec2((p.x - lane - lr * mix(2.5, 8.0, t)) / mix(2.6, 8.0, t), (foot - 0.5) / 0.28);
      float print = smoothstep(1.0, 0.7, length(fq)) * smoothstep(0.0, 0.08, t);
      sn = mix(sn, sn * mix(SKYB * 1.1, vec3(0.8), 0.5), print * 0.55);
    }
    col = mix(col, sn, smoothstep(-1.0, 1.0, p.y - GY));
    col = mix(col, INKB * 2.2, smoothstep(6.0, 0.0, p.y - GY) * 0.25 * step(GY, p.y));
  }

  // the lamp
  float pole = sdBox(p - vec2(LAMPP.x + 22.0, 420.0), vec2(3.0, 236.0));
  pole = min(pole, sdSeg(p, vec2(LAMPP.x + 22.0, 190.0), LAMPP + vec2(4.0, -10.0)) - 2.2);
  col = mix(col, INKB * 1.4, smoothstep(1.0, -1.0, pole));
  float head = sdRound(p - LAMPP - vec2(0.0, 4.0), vec2(14.0, 9.0), 4.0);
  float near = uPtr.z * exp(-dot(uPtr.xy - LAMPP, uPtr.xy - LAMPP) / (2.0 * 120.0 * 120.0));
  col = mix(col, WARM * (1.1 + 0.2 * near), smoothstep(1.0, -1.0, head) * on);
  col = mix(col, INKB * 1.6, smoothstep(1.0, -1.0, sdBox(p - LAMPP - vec2(0.0, -9.0), vec2(17.0, 4.0))));
  vec2 lq = p - LAMPP - vec2(0.0, 10.0);
  float cone = smoothstep(0.0, 1.0, (lq.y) / 280.0) * smoothstep(0.62, 0.2, abs(lq.x) / max(lq.y, 1.0));
  col += WARM * (cone * 0.12 + exp(-length(lq) / 34.0) * 0.4 + exp(-length(lq) / 140.0) * 0.12) * on * (1.0 + 0.4 * near);

  // and the snow, near and far
  float f = flakes(p, 34.0, 18.0, 1.2, 1.0) * 0.55 + flakes(p, 58.0, 30.0, 2.0, 7.0) * 0.8 + flakes(p, 96.0, 46.0, 3.4, 13.0);
  col = mix(col, mix(SNOWC, vec3(1.0, 0.93, 0.8), cone + exp(-length(lq) / 120.0)), sat(f) * 0.9);
  return col;
}`

export const PAINTINGS = {
  kitchen: { glsl: KITCHEN, look: "day", memory: "Sunday mornings in Grandma’s kitchen, the radio on." },
  lake: { glsl: LAKE, look: "dawn", memory: "Our summer evenings at the lake, the old rowboat." },
  snow: { glsl: SNOW, look: "night", memory: "The first snow, walking home together." },
}
