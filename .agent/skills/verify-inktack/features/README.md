# Editor verification map

Run the [doctor](../SKILL.md#doctor) on the current build. Choose a row by the user's action. Combine groups in one command when a report crosses features. Use Cmd for Ctrl on macOS.

```sh
.agent/skills/verify-inktack/check.cjs run import history layers
```

| User action | Groups for check.cjs run |
| --- | --- |
| [Start, clear a demo, restore a draft or manage canvases](canvases.md) | `welcome canvases history` |
| [Find a label, zoom, pan or return to content](navigation.md) | `navigation` |
| [Draw, snap, resize, group, rotate or unlock](layers.md) | `drawing guides layers rotation` |
| [Edit text, change color, width or opacity](properties.md) | `text properties history` |
| [Import, paste, crop, mirror or reorder images](import.md) | `import images` |
| [Choose a theme, toggle the grid or change export settings](settings.md) | `settings` |
| [Save, copy, compare previews or recover a failed export](export.md) | `export svg` |
| [Use touch, rotate a phone or work above the keyboard](mobile.md) | `mobile` |
| [Check menu spacing, row hover, dividers and control sizes](../../editor-ui/SKILL.md) | `layout` |

For rendering, Hooks, JSX and component lifetimes, use the [GenOptimizer map](../../verify-gen-optimizer/features/README.md).
