# Eraser

## Sub-features

Preview a sweep, recover individual hits, cancel or commit the sweep and check which parts of a shape can be erased.

## How to get to it

Use Pen (P) at **4 px** to draw two vertical strokes from y = 180 to 300 at x = 380 and 520. Choose **Eraser** (E) with **Lock tool** off.

## Driving it

1. Sweep quickly from (320, 240) to (580, 240) and hold the pointer down. Both entire strokes fade, including the portions above the sweep. Both objects remain in **Canvas objects**.
2. Hold Alt or Option and retrace to (480, 240). Only the right stroke recovers. Press Escape before releasing. Both strokes return to their original opacity. Release the pointer, repeat the full sweep, retrace with Alt and release to remove just the left stroke. Undo once.
3. Sweep across both again and release without retracing. Both objects disappear and Eraser stays active. One Undo restores both. Redo removes both in one step.
4. Draw an unfilled, unlabeled rectangle at 50% opacity. Press E and sweep well inside it, then start another sweep across the border. Only the border hit fades the shape. Press Escape and verify 50% opacity returns. Rotate the rectangle, press E and repeat on its visible edge.

```sh
node --test test/eraser.test.cjs test/drawing.test.cjs test/lock.test.cjs test/rotated_hits.test.cjs
```

## Gotchas

Alt recovers hits during the current sweep. After release use Undo. Group the two strokes and tap one with Eraser to remove both. Undo, lock the group and repeat. Neither member should fade. Pointer cancellation and lost capture discard the preview without adding an undo step.
