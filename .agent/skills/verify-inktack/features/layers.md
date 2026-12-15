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
2. Click **Bring forward**. Rectangle becomes the first object. Click **Bring forward** and **Bring to front** again. Both stay enabled and the order stays the same. Undo once to return Rectangle to the back, then redo. Use **Send backward** to restore the original order.
3. Focus an object and press Shift+F10. Choose **Lock**. Press Escape, select the locked shape on its outline and use **Unlock selection**.
4. Overlap two imported images of different colors. Change their order and inspect the overlap in a downloaded canvas PNG. Undo and verify the original color.
5. Draw a rectangle and an ellipse. Connect them with an arrow. Select the ellipse and use **Bring to front**. A clear ellipse still shows the shaft behind it. Apply **Fill Rose** and check that the covered shaft disappears. Use **Send backward** and check that the shaft reappears without either endpoint moving.

## Gotchas

Up and Down on a focused object navigate the stack. On the canvas they nudge the selection. A locked shape permits click-through to an unlocked shape below it.
