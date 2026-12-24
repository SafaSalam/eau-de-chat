// The backup, for devices that can't draw the glass live: 48 ready-made pictures of the bottle turning.

const COUNT = 48;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

export function showPictures() {
  const box = document.createElement('div');
  box.id = 'pictures';
  box.tabIndex = 0;
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', 'A glass perfume bottle called eau de chat. Use the left and right arrow keys to turn it.');
  const pictures = Array.from({ length: COUNT }, (_, i) => {
    const picture = new Image();
    picture.alt = '';
    picture.draggable = false;
    picture.src = `images/spin/${String(i).padStart(2, '0')}.jpg`;
    box.append(picture);
    return picture;
  });
  document.body.prepend(box);

  let turn = 3; // which picture, as a number that can run past the ends
  let speed = calm.matches ? 0 : 5;
  let held = null;
  let shown = null;
  let previous = performance.now();

  function frame(now) {
    const time = Math.min(0.05, (now - previous) / 1000);
    previous = now;
    if (!held) turn += speed * time;
    const next = pictures[((Math.round(turn) % COUNT) + COUNT) % COUNT];
    // Skip any picture that hasn't arrived yet.
    if (next !== shown && next.complete && next.naturalWidth) {
      shown?.classList.remove('on');
      next.classList.add('on');
      shown = next;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  box.addEventListener('pointerdown', (event) => {
    box.setPointerCapture(event.pointerId);
    held = { id: event.pointerId, x: event.clientX, turn };
    speed = 0;
  });
  box.addEventListener('pointermove', (event) => {
    if (held?.id === event.pointerId) turn = held.turn + (event.clientX - held.x) / 9;
  });
  for (const name of ['pointerup', 'pointercancel']) box.addEventListener(name, () => (held = null));
  box.addEventListener('keydown', (event) => {
    const by = { ArrowLeft: -2, ArrowRight: 2 }[event.key];
    if (!by) return;
    event.preventDefault();
    speed = 0;
    turn += by;
  });
}
