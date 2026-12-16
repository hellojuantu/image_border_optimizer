# PNG export

## Sub-features

- Display resolution, manual scale, paper, transparency and crop boundaries
- Clipboard errors, delayed encoding and download names

## How to get to it

Open **Examples → Release flow**. Pan until **Publish** is offscreen, find `Publish` and press Escape. Open [Export](export.md) with Ctrl/Cmd+Shift+E. Choose **PNG → Selection → Transparent → 2×**.

## Driving it

```sh
node --test test/layer_output.test.cjs
node --test test/export_image.test.cjs test/export_svg_image.test.cjs test/export_svg.test.cjs test/editor.test.cjs .agents/skills/verify-inktack/crop.test.cjs .agents/skills/verify-inktack/workflows.test.cjs
```

1. Save `Release flow.png`. In each theme compare the [editor proof](../SKILL.md#proof) screenshot `selection-preview.png` with the saved artwork in `selection.png`. The two downloads must match byte for byte. Decode the 460 × 248 PNG and sample row 80. At x values 0, 42 and 60 expect transparent `[0,0,0,0]`, green stroke `[22,131,91,255]` and pale fill `[214,244,228,255]` in RGBA order.
2. On a fresh board draw a 160 × 130 rectangle. At 1.5× display resolution expect 300 × 255 px. Switch to SVG and back. The 1.5× choice returns. Try 1× and 2× for 200 × 170 and 400 × 340. In a new browser context with display scale 2.001×, repeat the 160 × 130 check and expect 401 × 341. In another context at 1.1×, a 60 × 60 rectangle gives exactly 110 × 110. With **Paper** selected, toggling the editor grid must leave the PNG bytes unchanged.
3. Draw a 120 × 100 rectangle. Pan far away, draw a second rectangle and set its opacity to 0%. **Canvas** at 1× stays 160 × 140 px and saving remains enabled. For the imported pen in the SVG suite, check the blue stroke at (75, 75) in the transparent PNG preview even though its vertices lie outside the saved box.
4. Crop a red 120 × 120 tile to its centered 60 × 60 blue square. Save at 3×. Sample (60, 150), (239, 150), (150, 60) and (150, 239). All four edges must be opaque blue. In the [mirrored group check](workflows.md), the paper PNG stays red at (140, 60) and white at (80, 60) after reopening the board.
5. Select a 120 × 80 rectangle and choose **Transparent → 3×**. Delay **Copy PNG**, press Delete, deny the write and press Delete again. Focus stays inside the dialog and the layer survives. Retry with permission or save `Whiteboard.png` at 480 × 360 px. Its bytes must match the attempted copy. A null encoder result should show **Could not create a PNG.** and allow another save.
6. Draw a 120 × 80 rectangle. Save the canvas at 1× and check that `Whiteboard.png` measures 160 × 120 px.

## Gotchas

- The preview can shrink to fit. Compare the size readout with the downloaded PNG header. Above 64 million pixels or 32767 px on either axis, Save and Copy should be disabled. Check the entire warning at 750 × 375 and 320 × 568.
- The suites simulate clipboard access. For a native copy, paste into an image editor and check the transparent margin.
