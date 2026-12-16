# Getting started and the first mark

## Sub-features

- Welcome actions, narrow windows and contrast on custom paper
- Cancellation, the first stroke and tool selection

## How to get to it

Open a blank board with **Select** active. **Getting started** appears, **Undo** is disabled and no inspector occupies the canvas.

## Driving it

```sh
node --test test/welcome.test.cjs test/welcome_layout.test.cjs
```

1. At 320 × 460 check that **Open images**, **Open board** and **Browse examples** clear the drawing tools and zoom controls. Cancel the image picker. The guide stays visible and **Undo** stays disabled.
2. On desktop start a **Rectangle** drag from (340, 160) to (440, 250). Press Escape before releasing. Repeat with **Text**. Check immediately for the guide, no layer, no text field and no undo step. During a **Hand** drag press V for **Select**. The guide returns only on release.
3. Press P. The guide disappears and pen controls appear on the right. Drag from (360, 180) to (430, 240). Check that no panel opens on the left.
4. Undo the stroke. The guide stays hidden until Escape leaves **Pen**. Redo hides it again. Undo once more in **Select** and open `test/fixtures/tile.png` via **Open images**. Expect one editable image.

## Gotchas

- Reloading can conceal a stale guide. Inspect each cancellation before navigating away.
- On an empty canvas set **Main menu → Background** to `#202124` at 390 × 844. Reload at desktop width. Check the heading before and after reload. It stays white in the light theme and `#17171c` in the dark theme. The actions remain readable in both.
