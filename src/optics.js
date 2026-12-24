// The rules of glass, in plain JavaScript. shader.js does the same sums for every pixel.

export const AIR = 1;
export const GLASS = 1.5;
export const PERFUME = 1.36;

// Glass bends each colour by a different amount. `colour` runs from 0 (red) to 1 (blue).
// Real glass has a `split` of about 0.01 to 0.05. More than that is for show.
export const indexFor = (base, colour, split) => base + (colour - 0.5) * split;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// The direction light takes after bouncing off a surface that faces `normal`.
export function reflect(d, normal) {
  const k = 2 * dot(d, normal);
  return d.map((v, i) => v - k * normal[i]);
}

// The direction light takes after passing from one material into another (Snell's law).
// Returns null if it can't get out and bounces back inside instead.
export function refract(d, normal, from, to) {
  const ratio = from / to;
  const cos = -dot(d, normal);
  const k = 1 - ratio * ratio * (1 - cos * cos);
  if (k < 0) return null;
  return d.map((v, i) => ratio * v + (ratio * cos - Math.sqrt(k)) * normal[i]);
}

// How much light bounces off instead of going through (Schlick's version of Fresnel's equations).
export function mirrorAmount(cos, from, to) {
  const straightOn = ((from - to) / (from + to)) ** 2;
  return straightOn + (1 - straightOn) * (1 - cos) ** 5;
}
