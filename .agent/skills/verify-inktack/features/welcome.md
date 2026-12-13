# Getting started and the first mark

## Sub-features

- Welcome actions, narrow windows and contrast on custom paper
- Cancellation, first stroke and the timing of the canvas panel

## How to get to it

Open InkTack in a disposable profile with a single empty canvas and **Select** active. **Getting started** should appear with **Undo** disabled. Both **Properties** and **Canvases and layers** start hidden.

## Driving it

```sh
node --test test/welcome.test.cjs test/welcome_layout.test.cjs
```

1. At 320 × 460 check that **Open images**, **Open board** and **Browse examples** clear the drawing tools and zoom controls. Cancel the image picker. The guide stays visible and **Undo** stays disabled.
2. On desktop start a **Rectangle** drag from (340, 160) to (440, 250). Press Escape before releasing. Repeat with **Text**. Check immediately for the guide, no layer, no text field and no undo step. During a **Hand** drag press V for **Select**. The guide returns only on release.
3. Press P for **Pen**. The guide disappears and **Properties** appears. Drag from (65, 100) to (130, 150). **Canvases and layers** should appear only after release. Toggle it and check that **Properties** and zoom remain available. Use **Return to content** if the panel covers the stroke.
4. Undo the stroke. The guide stays hidden until Escape leaves **Pen**. Redo hides it again. Undo once more in **Select** and open `test/fixtures/tile.png` via **Open images**. Expect one editable image layer on **Whiteboard.png**.

## Gotchas

- Reloading can conceal a stale guide. Inspect each cancellation before navigating away.
- On an empty canvas set **Main menu → Background** to `#202124` at 390 × 844. Reload at desktop width. The heading should stay white and the actions readable.
- With [two empty canvases](canvases.md) the guide stays hidden even when the panel is closed.
