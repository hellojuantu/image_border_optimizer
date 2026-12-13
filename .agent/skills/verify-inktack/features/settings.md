# Settings

Use **Main menu → Theme** for display changes and **Settings** for export preferences. Change the OS appearance while the editor stays open. Compare a downloaded image with the drawing on screen to distinguish display colors from saved paper.

## Theme, keyboard navigation and dialogs

```sh
node --test test/theme.test.cjs test/file_menu.test.cjs test/choice.test.cjs
```

## Saving, cancellation, failed writes and pixel density

```sh
node --test test/editor.test.cjs
```

Use a fresh profile for defaults. For display resolution, choose a device scale above 1 so the output differs from 1×. Run [desktop checks](../../editor-ui/layout.test.cjs) for the on-screen minimap size.
