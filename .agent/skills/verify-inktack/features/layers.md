# Object order and keyboard selection

## Sub-features

Inspect the stacking order, select an obscured shape and move it one step or to either end of the stack.

## How to get to it

Draw a rectangle, then an ellipse. Select either outline and look for **Layers** and **Actions** in the right inspector. On a phone, tap **Properties**.

## Driving it

```sh
node --test test/keyed_layers.test.cjs test/context_menu.test.cjs test/pending_paste.test.cjs test/transform.test.cjs test/editor.test.cjs test/lock.test.cjs
```

1. Focus the canvas and press Tab to reach **Canvas objects**. With the ellipse selected, press Down then Space to select Rectangle. The canvas regains focus.
2. Click **Bring forward**. Rectangle becomes the first object. Both forward controls disable. Use **Send backward** to restore the original order.
3. Focus an object and press Shift+F10. Choose **Lock**. Press Escape, select the locked shape on its outline and use **Unlock selection**.
4. Overlap two imported images of different colors. Change their order and inspect the overlap in a downloaded canvas PNG. Undo and verify the original color.

## Gotchas

Up and Down on a focused object navigate the stack. On the canvas they nudge the selection. A locked shape permits click-through to an unlocked shape below it.
