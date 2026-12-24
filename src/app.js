import { createRenderer, printLabel } from './renderer.js';
import { showPictures } from './simple.js';

const $ = (id) => document.getElementById(id);
const canvas = $('stage');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// Each step switches on one more thing: [shine, glass, perfume].
const STEPS = {
  shape: { on: [0, 0, 0], about: 'Just a shape. No reflections, and no light going through.' },
  shine: { on: [1, 0, 0], about: 'Now it reflects the lights around it, but it still looks solid.' },
  glass: { on: [1, 1, 0], about: 'Light goes through and bends on the way in and out. Now it looks like glass.' },
  perfume: { on: [1, 1, 1], about: 'Perfume soaks up blue light, so what gets through is gold. Look at the floor.' },
};

let renderer;
let step = 'perfume';
let quality = 0.35; // starts low, then goes up or down to suit the device
let limit = 1; // the highest quality this device has managed
let resets = 0;
let pictures;
let sharp = false; // full quality while things are still
let frames = 0;
let times = [];
let previous = 0;
let started = 0;
let lastTouch = -Infinity;
let lastChange = 0;
let before = '';
let arriving = true; // spinning round to face you at the start
let drag = null;

const pointer = { x: 0, y: 0 };
const bottle = { yaw: -2.6, pitch: -0.06, spin: 0, home: 0.36, tiltX: 0, tiltY: 0 };
const lamp = [0, 0];
const slosh = { x: 0, z: 0, vx: 0, vz: 0 };
const stage = [1, 1, 1];
let split = 0.14;

const ease = (from, to, speed, time) => (Math.abs(to - from) < 0.0004 ? to : from + (to - from) * (1 - Math.exp(-speed * time)));
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));

function fit() {
  const { clientWidth: w, clientHeight: h } = canvas;
  const wanted = Math.min(devicePixelRatio || 1, 2) * (sharp ? Math.min(1, quality * 2.5) : quality);
  const scale = Math.min(wanted, Math.sqrt(2.6e6 / (w * h)));
  renderer.resize(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
}

// Zoom, and where the middle of the view goes: over to the right on wide screens, higher up on phones.
function view() {
  const { clientWidth: w, clientHeight: h } = canvas;
  if (w >= 896) return [1.02, 0.64, 0.5];
  const covered = document.querySelector('.controls').offsetHeight;
  const title = document.querySelector('header').offsetHeight;
  const room = Math.max(200, h - covered - title);
  const zoom = Math.max(1.02, (1.25 * h * 0.62) / room / Math.max(1, (h * 0.62) / w));
  return [zoom, 0.5, clamp(1 - (title + room * 0.52) / h, 0.45, 0.7)];
}

function move(now, time) {
  const idle = !calm.matches && now - lastTouch > 7000;
  const t = (now - started) / 1000;
  const oldYaw = bottle.yaw + bottle.tiltX;
  const oldPitch = bottle.pitch + bottle.tiltY;

  if (!drag) {
    bottle.yaw += bottle.spin * time;
    bottle.spin = Math.abs(bottle.spin) < 0.02 ? 0 : bottle.spin * Math.exp(-2.2 * time);
    if (arriving) bottle.yaw = calm.matches ? bottle.home : ease(bottle.yaw, bottle.home, 1.9, time);
  }
  const x = idle ? Math.sin(t * 0.55) * 0.9 : pointer.x;
  const y = idle ? Math.sin(t * 0.37) * 0.5 : pointer.y;
  bottle.tiltX = ease(bottle.tiltX, drag ? 0 : x * 0.42, 5, time);
  bottle.tiltY = ease(bottle.tiltY, y * 0.16, 5, time);
  lamp[0] = ease(lamp[0], x * 0.75, 6, time);
  lamp[1] = ease(lamp[1], y * 0.8, 6, time);

  // The perfume swings behind the bottle and settles, like a weight on a spring.
  if (!calm.matches && time > 0) {
    const turnX = clamp((bottle.yaw + bottle.tiltX - oldYaw) / time, -6, 6);
    const turnY = clamp((bottle.pitch + bottle.tiltY - oldPitch) / time, -6, 6);
    const small = time / 4;
    for (let i = 0; i < 4; i++) {
      slosh.vx += (-70 * (slosh.x - turnX * 0.055) - 3.2 * slosh.vx) * small;
      slosh.vz += (-70 * (slosh.z - turnY * 0.12) - 3.2 * slosh.vz) * small;
      slosh.x += slosh.vx * small;
      slosh.z += slosh.vz * small;
    }
    if (Math.abs(slosh.x) + Math.abs(slosh.z) + Math.abs(slosh.vx) * 0.1 + Math.abs(slosh.vz) * 0.1 < 0.002) Object.assign(slosh, { x: 0, z: 0, vx: 0, vz: 0 });
  }
  STEPS[step].on.forEach((v, i) => (stage[i] = calm.matches ? v : ease(stage[i], v, 4, time)));
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!renderer) return;
  const gap = now - previous;
  previous = now;
  move(now, Math.min(0.05, gap / 1000));

  const picture = {
    yaw: bottle.yaw + bottle.tiltX,
    pitch: bottle.pitch + bottle.tiltY,
    lift: 0.06,
    lamp: [...lamp],
    slosh: [slosh.x, slosh.z],
    stage: [...stage, split],
    view: view(),
  };
  const key = JSON.stringify([picture, canvas.clientWidth, canvas.clientHeight]);
  const moved = key !== before;
  before = key;
  if (moved) {
    lastChange = now;
    frames = 0;
    sharp = false;
    keepUp(gap);
  } else {
    if (now - lastChange > 250) sharp = true;
    // Still: keep adding frames for a cleaner picture, then rest.
    if (frames >= 60) return;
    frames++;
    times = [];
  }
  fit();
  renderer.draw(picture, moved);
}

// Draw as many pixels as this device can manage while the bottle moves.
function keepUp(gap) {
  times.push(gap);
  const total = times.reduce((a, b) => a + b, 0);
  if (times.length < 20 && !(times.length >= 5 && total > 1500)) return;
  const typical = times.sort((a, b) => a - b)[Math.floor(times.length / 2)];
  times = [];
  if (typical > 25) {
    quality = Math.max(0.2, quality * clamp(Math.sqrt(18 / typical), 0.5, 0.9));
    limit = quality; // don't climb back up and stutter again
  } else if (quality < limit) {
    quality = Math.min(limit, quality * 1.3);
  }
}

function aim(event) {
  const { clientWidth: w, clientHeight: h } = canvas;
  pointer.x = clamp((event.clientX / w) * 2 - 1, -1, 1);
  pointer.y = clamp((event.clientY / h) * 2 - 1, -1, 1);
  touched();
}

function touched() {
  lastTouch = performance.now();
}

function listen() {
  addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse' || drag) aim(event);
    if (!drag || event.pointerId !== drag.id) return;
    const now = performance.now();
    const by = (event.clientX - drag.x) * (event.pointerType === 'mouse' ? 0.008 : 0.012);
    bottle.yaw += by;
    drag.speed = drag.speed * 0.6 + (by / Math.max(0.008, (now - drag.time) / 1000)) * 0.4;
    Object.assign(drag, { x: event.clientX, time: now });
  });
  canvas.addEventListener('pointerdown', (event) => {
    canvas.setPointerCapture(event.pointerId);
    arriving = false;
    bottle.yaw += bottle.tiltX;
    bottle.tiltX = 0;
    drag = { id: event.pointerId, x: event.clientX, time: performance.now(), speed: 0 };
    bottle.spin = 0;
    aim(event);
  });
  const drop = (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const resting = performance.now() - drag.time > 90;
    bottle.spin = resting || calm.matches ? 0 : clamp(drag.speed, -9, 9);
    drag = null;
    if (event.pointerType !== 'mouse') pointer.x = pointer.y = 0;
  };
  addEventListener('pointerup', drop);
  addEventListener('pointercancel', drop);
  canvas.addEventListener('keydown', (event) => {
    const by = { ArrowLeft: [-0.25, 0], ArrowRight: [0.25, 0], ArrowUp: [0, -0.3], ArrowDown: [0, 0.3] }[event.key];
    if (!by) return;
    event.preventDefault();
    touched();
    arriving = false;
    bottle.yaw += by[0];
    pointer.y = clamp(pointer.y + by[1], -1, 1);
  });
  $('split').addEventListener('input', () => (split = Number($('split').value)));
  document.querySelector('.steps').addEventListener('change', (event) => setStep(event.target.value));
  // If the graphics card resets, start again with less work. Give up after three goes.
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    renderer = null;
    resets++;
    quality = limit = Math.max(0.2, quality * 0.5);
    if (resets > 2) fail(new Error('The graphics card kept stopping'));
  });
  canvas.addEventListener('webglcontextrestored', () => {
    if (resets > 2) return;
    try {
      renderer = createRenderer(canvas, pictures);
      before = '';
    } catch (error) {
      fail(error);
    }
  });
}

function setStep(name) {
  step = name;
  $('about').textContent = STEPS[name].about;
}

// If the glass can't be drawn live, show ready-made pictures instead, and say why.
function fail(error) {
  if (document.body.classList.contains('failed')) return;
  console.error(error);
  document.body.classList.add('failed');
  $('about').textContent = "This is a simpler version, because your browser couldn't draw the glass live.";
  $('reason').textContent =
    error.message === 'WebGL2 is off'
      ? "To see the full one, turn on graphics acceleration (or hardware acceleration) in your browser's settings, then restart it."
      : `Reason: ${error.message}`;
  showPictures();
}

async function start() {
  const cat = new Image();
  cat.src = 'images/cat.jpg';
  const [label] = await Promise.all([printLabel(), cat.decode()]);
  pictures = { cat, label };
  // Let the page appear first. Getting the glass ready can take a few seconds.
  await new Promise((done) => setTimeout(done, 50));
  renderer = createRenderer(canvas, pictures);
  setStep(document.querySelector('[name="step"]:checked').value);
  split = Number($('split').value);
  listen();
  started = previous = performance.now();
  requestAnimationFrame(frame);
}

start().catch(fail);
