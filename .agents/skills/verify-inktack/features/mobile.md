# Touch and phone layouts

## Sub-features

- Drawing near the footer, dismissing panels and managing layers by touch
- Keeping the caret, color picker and search match visible above the keyboard
- Pinching, rotating and panning during a crop

## How to get to it

Start each journey on a blank board at 100% zoom with touch enabled. Use 390 × 780 in portrait unless a step gives another size. Choose **Pen** and tap **Properties** beside **Export** at the top right to reach colors.

## Driving it

```sh
node --test test/compact_controls.test.cjs
node --test test/mobile.test.cjs test/touch.test.cjs test/touch_transition.test.cjs test/text_next_drag.test.cjs test/welcome_layout.test.cjs
node --test test/crop.test.cjs .agents/skills/verify-inktack/crop.test.cjs
node --test .agents/skills/verify-inktack/touch-properties.test.cjs
```

- **Rotate with a panel open.** Choose **Pen → Properties → Red**. Leave Properties open and rotate to 780 × 390. The panel closes. Tap once at (680, 160). Expect one red dot under your finger. One **Undo** clears it.
- **Dismiss by tapping.** Stay in portrait with Pen active and Properties open. Tap the exposed canvas. The first tap closes the panel and the next draws a dot. Repeat with Text. Only the second tap opens an editor.
- **Use the compact toolbar.** At 320 × 460 check that the welcome actions clear the zoom and drawing controls. At 320 × 568 choose **More tools → Ellipse**. Draw just above the footer. Open **Properties → Actions**, duplicate the ellipse and lock the copy. Unlock and delete the copy. The original remains.
- **Keep the caret.** Choose **Text**, tap the canvas, type `Demo` and place the caret before the last letter. Choose **Properties → Blue**, close Properties with its button and type `!`. Expect blue `Dem!o` in the same editor.
- **Edit and search above the keyboard.** Continue the previous exercise with `Dem!o` still open for editing. Rotate to 844 × 390. Open **Properties → Text color** and focus **Hex color**. The field stays visible and focused as the keyboard opens and the page scrolls. Enter `#2468AC` and confirm. The text color reads `#2468ac`. Commit the text. Choose **Main menu → Find on canvas** and search for `Dem!o`. Rotate with the keyboard visible. The entire word stays between the search bar and the keyboard.
- **Interrupt a stroke.** Use the simulated touch sequence to add a second finger and pinch after nine Pen samples. The stroke disappears and Undo stays disabled. Repeat with ten samples. One stroke survives the pinch. Undo removes it and Redo restores it. Browser cancellation or stylus takeover discards even the longer finger stroke.
- **Draw with a stylus.** On a fresh board, pinch with two fingers while drawing with a stylus. The pen stroke continues and zoom stays at 100%. Reverse the order. Rest a finger on the canvas, draw two strokes with the pen and lift the finger. Only the two pen strokes should remain.
- **Rotate after zooming.** Draw a centered rectangle, pinch to 200% and rotate. The same point stays centered at 200%. From a fresh board in landscape open **Browse examples → Release flow**. Rotate to portrait. The full example still fits and tapping **Fit** leaves zoom unchanged.
- **Pan during a crop.** At 320 × 568 select a 120 × 80 [image](import.md) with a red left half and blue right half. Tap **Fit → Properties → Crop image**. Drag the left edge to the center, lift your finger, pan the image offscreen with two fingers and tap **Return to content**. **Cancel crop** restores the full image. Repeat the crop and pan. After returning, spread two fingers from 100 to 200 pixels apart. Zoom should double. Rotate to 568 × 320 and verify the zoom stays put. Tap **Apply crop**. Expect a 60-pixel-wide layer and blue at (50, 60) in the exported canvas PNG at 1×.

At 844 × 390 with touch enabled, check all 12 tool buttons are 40 px wide. In both themes, the zoom controls should share the surrounding background.

## Gotchas

- Select Diamond, start dragging Rectangle by touch and simulate browser cancellation. Repeat with Escape and window blur. Rectangle returns to its start and Diamond regains selection. On a fresh board, delete the only layer while holding Space and panning with one finger, then add a second finger. The selection stays empty.
- Resize a selected rectangle and lift your finger. Touch it again, keep that finger down, press Escape, undo the resize, then add a second finger. The restored rectangle should have no selection frame at its previous size.
- The two crop suites cover mouse and wheel input and a two-finger pan, pinch and rotation. Lift the first finger before panning so the crop edge stays in place.
- Chrome simulates touch and pen input, rotation by resizing the viewport and keyboard occlusion by changing `visualViewport`. Some drags use a mouse. Check [browser magnification](find.md) separately.
- Repeat on a physical phone for native keyboard focus, safe areas and gesture handling. Record the device, browser and orientation.
