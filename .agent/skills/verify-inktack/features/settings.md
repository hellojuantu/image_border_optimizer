# Theme, paper and export preferences

```sh
.agent/skills/verify-inktack/check.cjs run settings layout
```

## Main menu

- Start in **System**. Change the OS appearance while the editor is open. Pick **Dark**, reload, then return to **System**. Only System should follow the OS. The display theme must leave saved paper, embedded image pixels and undo history intact.
- Focus a theme radio. Arrow keys move within the group. Try Ctrl+F, Ctrl+Shift+E and Ctrl+Z on separate visits. Each should close the menu and reach the corresponding canvas command. Esc alone returns focus to the menu trigger.
- Set **Background** and **Grid** on one of two canvases. Switch and return, then undo. Both thumb positions must be visible. Grid dots must stay out of downloaded files.
- Open **Keyboard shortcuts** from the menu. Check labels on both platforms and at phone width. While entering a label, type a question mark and check that it reaches the text.

## Settings

Open **Main menu → Settings** in a fresh profile. Use Space to open a list, arrows to preview an option, Enter to choose and Esc to dismiss. **Cancel** must leave the saved values unchanged.

| Setting | Default | Check after Save |
| --- | --- | --- |
| Export mode | ZIP archive | Separate files uses a folder picker when available and falls back to ZIP otherwise. Cancel the picker and check for stray downloads. |
| File names | Canvas names | Switch to numbered names, reload and export two canvases. Check the order in the archive. |
| Resolution | Display resolution | On a 2× display switch to 1×. The default PNG dimensions should halve with no change to board zoom. |

If storage rejects a write, the dialog should stay open and show the error. Use [export](export.md) to check delayed writes and fractional scales.
