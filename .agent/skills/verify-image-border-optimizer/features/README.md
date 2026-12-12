# Editor verification map

Run the [doctor check](../SKILL.md#doctor) first. Run the selected tests from the repository root against that build. The tests supply a small PNG in `test/fixtures/tile.png` and generate colored tiles for overlap checks. Use Cmd on macOS for the Ctrl shortcuts below.

- [Canvases](canvases.md) covers the welcome guide, board background, grid, compact list, minimap, navigation, resizing, touch, draft recovery and editable `.board` files.
- [Import and framing](import.md) covers opening backgrounds, inserting layers, clipboard handling and both drop targets.
- [Layers and drawing](layers.md) covers tools, rotation, labels, connectors, grouping, locking, stacking and undo.
- [Settings](settings.md) covers System, Light and Dark themes, keyboard controls, cancellation, saving, resolution and preference recovery.
- [Export](export.md) covers rotated PNGs in both themes, ZIP, folder and clipboard output.

Confirm the named tests ran. Record missing fixtures, skipped paths and failures separately. Keep evidence from different runs in separate directories. Report native device and permission checks separately from emulation.
