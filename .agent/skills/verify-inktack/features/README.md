# InkTack verification map

Run the [doctor](../SKILL.md#doctor) on the current build. Start each independent check on a fresh board at 100% zoom. Keep the profile when testing reload or history. For manual shortcuts on macOS use Cmd for Ctrl unless the guide specifies a pointer modifier.

Use `.agent/skills/verify-inktack/check.cjs map` for a searchable JSON list of pages and commands. Pick a page for focused commands and observable results. For a broader change combine the groups in the left column. Shared suites run once.

```sh
.agent/skills/verify-inktack/check.cjs run import history layers
```

| Groups | Follow the user action |
| --- | --- |
| `welcome gallery` | [First mark and clearing](welcome.md) · [Examples and demo drafts](examples.md) |
| `canvases history` | [Canvas list](canvases.md) · [Save and open a board](board-files.md) · [Autosave and competing tabs](drafts.md) · [Undo and redo](history.md) |
| `drawing guides` | [Shapes and lines](shapes.md) · [Pen](pen.md) · [Eraser](eraser.md) · [Arrows and bindings](connectors.md) · [Snapping](snapping.md) |
| `layers rotation drawing workflows` | [Selection and alignment](selection.md) · [Layer rows](layers.md) · [Nested groups](groups.md) · [Locks](locking.md) · [Move, resize and rotate](transforms.md) |
| `properties text` | [Colors](colors.md) · [Strokes, edges and opacity](properties.md) · [Copy a style](style-clipboard.md) · [Text and labels](text.md) · [Fonts and alignment](typography.md) |
| `import images` | [Import and drop](import.md) · [Clipboard and delayed paste](clipboard.md) · [Crop and mirror](crop.md) |
| `navigation` | [Find](find.md) · [Zoom and pan](navigation.md) · [Minimap](minimap.md) · [Return to content](return-to-content.md) |
| `export svg` | [Preview and area](export.md) · [PNG pixels](png.md) · [Standalone SVG](svg.md) · [ZIP and folders](batch-export.md) |
| `settings layout layers` | [Main menu and paper](main-menu.md) · [Context menus](context-menu.md) · [Shortcuts and help](shortcuts.md) · [Theme](theme.md) · [Export preferences](settings.md) · [Panel layout](../../editor-ui/SKILL.md) |
| `mobile` | [Touch, rotation and on-screen keyboard](mobile.md) |
| `workflows` | [Cross-feature checks](workflows.md) · [Failures, retry and recovery](recovery.md) |

## Evidence

For a full sweep run [proof](../SKILL.md#proof). For a targeted change, try the affected entries and the relevant empty, cancel, error and reload paths. Use the page's commands for automated coverage and its steps to explore the changed behavior. Record the action, final state and evidence path. A preview alone cannot establish what was downloaded. Inspect the saved file or reopen it in a fresh profile.

State which clipboard, picker, input or storage conditions were simulated. Record any blocked native step and what you could check instead. For component changes follow the [GenOptimizer map](../../verify-gen-optimizer/features/README.md).
