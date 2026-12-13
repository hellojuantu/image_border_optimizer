# Touch and phone layouts

Start each journey on a blank board at 100% zoom. Run the mobile group from the repository root against a finished build.

```sh
.agent/skills/verify-inktack/check.cjs run mobile
```

## Draw and dismiss panels

- At 390 × 780, choose **Pen → Properties → Red**. Leave Properties open and rotate to 780 × 390. The panel closes. Tap once near the right edge at (680, 160). Expect one red dot under your finger. One **Undo** clears it.
- Stay in portrait with Pen active and Properties open. Tap the exposed canvas. This tap closes the panel without drawing. The next tap draws a dot. Repeat with Text and check that only the second tap opens an editor.
- At 320 × 568, choose **More tools → Ellipse**. Ellipse takes the Rectangle slot. Draw just above the footer. Open **Canvases and layers → Layer actions** on the only row. Duplicate it, lock the copy and reopen its menu. Only **Unlock** appears. Unlock and delete the copy. The original remains.

## Edit above the keyboard

1. Choose **Text**, tap the canvas, type `Demo` and place the caret before the last letter. Choose **Properties → Blue**, close Properties with its button and type `!`. Expect blue `Dem!o` in the same editor.
2. In landscape, open **Properties → Text color** and focus **Hex color**. The field stays visible as the keyboard opens and the page scrolls. Enter `#2468AC` and confirm. The text color reads `#2468ac`.
3. Commit the text. Choose **Main menu → Find on canvas** and search for `Dem!o`. Rotate with the keyboard visible. The entire word stays between the search bar and the keyboard. Check [magnified search](navigation.md#browser-magnification) separately.

## Change the view

- Begin a Pen stroke, then add a second finger and pinch. The provisional stroke disappears and Undo stays disabled.
- Draw a centered rectangle, pinch to 200% and rotate. The same point stays centered at 200%. Open **Browse examples → Release flow** from a fresh board in landscape. Rotate to portrait and check that the full example still fits.
- Select an [image](import.md) with a red left half and blue right half. Choose **Properties → Crop image**. Drag the left edge to the center, lift your finger, pan the image offscreen with two fingers and tap **Return to content**. **Cancel crop** restores the full image. Repeat with **Apply crop** and check the exported PNG shows blue. Run `mobile workflows` for both mouse and touch paths.

Chrome simulates touch and pen input, rotation by resizing the viewport, and keyboard occlusion by changing `visualViewport`. Some drags use a mouse. Repeat on a physical phone to verify native keyboard focus, safe areas and gesture handling. Record the device, browser and orientation.
