# Canvases and recovery

```sh
.agent/skills/verify-inktack/check.cjs run welcome canvases history
```

Start with a disposable profile. Keep the same origin and profile for reloads and competing tabs. Use a fresh profile to verify a downloaded board.

## First marks

- On **Getting started**, check that **Open images**, **Open board** and **Browse examples** clear the tools and zoom controls at 320 × 460. Cancel the image picker. The guide stays visible and Undo stays disabled.
- Start a Rectangle or Text drag. Press Escape before releasing. Check immediately for the guide, no layer and no undo step. Reloading can hide a stale guide. During a Hand drag, switch to Select and expect the guide only on release.
- Choose Pen. Properties can appear, but **Canvases and layers** waits for the first committed stroke. Toggle it without losing Properties or zoom. Undo the stroke, then press Escape to leave Pen and reveal the guide.

## Separate drafts

- Run `.agent/skills/verify-inktack/check.cjs run gallery`. Each gallery link must open the named drawing. Save it and use **Open board** in a fresh profile. Compare the paper and every layer in order, including bindings and group IDs. The TAP parent counts separately from the examples.
- Open **Browse examples → Release flow** in the same tab. Edit it, open **Main menu → Examples** and press Escape. Undo must still work. Make another edit, switch examples and return. Each example keeps its own changes. **My board** returns to the primary draft.
- **Clear** the only demo canvas, undo, redo and reload. Expect the original layers, selection, grid and zoom with Undo disabled. Repeat with **New canvas** after clearing. Both empty canvases must survive reload.

## Canvas list and history

- At 701 × 390 choose **Main menu → New canvas**, toggle the panel and reload. The switcher stays available and the guide stays hidden. Delete the first row. Check that **Cancel** has focus, then confirm **Delete**. The guide centers in the window.
- Without another click, press Ctrl+Z **once**. Both rows return in order with Canvas 2 active. A closed dialog can swallow the first shortcut. Redo and reload. Only Canvas 2 remains. Add another canvas and expect Canvas 3.
- Rename with F2, keeping the extension. Drag a row by its handle, switch canvases and reload. Check row order, active canvas and its layers.
- In three canvases draw a rectangle, diamond and ellipse respectively. Delete the active middle canvas. The rectangle appears. Undo once. The first canvas stays active. Reopen the middle canvas, nudge its diamond and check the third still contains the ellipse.

## Recovery

- Reload a draft containing images. Wait for **Opening InkTack** to finish before checking the layers. A startup failure should replace progress with a working **Reload** action. Leaving during a drag must preserve the last completed geometry.
- Open two tabs before editing. Draw a rectangle in A and a diamond in B. B should warn once and still allow Undo and Redo. Use **Save board** in B **before reloading**. Open the file in a fresh profile and edit the diamond. Reload B to recover A’s rectangle. Zoom alone in B must never overwrite A’s edits.
- Open a saved multi-canvas board on a pristine board and check the active canvas. Repeat on an empty canvas with **Grid** enabled to exercise append. One undo removes the appended canvases. A malformed file or unreadable embedded image must leave both drawing and history intact.
