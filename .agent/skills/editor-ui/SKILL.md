---
name: editor-ui
description: Review the Image Border Optimizer toolbar, panels, dialogs and responsive canvas. Use after changing controls, typography, focus styles, interaction or screenshots.
---

# Review the editor

Start with the [verification skill](../verify-image-border-optimizer/SKILL.md). Compare the blank workspace, a selected annotation and the Settings dialog. Check the live editor at narrow desktop width as well as a wide screen. Use real image content for a replacement demo.

- Keep the image visually dominant. Separate commands from drawing tools and use the same icon geometry for a tool and its layer. Check optical alignment, focus and selection together.
- Inspect the first property with keyboard focus. Its border must survive the scroll container. Check label baselines, color values and long names at the narrowest desktop width.
- Drag across the toolbar and sidebar. Labels should stay unselected. Confirm that inputs, editable canvas text, error details and values intended for copying remain selectable.
- Open Settings, rename a canvas and request deletion near the bottom of the sidebar. Check font inheritance, wrapping, destructive action placement, Escape and focus return. Cancel must preserve the current work.
- Compare single, multiple and grouped selections. Check that the canvas and layer list agree, that the marquee disappears on release and that selected handles stay out of exports.
- Compare a plain import, a framed sidebar drop and a canvas layer. Inspect an exported PNG for accidental editor shadows, handles or focus rings. At phone width check the demo, desktop notice and repository link.

Attach the failing view and the corrected view at the same size. Turn repeatable regressions into tests in `test/editor.test.cjs`.

Open the example with `?demo=release` in a fresh profile. Check that a rectangle is selected and its color controls are visible. Open a color, edit the hex value, click the board and reselect the rectangle. Check that Escape cancels a second edit. Use Tab and the arrow keys in the settings listboxes and scroll a short dialog with a list open.
