# Eau de chat

[![Live demo](https://img.shields.io/badge/Live%20demo-2EA44F)](https://safasalam.github.io/eau-de-chat/)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)
![WebGL](https://img.shields.io/badge/WebGL-990000?logo=webgl&logoColor=white)

![A glass perfume bottle with gold perfume and a photo of a cat inside](images/preview.jpg)

A perfume that doesn't exist, in a glass bottle drawn live in your browser. **[Try it here](https://safasalam.github.io/eau-de-chat/)**: move your cursor to tilt it, and drag to spin it. There's something on the back.

This is day 3 of learning computer graphics from scratch, by philsafa. It's about why glass looks like glass.

## How it works

For every pixel, the code follows light backwards from your eye and asks where it came from.

1. **Shape.** The bottle is a few lines of maths that say how far any point is from its surface. There is no 3D model file.
2. **Shine.** Some light bounces off the glass, so you see the studio lights in it. Glass reflects about 4% when you look straight at it, and almost everything at a steep angle.
3. **Bending.** The rest goes in, and changes direction every time it moves between air, glass and perfume. That is why the cat repeats in the thick edges.
4. **Colour splitting.** Glass bends blue a little more than red, so each colour is followed separately. White light comes out with coloured edges.
5. **Perfume.** It soaks up blue light first, so what gets through looks gold. The more perfume light crosses, the deeper the colour.

When you stop moving, it keeps adding frames together, so the picture gets cleaner.

## What's faked

- The colour splitting is stronger than real glass. Slide it down to about a tenth of the way for something more realistic.
- The gold light on the floor uses how much glass and perfume the light crosses, but not how it bends.
- The perfume leans as one flat surface when it swings. Real liquid makes waves.

## Run it

There is nothing to install. Start any web server in this folder:

```bash
python3 -m http.server
```

Then open http://localhost:8000. To run the tests, you need Node 22:

```bash
node --test
```

## Where things are

- `src/optics.js`: the rules for bending and bouncing light, in plain JavaScript, with tests
- `src/shader.js`: the bottle, the studio and the light, run for every pixel on the graphics card
- `src/renderer.js`: sets up the graphics card and adds frames together
- `src/simple.js`: ready-made pictures, for devices that can't draw the glass live
- `src/app.js`: tilting, spinning, swinging perfume and the buttons

Built with help from AI. The font is [Bodoni Moda](https://github.com/indestructible-type/Bodoni), under the [Open Font License](fonts/LICENSE).

## The series

Learning computer graphics from scratch, by philsafa.

| Day | Project |
| --- | --- |
| 1 | [Tiny graphics engine](https://github.com/SafaSalam/tiny-graphics-engine): a photo rebuilt from straight lines |
| 2 | [A cat behind a black hole](https://github.com/SafaSalam/black-hole): light bent live in the browser |
| 3 | [This cat is one flat photo](https://github.com/SafaSalam/cat-3d): a 3D engine in plain JavaScript |
| 3 | [Eau de chat](https://github.com/SafaSalam/eau-de-chat): why glass looks like glass |
| 4 | [Tree from code](https://github.com/SafaSalam/tree-from-code): a tree grown to match a photo |
