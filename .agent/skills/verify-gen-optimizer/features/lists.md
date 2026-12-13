# Keyed lists and layer navigation

## Sub-features

- Row identity and duplicate keys in JSX and `GenList`
- Minimal DOM moves, retained focus and updates to individual fields
- Layer and canvas order on desktop and panel visibility on phones

## How to get to it

Use the standalone browser fixtures for `GenList` and `createRoot`. For editor checks, open a fresh build with an empty board. In **Canvases and layers**, `src/components/layer_list.jsx` keys each row by shape and `src/components/panel_selector.jsx` keys each canvas by panel. Follow the [recorded focus journey](../SKILL.md#drive) to capture the original Rectangle button.

## Driving it

```sh
node --test test/gen_runtime.test.cjs test/gen_commit.test.cjs test/gen_dom.test.cjs test/gen_hooks.test.cjs
node --test test/gen_view.test.cjs test/keyed_layers.test.cjs test/focus.test.cjs test/mobile.test.cjs
node --test .agent/skills/verify-gen-optimizer/identity.test.cjs
```

1. Key `GenList` by `item.id`. Replace item 1 named Draft with new objects for 2 named First and 1 named Published. The original node now sits second. Submit two items with ID 2 and expect `Duplicate list key` with First and Published intact.
2. Focus the input in JSX row 0, type `Draft` and move `[0, 1, 2]` to `[1, 2, 0]`. Check the same input retains focus and text. Rendering `[0, 0]` throws `Duplicate sibling key` without changing the order. Replace label 1 with a button under key 1 and check that the label disconnects.
3. Start each move count at `abcdef` and drain the observer before each reorder. Sum `addedNodes.length` for both keyed JSX rows and `GenList`. Expect zero for unchanged order, one for `bcdefa`, two for `cdefab` and five for `fedcba`. All six original nodes must remain attached.
4. On desktop, draw a Rectangle with **R** and an Ellipse with **O**. Click **Move up** on Rectangle. Check focus on the original Rectangle button immediately and again after **Shift+F10** opens **Layer actions** and **Escape** closes it. Expect `aria-pressed="true"`. Reload and check Rectangle still precedes Ellipse.
5. In a fresh board with the same shapes, drag the Rectangle grip above Ellipse. Choose **New canvas** and drag the new canvas grip above the first. Select Whiteboard.png and reload. Expect Canvas 2.png above Whiteboard.png and Rectangle above Ellipse.
6. On a 390 × 844 phone with one empty canvas, tap **Rectangle**. **Properties** appears while **Canvases and layers** stays hidden. Drag from `(80, 160)` to `(220, 240)`. Open **Canvases and layers**, tap the Rectangle row and choose **Main menu → Clear**. The panel button disappears. Adding a second empty canvas makes it available again.

## Gotchas

- Disable `moveBefore` in the standalone fixture and swap `first` and `second`. The focused input from the second row must move to the front with `Draft` intact. In the keyed pair fixture, hiding and restoring `b` must preserve the edited input in `a`. Removing and recreating `a` resets it.
- Selecting the same layer twice should produce no mutations on the second click. Locking it should focus the lock button without rewriting its label or replacing another row's move handlers.
- For effect order, compare **effects after reorder and deletion** in the [React traces](../SKILL.md#react-comparison). Move `ab` to `ba`, update both rows to `b1a1` and delete `a`. Check cleanup and setup order separately from the move count.
