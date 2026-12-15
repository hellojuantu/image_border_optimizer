# Keyboard shortcuts and help

## Sub-features

- Toolbar keys, platform labels and alternate gestures
- Keyboard commands while menus, search or text editors have focus

## How to get to it

Press `?` with the canvas focused or choose **Main menu → Keyboard shortcuts**. Use Ctrl for the Windows checks below and ⌘ on Mac.

Select a middle layer. Ctrl+[ moves it back one step and Ctrl+] brings it forward. Add Shift for the back or front of the stack. On Mac use ⌘ with the brackets and add ⌥ to move to either end.

## Driving it

```sh
node --test test/keyed_layers.test.cjs test/file_menu.test.cjs test/zoom_menu.test.cjs
node --test test/context_menu.test.cjs test/find.test.cjs test/board_file.test.cjs
node --test .agent/skills/verify-inktack/shortcut-focus.test.cjs
```

1. Compare **Tools** with the toolbar. **Select** lists V and 1, **Pen** lists P, X and 7, and **Insert image** lists I and 9. At 100% zoom press Ctrl+= while help is open. Zoom must stay at 100%. Press Escape and try X, then 1. Expect **Pen**, then **Select**.
2. Compare **Duplicate** on Windows and Mac. Expect Ctrl+D or Alt+Drag on Windows and ⌘+D or ⌥+Drag on Mac. **Copy style** shows Ctrl+Alt+C or ⌥+⌘+C. **Export image** shows Ctrl+Shift+E or ⇧+⌘+E. Check **Pin arrow endpoint** for Alt+Drag or ⌥+Drag and **Skip arrow binding** for Ctrl+Drag or ⌘+Drag. Check **View** against the zoom menu. Shift+1 fits the drawing, Shift+2 fits the selection and Shift+0 restores 100%.
3. Press T, click the canvas and type `Why?`. Press Enter, type `Now` and finish with Ctrl+Enter. Expect one two-line text layer. Press Enter on a selected rectangle and type `Ready?` into its label. Both question marks should appear literally. Escape finishes editing.
4. Type `Alpha` into new text and open **Main menu** before finishing. Press Ctrl+F on a command. Repeat on a fresh canvas with a [theme radio](theme.md) focused. The menu closes and the search field receives focus. Searching for `Alpha` should show **1 of 1**. Repeat from the zoom and [context menus](context-menu.md).
5. With the query still visible, Ctrl+S saves a `.board` and preserves the query. Tab to **Previous match** and press Ctrl+Shift+E. Search closes and the export dialog targets **Selection**. Escape returns focus to the canvas.

## Gotchas

- At 320 × 480 open help through **Main menu**, scroll to **Paste style** and check that all key combinations fit without horizontal scrolling. **Close** returns focus to the menu trigger.
- Press `?` during a pen drag and during Space+Drag. Help should stay closed. Test the key again after release to distinguish an active gesture from a lost shortcut.
