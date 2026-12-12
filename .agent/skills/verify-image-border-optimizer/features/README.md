# Editor verification map

Start from a fresh desktop profile with a successful [doctor check](../SKILL.md#doctor). Run every command from the repository root against the same build. The suite supplies a small PNG in `test/fixtures/tile.png` and generates colored tiles for overlap checks.

- [Import and framing](import.md) covers the picker, clipboard and both drop targets.
- [Canvases](canvases.md) covers dimensions, switching, renaming, deleting, fitting and draft recovery.
- [Layers and drawing](layers.md) covers selection, grouping, stacking, geometry and text.
- [Settings](settings.md) covers cancellation, saving, reload and saved preferences.
- [Export](export.md) covers PNG, ZIP, folder and clipboard paths.

Check that each named test actually ran. Record missing fixtures, skipped paths and failures separately. A simulated picker does not exercise an operating system dialog. Keep evidence from different runs in separate directories. Update this map when a user entry point changes.

For board changes run `node --test test/board.test.cjs test/edges.test.cjs test/viewport.test.cjs`. Draw past the right inspector, check a pixel across its edge and select the shape there. Compare the exported PNG before and after pan, zoom and reload. Verify that the example and the main board save independently.

For tool changes run `node --test test/tool_lifecycle.test.cjs test/context_menu.test.cjs test/history.test.cjs test/choice.test.cjs`. Check one-shot drawing, Q lock, cancellation, menus, undo and keyboard focus.
