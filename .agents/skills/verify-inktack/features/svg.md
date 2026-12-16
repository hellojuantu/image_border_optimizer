# SVG export

## Sub-features

- Standalone vector shapes, selectable text and embedded image pixels
- Preview fidelity, code copying and recovery from a failed export

## How to get to it

Open **Examples → Release flow**, pan away and find `Publish`. Press Escape, then Ctrl/Cmd+Shift+E. Choose **SVG → Selection → Transparent** in the [export preview](export.md). The scale controls disappear.

## Driving it

```sh
node --test test/layer_output.test.cjs
node --test test/export_svg.test.cjs test/export_svg_paths.test.cjs test/export_svg_image.test.cjs test/svg_text_fidelity.test.cjs test/visible_ink.test.cjs test/export_image.test.cjs .agents/skills/verify-inktack/workflows.test.cjs
```

1. Open `Release flow.svg` independently. Expect one rectangle, selectable **Publish** text and no image in a 230 × 124 viewBox. Compare the [proof](../SKILL.md#proof) capture `svg-preview.png` with `selection.svg`. The file must match the preview source exactly and have identical bytes in both themes.
2. Set the paper to `#abcdee` and save **Canvas → Paper**. Check all six labels, connectors and pen strokes against the 1× [PNG](png.md). The dimensions match and the corner reads `[171,205,238,255]`. For a transparent dashed arrow labeled with two widely spaced I characters, check solid arrow wings and a crossing line visible between the letters.
3. Draw a rectangle and a 200 × 80 ellipse. Rotate the ellipse 90°, label it `<A> & "B"` and save only that selection as transparent `Whiteboard.svg`. Expect a 120 × 240 viewBox with the ellipse and the original label. Check the left edge of a 320 px Georgia `j` for clipping.
4. Right-align two lines containing `说明  <A> & 📌` and `第\u000b行\u0001` using the control characters in the SVG suite. Expect the double space, separate baselines and second line `第 行�`. Compare mixed Hebrew, Arabic, tabs and digits with PNG for glyph order and spacing. The trailing I in `A\tI` should move less than one pixel between formats.
5. Open the pen fixture with vertices `[[50,0],[51,1]]` in a 100 × 100 box. Expect the whole stroke in `Stroke.svg` with `viewBox="4975 -25 150 150"`. A single point paints a dot. Repeating the same point twice paints nothing.
6. In the image suite crop away the yellow border, flip both axes and use rounded corners, a 6 px black border and 50% opacity. Choose **Transparent** before saving the SVG. Decode the embedded PNG itself. It must be 120 × 80 with no discarded yellow area. In the rendered SVG sample (40, 40), (120, 40), (40, 80) and (120, 80) for white, blue, green and red at alpha 128. Move the image far from a visible rectangle and set its opacity to 0%. The canvas should fit the rectangle and contain no image element or embedded data.
7. Deny **Copy SVG code** once, then retry. Both attempts must use the exact preview source. Separately delay the clipboard write, close the dialog and reject it with **Permission denied**. Expect that alert in the editor.
8. Draw a 120 × 80 rectangle, choose **Round** and draw a 140 × 80 diamond. Select both and export transparent SVG. At the default 2 px stroke width, the rectangle path has four quadratic curves (`Q`) with a 19.5 px corner radius and the diamond path has four cubic curves (`C`).

## Gotchas

- Give a photo a 4 px border and set the stroke to **Clear**. Export transparent PNG and SVG at 1×. Check that both leave the same transparent margin on all four sides. Repeat after cropping and mirroring the photo.
- Check the [thin shapes](shapes.md) with a transparent stroke in the SVG preview source. Each should retain `fill="#a5d8ff"`.
- A clip path can hide retained pixels. For the half-pixel crop of alternating stripes, check that (40, 120) stays black and (60, 120) white. Switching **Transparent → Paper** should reuse the encoded image.
- Enlarge a 16 × 16 vector to 320 × 320 and check its fine black line. At 8001 × 8000 expect **Image too large to embed in SVG**. Switch from a valid rectangle selection to the oversized canvas. The old preview should disappear and saving should stop until **Selection** is restored.
