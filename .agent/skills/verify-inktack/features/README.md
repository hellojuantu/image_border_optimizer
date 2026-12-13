# Editor verification map

Run the [doctor](../SKILL.md#doctor) on the current build. Choose a row by the user's action. Combine groups in one command when a report crosses features. Use Cmd for Ctrl on macOS.

```sh
.agent/skills/verify-inktack/check.cjs run import history layers
```

| User action | Groups for check.cjs run |
| --- | --- |
| [Start, clear a demo, restore a draft or manage canvases](canvases.md) | `welcome canvases history` |
| [Save every gallery example and reopen it in a fresh profile](canvases.md#separate-drafts) | `gallery` |
| [Check actions across features](#across-features) | `workflows` |
| [Find a label, zoom, pan or return to content](navigation.md) | `navigation` |
| [Draw, snap, resize, group, rotate or unlock](layers.md) | `drawing guides layers rotation` |
| [Edit text, change color, width or opacity](properties.md) | `text properties history` |
| [Import, paste, crop, mirror or reorder images](import.md) | `import images` |
| [Choose a theme, toggle the grid or change export settings](settings.md) | `settings` |
| [Save, copy, compare previews or recover a failed export](export.md) | `export svg` |
| [Use touch, rotate a phone or work above the keyboard](mobile.md) | `mobile` |
| [Check menu spacing, row hover, dividers and control sizes](../../editor-ui/SKILL.md) | `layout` |

For rendering, Hooks, JSX and component lifetimes, use the [GenOptimizer map](../../verify-gen-optimizer/features/README.md).

## Across features

Add `workflows` to a focused run when the next action could lose an edit or act on a different object.

- [Canvas and layer actions](../workflows.test.cjs) cover deleting the active canvas, dragging a member across a group boundary, delayed paste after release and per-canvas grid history.
- [Find and export](export.md#all-canvases-and-delayed-failures) check the downloaded selection, numbered SVGs, ZIP contents and folder retry after cancellation.
- [Image transfers](../crop.test.cjs) check pixels after mirroring and reopening, plus touch cropping across a two-finger pan.
