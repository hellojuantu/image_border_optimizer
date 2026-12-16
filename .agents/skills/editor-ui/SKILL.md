---
name: editor-ui
description: Review InkTack layout, touch targets, keyboard focus and visual changes across themes and screen sizes.
---

# Review the editor

Follow the [InkTack setup and doctor](../verify-inktack/SKILL.md#launch). Run these checks against the same build.

```sh
.agents/skills/verify-inktack/check.cjs proof
```

For layout changes alone, run `.agents/skills/verify-inktack/check.cjs run layout`.

| Review | Automated check |
| --- | --- |
| Inspector spacing, dividers, heading clicks, color picker scrolling and grouped rows | [Layout checks](layout.test.cjs) |
| Menu alignment, grid thumb and scrollbars | [Theme](../../../test/theme.test.cjs), [Menu](../../../test/file_menu.test.cjs), [Grid](../../../test/board.test.cjs) |
| Touch selection, double taps and simulated keyboard overlap | [Mobile properties and resize handles](../../../test/mobile.test.cjs), [Crop controls](../../../test/crop.test.cjs) |
| Offscreen navigation and selection export | [Viewport](../../../test/viewport.test.cjs), [Find](../../../test/find.test.cjs), [PNG](../../../test/export_image.test.cjs), [SVG](../../../test/export_svg.test.cjs) |
| Keyboard focus and panel transitions | [Focus](../../../test/focus.test.cjs), [Welcome](../../../test/welcome.test.cjs) |

## Check the right inspector and controls

1. Draw a rectangle. The inspector should open on the right. Lock the selection and try the floating unlock button. Press Escape and check that the paper is clear.
2. Draw an ellipse and diamond. Shift-click the rectangle outline and choose **Group**. Check that Rectangle and Diamond move together above Ellipse. Undo restores the original order.
3. Choose **Dashed** and **4 px** on a rectangle. Click each style heading. Both choices stay pressed, the color picker stays closed and no input takes focus.
4. Draw an arrow and set **Route** to **Elbow**. Clicking the heading leaves the list closed and the route unchanged. Open the route list, the layer context menu and the zoom menu in turn. The first two rows of each are 32 px tall with a 2 px gap.

## Compare screenshots

Compare the same state at the same size before and after a change. In the proof folders, **override** and **restored-edit** use the opposite theme to the folder name.

- At 1440 × 824 and 701 × 760, check the inspector gutters, mixed selections, menu overlap and the space above zoom and history. Check the picker opens beside the selected color.
- At 320 × 568 and 390 × 844, open the color picker, rotate to landscape and try to reach the last control. Check the bottom toolbar against the safe area. Try the first tap outside a panel with Pen active.
- Inspect the saved PNG at actual size for selection marks, grid dots and shadows. Keep the source image for comparison.

## README screenshots

Run `npm run check:screenshots` to rebuild and compare both [README](../../../README.md) images with the direct release link and the gallery. Chrome selects the image from the README picture element. The check allows small font rendering differences and fails when at least 1% of 8 × 8 tiles differ by more than 32 in a color channel.

If the change is intentional, run `npm run screenshots:update`. Inspect [light](../../../doc/images/release-light.png) and [dark](../../../doc/images/release-dark.png) at full size. Check the selection, arrow labels and the complete right inspector. Rerun the check and commit both images with the UI change.

Report touch emulation separately from device checks. For individual tools, use the [editor map](../verify-inktack/features/README.md).
