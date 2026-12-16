# DOM updates, events and refs

## Sub-features

- Root ownership, text updates and attribute removal
- Capture, bubbling and detached handlers
- Callback and object refs across retries and unmounts

## How to get to it

Run from the repository root. The browser fixture in `test-support/runtime.cjs` loads local modules from `packages/gen-optimizer`. Start with `createRoot` on a main element containing `Loading`. For an editor example, `setupHistory` in `src/scene/history.jsx` renders Undo and Redo into `.history`. Draw a rectangle and click Undo to enable Redo.

## Driving it

```sh
node --test test/gen_dom.test.cjs test/gen_commit.test.cjs test/gen_forms.test.cjs
node --test .agents/skills/verify-gen-optimizer/identity.test.cjs
```

1. Render the counter over `Loading`. Expect literal text `Count 0 <b>`, a disabled button, `aria-pressed="false"` and `--size` set to `12px`. Observe the subtree. Repeating zero produces no records and changing to two produces one `characterData` record. Render a blue `Ready` button and check that the old class, disabled flag, ARIA attribute and custom property disappear.
2. Click the nested button. Expect `first div → target capture → target → bubble`. Replace the parent capture handler and stop propagation at the target. Expect `second div → target capture → target`. Remove capture and allow bubbling again. Replace the button and click the detached original. Save the replacement button, unmount and click that replacement. Neither click should log a call.
3. Make a child throw while adding a red style and a click handler to Retry. Render the original view and click Retry. Only `failed` should appear in the log and the inline color should be empty.
4. Move a callback ref from keyed input `a` to `b` alongside a throwing sibling. Retry successfully and unmount. Expect `a → failed → null → b → null`.
5. Reuse an input with an object ref, then replace it with a textarea. Check that the first node disconnects and the ref follows the textarea. In two roots, assign one ref to an input and then a button. Unmount the first root and expect `BUTTON`. Unmount the second and expect `null`.

## Gotchas

On an anchor, explicit false disables dragging and spell checking and sets `contentEditable` to `"false"`. Passing null restores the browser defaults, including `"inherit"` for editing. The native `hidden` flag clears in both cases.

Rendering null empties the root. After `unmount()`, another unmount is harmless and rendering again throws `Cannot render an unmounted root`.
