# Cut, copy and paste

## Sub-features

Editable groups, system text, image MIME fallback, clipboard permissions and pending reads during canvas edits.

## How to get to it

Focus the canvas for Ctrl+X, Ctrl+C and Ctrl+V. Right-click blank space for **Paste**. After copying layers the menu offers **Paste copied layers** and **Paste from clipboard**. In **Main menu**, Tab from **New canvas** to **Paste image** for images only. The suites simulate clipboard events, browser reads and permission failures.

## Driving it

1. Label a rectangle `Node`, connect it to an ellipse with an arrow and group all three. Cut, undo, create a new canvas and paste. Click the Node row. Arrow, Ellipse and Node should all select. Undo removes only the pasted group. Return to the first canvas and check all three layers remain editable.
2. Copy a rectangle and supply `System text` to the browser read. Right-click at (420, 420) at 100% zoom. **Paste copied layers** puts an editable rectangle there. Undo and choose **Paste from clipboard** at the same spot. Press Enter to edit `System text`. Copy a text layer named `Roadmap` in another tab and choose **Paste from clipboard** here. Its `application/x-inktack` ID is local to the source tab, so expect editable plain text.
3. Insert [tile.png](../../../../test/fixtures/tile.png), move it 60 pixels right and paste a file named `pasted.png` with a text alternative. Expect just the image above the tile. Undo leaves the tile in its new position. With **Paste image**, a PNG followed by a separate text item also yields one image.
4. Supply one item advertising `image/svg+xml`, `image/png` and `text/plain`. Make the SVG read throw `NotFoundError`. **Paste** adds one `clipboard_*.png`. Make PNG unavailable too. **Paste image** reports **The clipboard contains no images.** without editing. Canvas **Paste** inserts the fallback text.
5. Type `Draft`, right-click blank space and deny the read. Expect a clipboard permissions error and only Draft committed. Remove the read API. **Paste** disables, **Select all** receives focus and Escape restores canvas focus.

```sh
node --test test/clipboard.test.cjs test/context_menu.test.cjs test/pending_paste.test.cjs test/lock.test.cjs test/editor.test.cjs test/file_menu.test.cjs test/export_image.test.cjs .agent/skills/verify-inktack/workflows.test.cjs
node --test .agent/skills/verify-inktack/import-crop.test.cjs
```

## Gotchas

In **Font size**, cut and paste stay in the field. From the **4 px** button, paste `New` immediately and press Delete. Only New disappears.

For each timing check draw a rectangle, start a blank-space paste and hold the browser read until the indicated action. Use the delayed reads in the suites above.

- Undo the rectangle, then finish the read. Undo again to remove the paste. Repeat after A → B and A → B → A. Expect **Canvas changed. Try importing again.** and no insertion on either canvas.
- Finish while dragging a second rectangle. Expect **Finish the current action and try again.** Release to keep both rectangles. Repeat with a diamond and finish after release. One Undo removes the paste and the next removes the diamond.
- Open the rectangle menu before the read finishes. **Delete** still removes the rectangle. Repeat with a locked row and **Unlock**. Undo relocks that row. During a row drag, move Rectangle above Ellipse after the paste arrives. Rectangle stays selected beneath the paste and the order survives reload.
- Type `part`, finish the read and type `two`. Escape commits `parttwo`. Undo restores `part` and a second Undo removes the paste. Repeat with stroke width 18 pending. Focus stays in the field and Enter applies 18 to the rectangle.
- Set an image to 42% opacity before completion. **Bring to front** becomes available and undoing the paste preserves 42%. Repeat with **Find** open on `Late`. The search closes. Repeat with **Export image** open. The downloaded PNG keeps the preview dimensions.
