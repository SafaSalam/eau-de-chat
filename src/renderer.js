// Sets up the graphics card, and keeps adding frames together while nothing moves, so the picture gets cleaner.

import { BLEND, FINISH, TRACE } from './shader.js';

const TRIANGLE = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID % 2, gl_VertexID / 2) * 4. - 1., 0, 1); }`;

// Turns left/right, then up/down. Written in columns, the way the graphics card reads it.
export function turnMatrix(yaw, pitch) {
  const [c, s, C, S] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  return [c, S * s, -C * s, 0, C, S, s, -S * c, C * c];
}

export function createRenderer(canvas, { cat, label }) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('WebGL2 is off');
  // Either of these lets us add frames together with more detail than a normal picture holds.
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('This graphics card cannot store light');
  gl.getExtension('OES_texture_float_linear');

  function program(source) {
    const made = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, TRIANGLE], [gl.FRAGMENT_SHADER, source]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      gl.attachShader(made, shader);
    }
    gl.linkProgram(made);
    if (!gl.getProgramParameter(made, gl.LINK_STATUS)) {
      if (gl.isContextLost()) throw new Error('The graphics card stopped while getting ready');
      const log = [...(gl.getAttachedShaders(made) ?? []).map((s) => gl.getShaderInfoLog(s)), gl.getProgramInfoLog(made)];
      throw new Error(`The graphics card refused the code: ${log.filter(Boolean).join(' ').trim().slice(0, 300)}`);
    }
    const places = {};
    return { made, at: (name) => (places[name] ??= gl.getUniformLocation(made, name)) };
  }
  const trace = program(TRACE);
  const blend = program(BLEND);
  const finish = program(FINISH);

  function picture(source) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    // No mipmaps while tracing: bent light jumps around, which makes them show up as lines.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    return texture;
  }
  const textures = [picture(cat), picture(label)];

  let buffers = [];
  let width = 0;
  let height = 0;
  let count = 0;
  let ticks = 0;

  function resize(w, h) {
    if (w === width && h === height) return;
    [width, height, count] = [w, h, 0];
    canvas.width = w;
    canvas.height = h;
    for (const b of buffers) {
      gl.deleteTexture(b.texture);
      gl.deleteFramebuffer(b.frame);
    }
    buffers = [0, 1, 2].map(() => {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RGBA16F, w, h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const frame = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      return { texture, frame };
    });
  }

  function use(program, target, inputs) {
    gl.useProgram(program.made);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0, 0, width, height);
    Object.entries(inputs).forEach(([name, texture], i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(program.at(name), i);
    });
  }

  // `moved` starts the picture again, keeping a little of the last frame to hide jagged edges.
  // Otherwise this frame is added to the ones before.
  function draw({ yaw, pitch, lift = 0, lamp = [0, 0], slosh = [0, 0], stage = [1, 1, 1, 0.14], view = [1, 0.5, 0.5] }, moved) {
    const first = count === 0;
    count = moved ? 1 : count + 1;
    const [fresh, before, after] = buffers;
    const n = count;
    ticks++;
    use(trace, fresh.frame, { cat: textures[0], label: textures[1] });
    gl.uniform2f(trace.at('size'), width, height);
    gl.uniform2f(trace.at('jitter'), ((ticks * 0.7548777) % 1) - 0.5, ((ticks * 0.5698403) % 1) - 0.5);
    gl.uniform1f(trace.at('phase'), n === 1 ? 0.5 : (n * 0.618034) % 1);
    gl.uniformMatrix3fv(trace.at('turn'), false, turnMatrix(yaw, pitch));
    gl.uniform1f(trace.at('lift'), lift);
    gl.uniform2f(trace.at('lamp'), ...lamp);
    gl.uniform2f(trace.at('slosh'), ...slosh);
    gl.uniform4f(trace.at('stage'), ...stage);
    gl.uniform3f(trace.at('view'), ...view);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    use(blend, after.frame, { fresh: fresh.texture, before: before.texture });
    gl.uniform1f(blend.at('amount'), first ? 1 : moved ? 0.65 : 1 / n);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, after.texture);
    gl.generateMipmap(gl.TEXTURE_2D);
    use(finish, null, { picture: after.texture });
    gl.uniform2f(finish.at('screen'), width, height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    buffers = [fresh, after, before];
    return n;
  }

  return { resize, draw, wait: () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)) };
}

// The writing on the bottle. Red is printed on the front, green on the back of the photo.
export async function printLabel() {
  await Promise.all([document.fonts.load('98px Bodoni'), document.fonts.load('italic 36px Bodoni')]);
  const canvas = document.createElement('canvas');
  canvas.width = 1840;
  canvas.height = 2200;
  const pen = canvas.getContext('2d');
  pen.scale(2, 2);
  pen.fillRect(0, 0, 920, 1100);
  pen.globalCompositeOperation = 'lighter';
  pen.textAlign = 'center';
  const write = (colour, font, text, y) => {
    pen.fillStyle = colour;
    pen.font = font;
    pen.fillText(text, 460, y);
  };
  write('#f00', '98px Bodoni', 'eau de chat', 868);
  write('#f00', 'italic 36px Bodoni', 'smells like tuna', 934);
  write('#0f0', '46px Bodoni', 'Ingredients', 400);
  ['tuna, sunbeams, one sock,', 'the top of the fridge,', '3am, more tuna'].forEach((line, i) => write('#0f0', 'italic 40px Bodoni', line, 480 + i * 58));
  write('#0f0', '30px Bodoni', 'not tested on dogs', 690);
  return canvas;
}
