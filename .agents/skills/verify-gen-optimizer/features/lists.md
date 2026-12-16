# Keyed lists and layer navigation

## Sub-features

- Row identity and duplicate keys in JSX and `GenList`
- Minimal DOM moves, retained focus and updates to individual fields
- Object order on desktop and panel visibility on phones

## How to get to it

Use the standalone browser fixtures for `GenList` and `createRoot`. In InkTack, `src/components/canvas_objects.jsx` keys each accessible button by shape.

## Driving it

```sh
node --test test/gen_runtime.test.cjs test/gen_commit.test.cjs test/gen_dom.test.cjs test/gen_hooks.test.cjs
node --test test/gen_view.test.cjs test/keyed_layers.test.cjs test/focus.test.cjs test/mobile.test.cjs
node --test .agents/skills/verify-gen-optimizer/identity.test.cjs
```

1. Key `GenList` by `item.id`. Replace item 1 named Draft with new objects for 2 named First and 1 named Published. The original node now sits second. Submit two items with ID 2 and expect `Duplicate list key` with First and Published intact.
2. Focus the input in JSX row 0, type `Draft` and move `[0, 1, 2]` to `[1, 2, 0]`. Check the same input retains focus and text. Rendering `[0, 0]` throws `Duplicate sibling key` without changing the order. Replace label 1 with a button under key 1 and check that the label disconnects.
3. Start each move count at `abcdef` and drain the observer before each reorder. Sum `addedNodes.length` for both keyed JSX rows and `GenList`. Expect zero for unchanged order, one for `bcdefa`, two for `cdefab` and five for `fedcba`. All six original nodes must remain attached.
4. Draw a rectangle and an ellipse. Keep a reference to the Rectangle button under **Canvas objects**. Focus the canvas, press Tab, Down and Space, then click **Bring forward**. The original button now comes first.
5. Press Enter on the canvas, type `Build` and finish editing. The same button now reads Build. **Send backward** moves it below Ellipse. Delete Ellipse and confirm the saved node remains.
6. On a 390 × 844 phone tap **Rectangle** and drag from (80, 160) to (220, 240). Choose **Main menu → Clear** and verify that the object button disappears.

## Gotchas

- Disable `moveBefore` in the standalone fixture and swap `first` and `second`. The focused input from the second row must move to the front with `Draft` intact. In the keyed pair fixture, hiding and restoring `b` must preserve the edited input in `a`. Removing and recreating `a` resets it.
- Compare node identity with the saved element handle after each change. Equal text alone can hide a remount.
- For effect order, compare **effects after reorder and deletion** in the [React traces](../SKILL.md#react-comparison). Move `ab` to `ba`, update both rows to `b1a1` and delete `a`. Check cleanup and setup order separately from the move count.
