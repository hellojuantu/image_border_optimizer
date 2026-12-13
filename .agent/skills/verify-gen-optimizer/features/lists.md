# Keyed lists

A list keeps the same DOM node for a matching key. In the editor, a layer keeps its controls while neighboring rows change. Keyboard commands still target the moved layer.

## Sub-features

- `keys` accepts replacements with stable IDs and rejects duplicate IDs before changing the list.
- `identity` preserves the original row across insertion, reorder, relabel and removal of a neighbor.
- `focus` keeps the moved button active after a menu round trip.
- `restore` reopens the saved order.

## How to get to it (user POV)

Call `GenList.render` with new records keyed by ID. In the editor, press R and drag a rectangle. Press O and drag an ellipse beside it. In **Layers**, move Rectangle up. Use Enter to edit its label or Shift+F10 to open **Layer actions**.

## Driving it with Playwright

Preconditions: Start each editor test on an empty desktop board at 100% zoom.

- **Replace records.** Run `node --test test/gen_runtime.test.cjs`. Draft becomes Published on the same node. A duplicate ID raises `Duplicate list key` and leaves First and Published in order.
- **Update rows.** Run `node --test test/keyed_layers.test.cjs`. Rename the moved rectangle to Build, move it down and delete Ellipse. The original row survives and both move buttons become disabled.
- **Follow focus.** Run `.agent/skills/verify-gen-optimizer/check proof`. After Move up, the original Rectangle button has focus. Shift+F10 opens Layer actions. Escape returns to the pressed Rectangle button.
- **Reload.** The last step reopens the page. Compare the restored list with the moved list. Both show Rectangle above Ellipse.
- **Reorder cost.** Run `node --test test/gen_runtime.test.cjs test/gen_commit.test.cjs test/keyed_layers.test.cjs`. Check that a permutation of four existing rows keeps the longest ordered subsequence in place. Moving the first of 100 rows to the end and back adds one node each way. Repeating the order adds none. Switching canvases leaves unrelated rows untouched.
- **Partial updates.** Run `node --test test/gen_view.test.cjs`. Watch DOM mutations when selecting and locking layers. Unchanged fields stay untouched and a detached button cannot act on a new canvas.

## Gotchas

Scope Rectangle to the Layers region to avoid the drawing tool. Compare element identity within one page lifetime and saved order across reloads. The drag test in `test/keyed_layers.test.cjs` drags the layer and canvas handles. Check the active canvas after reordering and both lists after reload.
