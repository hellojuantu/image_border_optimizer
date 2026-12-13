---
name: editor-ui
description: Review InkTack layout, touch targets, keyboard focus and visual changes across themes and screen sizes.
---

# Review the editor

Follow the [InkTack setup and doctor](../verify-inktack/SKILL.md#launch). Run these checks against the same build.

```sh
.agent/skills/verify-inktack/check.cjs proof
node --test test/file_menu.test.cjs test/board.test.cjs test/theme.test.cjs test/focus.test.cjs test/welcome.test.cjs test/welcome_layout.test.cjs test/touch.test.cjs
```

For layout changes alone, run `.agent/skills/editor-ui/layout.test.cjs`.

| Review | Automated check |
| --- | --- |
| Inspector spacing, dividers, heading clicks, color picker scrolling and grouping order | [Layout checks](layout.test.cjs) |
| Menu alignment, grid thumb and scrollbars | [Theme](../../../test/theme.test.cjs), [Menu](../../../test/file_menu.test.cjs), [Grid](../../../test/board.test.cjs) |
| Touch selection, double taps and simulated keyboard overlap | [Mobile properties and resize handles](../../../test/mobile.test.cjs), [Crop controls](../../../test/crop.test.cjs) |
| Offscreen navigation and selection export | [Viewport](../../../test/viewport.test.cjs), [Find](../../../test/find.test.cjs), [PNG](../../../test/export_image.test.cjs), [SVG](../../../test/export_svg.test.cjs) |
| Keyboard focus and panel transitions | [Focus](../../../test/focus.test.cjs), [Welcome](../../../test/welcome.test.cjs) |

Compare the same state at the same size before and after a change. In the proof folders, **override** and **restored-edit** use the opposite theme to the folder name.

- At 1440 × 824 and 701 × 760, look for clipped labels, uneven gutters and controls covering the drawing. Check long canvas names and mixed selections. In the Layers panel, scroll to the last row of `?demo=sprint-retrospective`.
- At 320 × 568 and 390 × 844, open the color picker, rotate to landscape and try to reach the last control. Check the bottom toolbar against the safe area. Try the first tap outside a panel with Pen active.
- Inspect the saved PNG at actual size for selection marks, grid dots and shadows. Keep the source image for comparison. Refresh the README screenshots when the release example or its visible controls change.

Report touch emulation separately from device checks. For individual tools, use the [editor map](../verify-inktack/features/README.md).
