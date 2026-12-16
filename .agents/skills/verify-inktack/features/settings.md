# Resolution

## Sub-features

Choose display resolution or 1×. The choice affects the editor and the initial PNG export scale.

## How to get to it

Open **Main menu → Settings** on a display with device scale factor 2.

## Driving it

```sh
node --test test/dialog_lifecycle.test.cjs
node --test test/choice.test.cjs test/editor.test.cjs test/file_menu.test.cjs test/mobile.test.cjs
```

1. Open **Resolution** with Space. Press End then Escape. Display resolution stays selected.
2. Reopen, choose **1× resolution** and save. A 120 × 80 rectangle exports as 160 × 120 pixels with padding. Reload and verify the choice persists.
3. Restore **Display resolution**. At 2× the same selection exports as 320 × 240 pixels. No page reload is needed.
4. At 320 × 568 check that Save and Cancel remain reachable.
5. With Settings open, simulate a cached page exit (`pagehide` with `persisted: true`). The dialog stays open. A final page exit removes it. Repeat with **Keyboard shortcuts** and **Add link**.

## Gotchas

Make the storage write fail. Save must show an error and keep Settings open. Closing and reopening it should show the previous value.
