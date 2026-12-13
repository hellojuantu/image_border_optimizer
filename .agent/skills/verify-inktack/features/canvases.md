# Managing canvases

## Sub-features

- Creating, renaming, switching and reordering canvases
- Delete confirmation, focus after deletion and undo across canvases

## How to get to it

Start with an empty disposable board at 701 × 390. Choose **Main menu → New canvas** to reveal **Canvases and layers**. Toggle the panel and reload. The switcher stays available and the welcome guide stays hidden.

## Driving it

```sh
node --test test/welcome_layout.test.cjs test/keyed_layers.test.cjs
node --test --test-name-pattern='renaming preserves|deleted middle canvas' test/editor.test.cjs .agent/skills/verify-inktack/workflows.test.cjs
```

1. Choose **Delete canvas** on **Whiteboard.png**. Check that **Cancel** has focus. Press Escape to keep both rows. Repeat and confirm **Delete**. The guide centers in the window.
2. Without clicking, press Ctrl+Z once. Expect **Whiteboard.png** followed by **Canvas 2.png**, with the second active. Redo and reload. Only **Canvas 2.png** remains. Choose **New canvas** and expect **Canvas 3.png**.
3. Click the new row and press F2. Check that the selection excludes `.png`. Spaces alone disable **Rename**. Enter `Review` and press Enter for **Review.png**. Draw a rectangle there, drag the canvas handle above **Canvas 2.png** and check that **Review.png** stays active. Switch to **Canvas 2.png** and reload. The reordered list and active row persist. Reopen **Review.png** to check the rectangle.
4. On a fresh board draw a rectangle, diamond and ellipse on three successive canvases. Activate the middle row and delete it. Expect the rectangle. Undo once to restore all three rows in order with the first still active. Reopen the middle row, select the diamond and press Right once. It moves one pixel. The third canvas still contains only the ellipse.

## Gotchas

- Clicking after confirmation hides focus bugs. The first undo shortcut must work even though the button that opened the dialog has disappeared.
- A single populated canvas keeps its handle and hides **Delete canvas**. Drop its handle on the same row and check the selected layer stays selected.
