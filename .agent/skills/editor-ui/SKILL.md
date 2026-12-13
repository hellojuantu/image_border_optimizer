---
name: editor-ui
description: Review InkTack layout, touch targets, keyboard focus and visual changes across themes and screen sizes.
---

# Review the editor

Follow the [InkTack setup and doctor](../verify-inktack/SKILL.md#launch). Run these checks against the same build.

```sh
.agent/skills/verify-inktack/check.cjs proof
```

For layout changes alone, run `.agent/skills/verify-inktack/check.cjs run layout`.

| Review | Automated check |
| --- | --- |
| Inspector spacing, dividers, heading clicks, color picker scrolling and grouped rows | [Layout checks](layout.test.cjs) |
| Menu alignment, grid thumb and scrollbars | [Theme](../../../test/theme.test.cjs), [Menu](../../../test/file_menu.test.cjs), [Grid](../../../test/board.test.cjs) |
| Touch selection, double taps and simulated keyboard overlap | [Mobile properties and resize handles](../../../test/mobile.test.cjs), [Crop controls](../../../test/crop.test.cjs) |
| Offscreen navigation and selection export | [Viewport](../../../test/viewport.test.cjs), [Find](../../../test/find.test.cjs), [PNG](../../../test/export_image.test.cjs), [SVG](../../../test/export_svg.test.cjs) |
| Keyboard focus and panel transitions | [Focus](../../../test/focus.test.cjs), [Welcome](../../../test/welcome.test.cjs) |

## Check the sidebar and controls

1. Draw one rectangle on a fresh board. Its grip lines up with the canvas grip. Lock the layer. Only its grip disappears and the name stays put. Unlock it and check the grip returns in the same column.
2. Add an ellipse and a diamond. Shift-click Rectangle and choose **Group**. In both themes, Diamond and Rectangle sit above Ellipse with matching corners, grips and label positions. Neither grouped row has a colored stripe. Undo restores Diamond, Ellipse, Rectangle.
3. Choose **Dashed** and **4 px** on a rectangle. Click each style heading. Both choices stay pressed, the color picker stays closed and no input takes focus.
4. Draw an arrow and set **Route** to **Elbow**. Clicking the heading leaves the list closed and the route unchanged. Open the route list, the layer context menu and the zoom menu in turn. The first two rows of each are 32 px tall with a 2 px gap.

## Compare screenshots

Compare the same state at the same size before and after a change. In the proof folders, **override** and **restored-edit** use the opposite theme to the folder name.

- At 1440 × 824 and 701 × 760, look for clipped labels, uneven gutters and controls covering the drawing. Check long canvas names and mixed selections. In the Layers panel, scroll to the last row of `?demo=sprint-retrospective`.
- At 320 × 568 and 390 × 844, open the color picker, rotate to landscape and try to reach the last control. Check the bottom toolbar against the safe area. Try the first tap outside a panel with Pen active.
- Inspect the saved PNG at actual size for selection marks, grid dots and shadows. Keep the source image for comparison. Refresh the README screenshots when the release example or its visible controls change.

Report touch emulation separately from device checks. For individual tools, use the [editor map](../verify-inktack/features/README.md).
