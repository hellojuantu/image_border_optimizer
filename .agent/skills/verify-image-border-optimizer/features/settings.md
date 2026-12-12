# Settings

Choose the editor theme from the main menu. Open Settings for file names, resolution and export options. Cancel to discard edits or save and reopen to verify persistence.

## Sub-features

- `theme` follows system appearance or remembers a manual choice.
- `save` persists export choices across reload.
- `cancel` leaves the previous choices intact.
- `resolution` controls the pixel density of the output.

## How to get to it (user POV)

Open **Main menu → Theme**. **System** follows the OS by default. **Light** and **Dark** take effect immediately. Return to **System** to follow OS changes again.

For export preferences, choose **Main menu → Settings**. Change **Export mode**, **File names**, **Resolution** or **Compression**, then choose **Save** or **Cancel**.

## Driving it with Playwright

Start in a fresh profile. The saved preference test seeds a previous naming choice.

- **Theme.** Run `node --test test/theme.test.cjs` and `.agent/skills/verify-image-border-optimizer/check.cjs proof`. Check the **Theme** radio group in both fresh OS modes. Use the arrow keys to change the selection. Verify manual choices survive reload, **System** follows live changes and blocked storage still allows a session choice. Compare ink, inserted image pixels, minimap, saved board, PNG and undo history.
- **Keyboard.** Run `node --test test/file_menu.test.cjs test/choice.test.cjs`. Open Settings from the menu. Arrow keys preview a choice. Escape closes the list while keeping Settings open. Enter accepts a choice and Tab moves focus without saving.
- **Save and cancel.** Run `node --test --test-name-pattern='export mode changes|English settings' test/editor.test.cjs`. Cancel retains ZIP. Save followed by reload retains separate PNGs. The stored naming choice remains selected.
- **Recover.** Run `node --test --test-name-pattern='settings keep actions|failed settings save' test/editor.test.cjs`. Save remains reachable in a short window. Hiding the API key discards its unsaved draft. A storage failure leaves the dialog open and preserves the previous mode.
- **Check density.** Run `node --test --test-name-pattern='saving resolution|HiDPI exports|high-resolution minimap' test/editor.test.cjs`. Check PNG dimensions at display and image resolution and confirm that the minimap keeps its CSS size.

## Gotchas

Theme affects the editor display. [Background](canvases.md) affects exported paper. Inspect the downloaded pixels separately from the screen. Saving a new resolution must preserve the selection and zoom without navigation. Keep compression off for local image checks. The failure fixture intercepts the compression request and uses a dummy key.
