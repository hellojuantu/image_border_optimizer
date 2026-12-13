# Return to content

## Sub-features

- Detect when artwork leaves the screen or sits entirely behind controls
- Recover visible strokes and labels inside large outlines
- Fit distant artwork while ignoring fully transparent layers

## How to get to it

On an empty board **Return to content** stays hidden. Draw an unfilled rectangle at 100%, deselect it and use Hand to pan until its last stroke just leaves the screen. Click **Return to content** once. The rectangle comes back into view and the button disappears.

## Driving it

```sh
node --test test/viewport.test.cjs
```

1. On a fresh board at 1280 × 720 draw a single 600 × 395 outline. Center it with Shift+1 and zoom into the empty middle at 400%. Expect **Return to content**. Click it, label the rectangle `ABC` and zoom to 800% over the label. The button stays hidden while letters are visible. Pan 900 screen pixels sideways into blank space inside the outline. One click restores visible ink.
2. On a fresh board place only the text `Hi`. Pan it fully behind **Drawing tools**, then repeat behind **Zoom**. Each time the button appears and one click reveals the text. Hide it behind **Canvases and layers** and collapse the panel. The button disappears as soon as the text is exposed.
3. At 390 × 844 insert `test/fixtures/tile.png` on a blank canvas. Choose **Properties → Crop image**. Scroll until the crop toolbar covers the entire tile. Click **Return to content**. The tile becomes visible and **Cancel crop** still works.
4. At 100% draw two rectangles 5,000 pixels apart on a fresh canvas. Select both with Ctrl+A and group with Ctrl+G. Pan halfway back. Zoom stays at 100% until you click **Return to content**. Both members now fit below 100%. One Undo ungroups them.

## Gotchas

- On a new board draw a small rectangle at 100%. Zoom out to 1%, pan 2,000 screen pixels horizontally and return to 100% to draw a second rectangle. Zoom out to 1%, pan 1,000 screen pixels back and return to 100%. The gap is wider than the screen even at minimum zoom. One click must reveal at least one rectangle. A single 200,000 × 200,000 outline imported from a board must open on a stroke and recover to a stroke after panning away.
- With the two distant rectangles, center the second at 100%, set its opacity to 0%, deselect and reload. Click **Return to content**. Only the visible rectangle should be framed at 100%. Pan away and press Shift+1 for the same result. At 1280 × 720 the [minimap](minimap.md) viewport remains over 100 pixels wide. Set both rectangles to 0% opacity and pan away. The button stays hidden.
