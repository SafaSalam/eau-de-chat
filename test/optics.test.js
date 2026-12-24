import test from 'node:test';
import assert from 'node:assert/strict';
import { AIR, GLASS, PERFUME, indexFor, mirrorAmount, reflect, refract } from '../src/optics.js';

const UP = [0, 1, 0];
const DOWN = [0, -1, 0];
const at = (degrees) => [Math.sin((degrees * Math.PI) / 180), -Math.cos((degrees * Math.PI) / 180), 0];
const angle = (d) => (Math.asin(Math.hypot(d[0], d[2])) * 180) / Math.PI;
const near = (a, b, gap = 1e-9) => assert.ok(Math.abs(a - b) < gap, `${a} is not ${b}`);

test('light going straight in does not bend', () => {
  near(angle(refract(DOWN, UP, AIR, GLASS)), 0);
});

test("bending follows Snell's law", () => {
  // 30 degrees in air becomes 19.47 degrees in glass with an index of 1.5.
  near(angle(refract(at(30), UP, AIR, 1.5)), 19.4712, 1e-3);
});

test('light leaves a flat pane in the direction it arrived', () => {
  const inside = refract(at(50), UP, AIR, GLASS);
  const out = refract(inside, UP, GLASS, AIR);
  out.forEach((v, i) => near(v, at(50)[i]));
});

test('light gets trapped inside glass past 41.8 degrees', () => {
  assert.ok(refract(at(41.7), UP, 1.5, AIR));
  assert.equal(refract(at(41.9), UP, 1.5, AIR), null);
});

test('glass reflects 4% head on and almost everything at a glancing angle', () => {
  near(mirrorAmount(1, AIR, 1.5), 0.04);
  assert.ok(mirrorAmount(0.02, AIR, 1.5) > 0.9);
  assert.ok(mirrorAmount(1, GLASS, PERFUME) < 0.01);
});

test('blue bends more than red, and no split means no colours', () => {
  const bend = (colour, split) => angle(refract(at(45), UP, AIR, indexFor(GLASS, colour, split)));
  assert.ok(bend(1, 0.05) < bend(0, 0.05));
  near(bend(1, 0), bend(0, 0));
});

test('bouncing keeps the same angle', () => {
  const out = reflect(at(35), UP);
  near(angle(out), 35);
  assert.ok(out[1] > 0);
});
