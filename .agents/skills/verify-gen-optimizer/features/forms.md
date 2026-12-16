# Form values and reset

## Sub-features

- Controlled text, checkbox and radio inputs
- Initial defaults, native reset and keyed replacement
- Multiple selections across option changes

## How to get to it

Run from the repository root. The standalone fixtures use `createRoot` and `h` from the local package. For a controlled radio group in the built editor, open **Main menu** and find **Theme**. The `ThemePicker` component in `src/components/theme_picker.jsx` derives each radio's checked state from the saved choice.

## Driving it

```sh
node --test test/gen_forms.test.cjs test/gen_dom.test.cjs test/gen_commit.test.cjs
node --test test/theme.test.cjs
```

1. Change a controlled input from `42` to `100` and uncheck its box. Render the original props and expect `42` and a checked box. Repeat with the same function view after changing `abc` to `edit`. Expect `abc` and a checked box.
2. Mount form `a` with text and textarea defaults of `Draft`, a checked box and option `2`. Enter `Edited` and `Typing`, uncheck the box and choose `1`. Render new defaults under the same key. All four edits should survive. Call `form.reset()` to restore the original defaults. Switch to key `b` and expect both fields to read `New`, the box unchecked and option `1` selected.
3. Start two multiple selects with options `1, 2, 3`. Give the first a value of `[1, '3']` and the second a default of `[1, 3]`. Choose only `2` in both and reuse the view. The first restores `1, 3` and the second keeps `2` until reset. Remove the uncontrolled select after reset. In the controlled select replace the options with `2, 3, 4` and set the value to `[4, 2]`. Expect `2, 4` in document order. An empty array clears both selected options in that control.
4. In a fresh editor with a dark OS theme, focus **System** and press ArrowRight twice. Expect **Light** then **Dark**. Press Escape and check focus returns to **Main menu**. Switch the OS to light and reload. **Dark** stays checked. Choose **System** and verify the page follows the OS again.

## Gotchas

The theme test needs a matching editor build. The first command reads package sources directly. Inspect live properties and `selectedOptions`. On first mount, null `value` or `checked` leaves defaults intact. The text input and textarea should both read `A` and the checkbox and radio should stay checked through reset.
