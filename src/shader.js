// Runs on the graphics card, once for every pixel.
// It follows light backwards from your eye: into the glass, through the perfume and out again.

export const TRACE = `#version 300 es
precision highp float;
out vec4 colour;

uniform vec2 size;
uniform vec2 jitter;    // tiny shift, so repeated frames smooth out the edges
uniform float phase;    // which exact colours to follow this frame
uniform mat3 turn;      // which way the bottle is facing
uniform float lift;     // how high it floats
uniform vec2 lamp;      // how far the lights have moved
uniform vec2 slosh;     // how far the perfume is leaning
uniform vec4 stage;     // shine, glass, perfume, colour split
uniform vec3 view;      // zoom, and where the bottle sits on the screen
uniform sampler2D cat;
uniform sampler2D label;

const vec3 OUTSIDE = vec3(.92, 1.1, .4);
const vec3 HOLLOW = vec3(.77, .93, .235);
const vec3 HOLLOW_AT = vec3(0, .03, 0);
const float FULL = .68;
const float FLOOR = -1.34;
const float GLASS = 1.5, PERFUME = 1.36;
const vec3 TINT = vec3(.09, .62, 2.3);   // how fast perfume soaks up red, green and blue

vec3 up;   // which way is up, as the bottle sees it

// ---- The shape. Each function says how far a point is from a surface. ----

float box(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - r; }
float cylinder(vec3 p, float h, float r, float k) { vec2 q = vec2(length(p.xz) - r + k, abs(p.y) - h + k); return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - k; }
float outside(vec3 p) { return box(p, OUTSIDE, .13); }
float hollow(vec3 p) { return box(p - HOLLOW_AT, HOLLOW, .09); }
float metal(vec3 p) {
  float cap = cylinder(p - vec3(0, 1.68, 0), .4, .43, .05);
  cap = max(cap, -(length(vec2(length(p.xz) - .435, p.y - 1.42)) - .016));   // a thin groove
  return min(cylinder(p - vec3(0, 1.19, 0), .1, .3, .02), cap);
}
float surface(vec3 p) { return dot(p, up) - FULL; }   // the perfume stays level when the bottle tilts

vec3 facing(int which, vec3 p) {
  const vec2 e = vec2(.0008, 0);
  #define SLOPE(f) normalize(vec3(f(p + e.xyy) - f(p - e.xyy), f(p + e.yxy) - f(p - e.yxy), f(p + e.yyx) - f(p - e.yyx)))
  if (which == 0) return SLOPE(outside);
  if (which == 1) return SLOPE(hollow);
  if (which == 2) return up;
  return SLOPE(metal);
}

// 0 air, 1 glass, 2 perfume
int inside(vec3 p) {
  if (outside(p) > 0.) return 0;
  if (hollow(p) > 0.) return 1;
  return surface(p) < 0. ? 2 : 0;
}

// Where a straight line enters and leaves a box. x > y means it misses.
vec2 crossing(vec3 p, vec3 d, vec3 b) {
  vec3 k = 1. / d, a = -p * k, h = abs(k) * b;
  vec3 near = a - h, far = a + h;
  return vec2(max(max(near.x, near.y), near.z), min(min(far.x, far.y), far.z));
}

// ---- The photo studio. ----

float strip(float a, float b, float soft, float v) { return smoothstep(a - soft, a + soft, v) * (1. - smoothstep(b - soft, b + soft, v)); }

vec3 wall(vec3 d) {
  float glow = exp(-2.6 * dot(d.xy - vec2(lamp.x * .12, .02), d.xy - vec2(lamp.x * .12, .02)) * 2.);
  return mix(vec3(.2, .035, .02), vec3(1., .37, .17), glow);
}

// The wall is lit. The rest of the room, behind the camera, is dark.
vec3 darkness(vec3 d) { return mix(vec3(.075, .045, .035) * (1. + d.y), wall(d), smoothstep(.25, -.95, d.z)); }

vec3 lights(vec3 d) {
  vec3 c = darkness(d);
  float around = atan(d.x, d.z) + lamp.x * .55, height = d.y / max(.001, length(d.xz)) + lamp.y * .35;
  c += vec3(1., .95, .88) * 8. * strip(-1.36, -.9, .03, around) * strip(-.8, 1.4, .06, height) * (.65 + .35 * smoothstep(-.8, 1.4, height));
  c += vec3(1., .82, .62) * 6. * strip(1.12, 1.33, .02, around) * strip(-.9, 1.1, .05, height);
  c += vec3(.75, .85, 1.) * 2.2 * strip(.36, .43, .012, around) * strip(-.5, .9, .05, height);
  c += vec3(1.) * 3.5 * strip(.72, .93, .03, d.y) * smoothstep(-.6, .2, d.z);
  return c;
}

// Light from behind the bottle lands on the floor. Glass blocks a little, perfume stains it gold.
vec3 throughBottle(vec3 p, float hue) {
  vec3 sun = normalize(vec3(-.5 - lamp.x * .55 + (hue - .5) * stage.w * .9, 1.05, -.95));
  vec3 o = transpose(turn) * (p - vec3(0, lift, 0)), d = transpose(turn) * sun;
  float reach = max(0., p.y + length(p.xz));
  vec2 glass = crossing(o, d, OUTSIDE);
  float edge = smoothstep(-.10, .22, glass.y - glass.x);
  vec2 wet = crossing(o - HOLLOW_AT, d, HOLLOW);
  float thick = max(0., wet.y - wet.x);
  vec3 q = o + d * mix(wet.x, wet.y, .5);
  float filled = smoothstep(.05, -.05, surface(q));
  float fill = smoothstep(0., .3, thick) * filled * stage.z;
  vec3 gold = exp(-min(thick, .55) * TINT * .75) * (1.5 + 1.4 * smoothstep(.5, .0, abs(fract(q.x * .9 + q.y * .35 + .5) - .5) * 2.));
  float rim = smoothstep(.0, .12, thick) * (1. - smoothstep(.12, .34, thick));
  vec3 clear = vec3(.62) + rim * vec3(1.25, 1.15, 1.);
  vec3 body = mix(vec3(.30, .24, .22), mix(clear, gold + rim * .8, fill), stage.y);
  // the cap is solid
  vec2 flat_ = o.xz - d.xz * (o.y - 1.68) / d.y;
  float cap = smoothstep(.5, .36, length(flat_));
  vec3 c = mix(vec3(1), body, edge);
  return mix(c, vec3(.3, .22, .19), cap * (1. - edge * .6));
}

vec3 floorAt(vec3 p, vec3 d, float hue) {
  float far = smoothstep(1.5, 7., length(p.xz - vec2(0, .5)));
  vec3 base = mix(vec3(.80, .27, .12), darkness(d), far);
  base *= mix(.55 + .45 * exp(-.09 * dot(p.xz, p.xz)), 1., far);
  float contact = exp(-3.2 * dot(p.xz * vec2(.8, 1.5), p.xz * vec2(.8, 1.5))) * .55;
  return base * mix(throughBottle(p, hue), vec3(1), far) * (1. - contact);
}

// What light meets after it leaves the bottle.
vec3 room(vec3 p, vec3 d, float hue) {
  vec3 q = turn * p + vec3(0, lift, 0), e = turn * d;
  if (e.y < -.001) {
    float t = (FLOOR - q.y) / e.y;
    if (t > 0. && t < 40.) return floorAt(q + e * t, e, hue);
  }
  return lights(e);
}

// ---- The materials. ----

float mirrorAmount(float c, float from, float to) { float r = (from - to) / (from + to); r *= r; return r + (1. - r) * pow(1. - clamp(c, 0., 1.), 5.); }

vec3 gold(vec3 p, vec3 d, vec3 n, float hue) {
  float edge = pow(1. - max(0., dot(n, -d)), 5.);
  vec3 shine = (room(p, reflect(d, n), hue) + .07) * mix(vec3(1., .66, .27), vec3(1), edge);
  vec3 w = turn * n;
  vec3 plain = vec3(.62, .36, .2) * (.25 + .75 * max(0., dot(w, normalize(vec3(-.5, .7, .6)))));
  return mix(plain, shine, stage.x);
}

bool onPhoto(vec3 p) { return abs(p.x) < .7 && p.y > -.38 && p.y < .56; }
vec3 photo(vec3 p) { vec2 u = vec2((p.x / .735 + 1.) * .5, (p.y + .40) / .98); return pow(texture(cat, vec2(mix(.05, .92, u.x), 1. - mix(.03, .96, u.y))).rgb, vec3(2.2)); }
vec2 words(vec3 p) { return texture(label, vec2(p.x / .92 * .5 + .5, .5 - p.y / 1.1 * .5)).rg; }

// ---- Follow one ray, for one colour. ----

vec3 trace(vec3 p, vec3 d, float hue) {
  vec3 start = p;
  vec2 bounds = crossing(p - vec3(0, .5, 0), d, vec3(.95, 1.65, .47));
  if (bounds.x > bounds.y || bounds.y < 0.) return room(start, d, hue);
  p += d * max(0., bounds.x);
  bool hit = false;
  float t = 0.;
  for (int i = 0; i < 80; i++) {
    float s = min(outside(p), metal(p));
    if (s < .0007) { hit = true; break; }
    p += d * s; t += s;
    if (t > 5.) break;
  }
  if (!hit) return room(start, d, hue);
  if (metal(p) < outside(p)) return gold(p, d, facing(3, p), hue);

  // Glass bends each colour by a slightly different amount. This is what splits white light.
  float split = stage.w;
  float glass = GLASS + (hue - .5) * split;
  float perfume = mix(1.0, PERFUME, stage.z) + (hue - .5) * split * .4 * stage.z;

  vec3 n = facing(0, p), c = vec3(0), left = vec3(1);
  if (p.z > .38) {
    float ink = words(p).r;
    c += ink * vec3(1.3, 1.22, 1.1) * (.7 + .3 * max(0., dot(turn * n, normalize(vec3(-.4, .3, .9)))));
    left *= 1. - ink;
  }
  float bounce = mirrorAmount(dot(n, -d), 1., glass);
  c += left * bounce * stage.x * room(p, reflect(d, n), hue);
  left *= 1. - bounce * stage.x;

  // Before it is glass, it is just a shape.
  vec3 w = turn * n;
  vec3 plain = vec3(.86, .56, .42) * (.16 + .8 * max(0., dot(w, normalize(vec3(-.5, .7, .6)))) + .1 * max(0., w.x));
  plain *= mix(1., .07, stage.x);   // darker once it shines, so the reflections stand out
  if (stage.y < .001) return c + left * plain;
  c += left * plain * (1. - stage.y);
  left *= stage.y;

  d = refract(d, n, 1. / glass);
  p -= n * .004;
  int now = 1;
  for (int k = 0; k < 8; k++) {
    // Walk to the next surface.
    vec3 q = p;
    int which = 0;
    bool found = false;
    for (int i = 0; i < 64; i++) {
      float a = abs(outside(q)), b = abs(hollow(q)), s = min(a, b);
      which = a < b ? 0 : 1;
      if (now != 1) { float l = abs(surface(q)); if (l < s && hollow(q) < 0.) { s = l; which = 2; } }
      if (s < .0007) { found = true; break; }
      q += d * max(s, .0009);
    }
    float travelled = length(q - p);
    if (now == 2) left *= exp(-travelled * TINT * stage.z);
    if (now == 1) left *= exp(-travelled * vec3(.07, .03, .05));
    if (!found) break;
    vec3 g = facing(which, q);
    if (which == 1 && g.z < -.9 && onPhoto(q)) {
      if (d.z < 0. && now != 1) return c + left * photo(q) * 1.7;
      if (d.z > 0. && now == 1) return c + left * mix(vec3(.8, .7, .56), vec3(.16, .06, .03), words(vec3(-q.x, q.y, q.z)).g);
    }
    if (which == 0 && metal(q) < .03) return c + left * vec3(.75, .45, .17) * .35;
    int next = inside(q + d * .004);
    if (next == now) { p = q + d * .004; continue; }
    float from = now == 0 ? 1. : now == 1 ? glass : perfume, to = next == 0 ? 1. : next == 1 ? glass : perfume;
    if (dot(g, d) > 0.) g = -g;
    vec3 through = refract(d, g, from / to);
    if (dot(through, through) < .01) { d = reflect(d, g); p = q + g * .004; continue; }   // trapped: it bounces back in
    float some = mirrorAmount(dot(g, -d), from, to);
    c += left * some * .7 * stage.x * lights(turn * reflect(d, g));
    left *= 1. - some;
    d = through;
    p = q - g * .004;
    now = next;
    if (which == 0 && next == 0) {
      // Out of the bottle. It may still hit the cap.
      vec3 z = p;
      for (int i = 0; i < 20; i++) { float m = metal(z); if (m < .002) return c + left * gold(z, d, facing(3, z), hue); z += d * m; if (m > 3.) break; }
      return c + left * room(p, d, hue);
    }
  }
  return c + left * vec3(.32, .13, .05);
}

vec3 look(vec3 eye, vec3 d, float hue) {
  mat3 back = transpose(turn);
  vec3 shift = vec3(0, lift, 0);
  vec3 c = trace(back * (eye - shift), back * d, hue);
  // The floor is polished, so it shows the bottle again, upside down.
  if (d.y < -.001) {
    float t = (FLOOR - eye.y) / d.y;
    vec3 q = eye + d * t, o = back * (eye - shift), e = back * d;
    vec2 b = crossing(o - vec3(0, .5, 0), e, vec3(.95, 1.65, .47));
    bool first = b.x > b.y || b.x > t;
    if (first && t < 14.) {
      vec3 r = vec3(d.x, -d.y, d.z), ro = back * (q - shift), rd = back * r;
      vec2 m = crossing(ro - vec3(0, .5, 0), rd, vec3(.95, 1.65, .47));
      if (m.x < m.y && m.y > 0.) {
        float gloss = (.10 + .5 * pow(1. + d.y, 4.)) * exp(-max(0., m.x) * .55) * stage.x;
        c = mix(c, trace(ro, rd, hue), gloss);
      }
    }
  }
  return min(c, vec3(14));
}

void main() {
  up = normalize(transpose(turn) * vec3(slosh.x, 1, slosh.y));
  vec2 u = (gl_FragCoord.xy + jitter - view.yz * size) / min(size.x, size.y * .62) * view.x;
  vec3 eye = vec3(0, 1.55, 9.);
  vec3 ahead = normalize(vec3(0, .36, 0) - eye), side = normalize(cross(ahead, vec3(0, 1, 0))), top = cross(side, ahead);
  vec3 d = normalize(ahead + (u.x * side + u.y * top) * .33);

  // Three rays: a reddish one, a greenish one and a bluish one.
  vec3 sum = vec3(0), total = vec3(0);
  for (int i = 0; i < 3; i++) {
    float hue = (float(i) + phase) / 3.;
    vec3 share = max(vec3(0), 1. - abs(hue - vec3(.1667, .5, .8333)) * 2.6);
    sum += share * look(eye, d, hue);
    total += share;
  }
  colour = vec4(sum / total, 1);
}`;

// Mixes this frame with the ones before it.
export const BLEND = `#version 300 es
precision highp float;
out vec4 colour;
uniform sampler2D fresh, before;
uniform float amount;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  colour = mix(texelFetch(before, p, 0), texelFetch(fresh, p, 0), amount);
}`;

// Adds the glow around bright spots and turns light into screen colours.
export const FINISH = `#version 300 es
precision highp float;
out vec4 colour;
uniform sampler2D picture;
uniform vec2 screen;
vec3 blurred(vec2 u, float level) {
  vec2 s = exp2(level) / vec2(textureSize(picture, 0));
  vec3 c = textureLod(picture, u, level).rgb * 4.;
  for (int i = 0; i < 8; i++) { float a = float(i) * .7854; c += textureLod(picture, u + s * vec2(cos(a), sin(a)), level).rgb; }
  return c / 12.;
}
void main() {
  vec2 u = gl_FragCoord.xy / screen;
  vec3 c = texture(picture, u).rgb;
  vec3 glow = max(vec3(0), blurred(u, 3.) - 1.1) * .10 + max(vec3(0), blurred(u, 4.5) - .9) * .10 + max(vec3(0), blurred(u, 6.) - .8) * .08;
  c += glow;
  c *= 1. - .22 * dot(u - .5, u - .5) * 2.;
  c *= .85;
  c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14);
  c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
  colour = vec4(c + grain / 255., 1);
}`;
