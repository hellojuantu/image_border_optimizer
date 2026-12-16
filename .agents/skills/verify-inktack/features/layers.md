# Object order and keyboard selection

## Sub-features

Inspect the stacking order, select an obscured shape and move it one step or to either end of the stack.

## How to get to it

Draw a rectangle, then an ellipse. Select either outline and look for **Layers** and **Actions** in the right inspector. On a phone, tap **Properties**.

## Driving it

```sh
node --test test/layer_output.test.cjs test/arrow_stacking.test.cjs
node --test test/keyed_layers.test.cjs test/board_file.test.cjs test/context_menu.test.cjs test/pending_paste.test.cjs test/transform.test.cjs test/editor.test.cjs test/lock.test.cjs test/arrow_anchors.test.cjs
```

1. Focus the canvas and press Tab to reach **Canvas objects**. With the ellipse selected, press Down then Space to select Rectangle. The canvas regains focus.
2. Focus an object and press Shift+F10. Choose **Lock**. Press Escape, select the locked shape on its outline and use **Unlock selection**.
3. Overlap two imported images of different colors. Change their order and inspect the overlap in a downloaded canvas PNG. Undo and verify the original color.
4. On a fresh board draw an empty rectangle first, then a **Rose** rectangle beside it. Draw an arrow from inside the pink rectangle to the empty one. Select the arrow and choose **Send to back**. **Bring forward** once moves it above the empty rectangle. A second click reveals the shaft over the pink fill. Undo hides it again. Both endpoints stay put.
5. Reload with the arrow behind the fill. In both PNG and SVG canvas previews the fill still hides the shaft. Bring the arrow to the front and repeat. The shaft should now be visible.
6. Send the arrow to the back again. Press its bound handle and release 2 CSS pixels away without an intervening move event. Neither endpoint nor the order should change. Repeat at 3 pixels inside the fill. The changed binding brings the arrow forward. Undo restores its position and order.

## Gotchas

Up and Down on a focused object navigate the stack. On the canvas they nudge the selection. A locked shape permits click-through to an unlocked shape below it.
