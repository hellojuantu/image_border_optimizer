# Find on canvas

## Sub-features

- Search text, shape labels and arrow labels on the active canvas
- Cycle through matching layers, reveal locked groups and export a match
- Match multilingual text and keep the result visible during composition, magnification and rotation

## How to get to it

Save a blank board with Ctrl+S. Add text `Review one`, then draw a rectangle and press Enter to label it `Review two`. Choose **Main menu → Find on canvas** or press Ctrl+F. On macOS use Cmd for Ctrl.

## Driving it

```sh
node --test test/find.test.cjs test/file_menu.test.cjs test/pending_paste.test.cjs test/mobile.test.cjs
node --test .agents/skills/verify-inktack/find-visibility.test.cjs
.agents/skills/verify-inktack/check.cjs drive double 450 300 type Review press Escape context 450 300 activate menuitem Duplicate press Control+f type Review see '1 of 2'
```

The drive command creates and duplicates a text layer. Check the final accessibility snapshot for **1 of 2**. Use the two different labels above for the numbered checks.

1. Search for `review`. Expect **1 of 2** with **Review two** selected. Press Enter for **Review one**. Start composing `ni` with a Chinese input method and cancel composition. The count stays at **2 of 2** throughout. The query returns to `review` and **Review one** stays selected.
2. Press Ctrl+S. The board downloads and the query stays. Tab to **Previous match**. Copy, cut and paste must leave both layers intact. Press Ctrl+Shift+E. Find closes and the **Selection** preview shows only **Review one**. Escape returns focus to the canvas.
3. Reopen Find, search for `review` and drop the saved empty `.board` on the drawing. The new blank canvas becomes active and Find closes. Search for `review` again. Expect **No results** and disabled Previous and Next buttons.
4. Close Find and undo opening the blank board to recover both labels. Add an arrow labeled `Review review`. Search for `review`. Expect **1 of 3** on the arrow. Shift+Enter wraps to **Review one** at **3 of 3**. Enter wraps back to the arrow. Up and Down should repeat that round trip. Next selects **Review two**. Check the visible label against the selected object each time.
5. Close Find, select the text and rectangle, group them with Ctrl+G and lock them with Ctrl+Shift+L. Press Escape to clear the selection. Pan away and search for `Review one`. Both members become selected and the label comes into view. Escape followed by Delete leaves both members intact.
6. On a fresh canvas add text `Straße ΚΟΣΜΟΣ oﬃce 5µm ΐ café` and a rectangle labeled `STRASSE κοσμος OFFICE 5ΜM Ϊ́ CAFÉ`. Try `STRASSE`, `STRAẞE`, `ΚΟΣ`, `κος`, `OFFICE`, `5ΜM`, `ΐ` and `café` with a combining accent. Each query finds both layers. Searching for `Rectangle` finds neither.

## Gotchas

- Press Ctrl+F from the main menu, zoom menu and canvas context menu. Each closes and puts focus in Find. Type `Alpha` in a new canvas text layer, open the main menu and focus the **Dark** radio. Press Ctrl+F and search for `Alpha`. Expect **1 of 1**. With the caret still editing canvas text the shortcut leaves the edit alone. In Find itself, Ctrl+F then Delete clears only the query.
- Start a delayed paste of `Late paste` from the context menu, search for `Late` and let the paste finish. The outdated search closes and the new text appears. At phone width open **Properties** before invoking Find. The panel closes before the result appears.
- Start with editor zoom at 100% and a single text layer `hello`. Magnify the browser page to 2× at 1280 × 720 and 3× at 390 × 720. Search for `hello`. Read **1 of 1** and operate **Previous match**, **Next match** and **Close search** without scrolling. At 701 × 600 and 1×, open Find and click **Export**. The preview must open.
- At 320 × 540 find `hello`, magnify the page to 3× and rotate to 540 × 320. Every letter must remain visible below the bar. At 720 × 390 with a fine pointer, 3× magnification, try `missing`, then `hello` again. Exit with Escape. Repeat the search and Tab four times to move past **Close search**. After either exit the inspector must leave the whole word visible.
