# Component lifecycle and state

Component authors can render new props immediately, batch state changes and release event handlers when the view closes.

## Sub-features

- `batch` combines state changes and respects an explicit render.
- `mount` binds events once and clears pending work on unmount.
- `retry` releases listeners after a failed mount.
- `menu` checks focus through a real component.

## How to get to it (user POV)

Mount a `GenComponent` subclass with `mount(host, props)`, update it with `setState`, then call `unmount`. In the editor, click **Main menu** or press ArrowUp on its trigger.

## Composition

Run `node --test test/gen_context.test.cjs test/gen_store.test.cjs test/gen_portal.test.cjs test/gen_boundary.test.cjs`.

- Trigger a context change through a memoized ancestor. Verify nested providers keep their own values and a removed consumer cannot block its siblings.
- Replace a subscription or an imperative handle while its setup is still running. Check that only the current snapshot or handle is visible and every replaced resource is released once.
- Put a portal target before its parent. Queue state changes in both. The child must see the incoming props. Moving or closing the portal must leave unrelated DOM intact.
- Fail a descendant, then fail its fallback. The outer boundary must take over once. Retrying with a new key creates a fresh subtree.

## Recovery after a failed update

Run `node --test test/gen_commit.test.cjs test/gen_hooks.test.cjs`. Make a reducer throw, then send a valid action. Repeat with a child that throws while rendering the parent’s new state. In each case the next interaction must start from the last committed state. Check that moving a callback ref during a failed patch never hands it to the new node before a successful retry.

## Driving it with Node and Playwright

Preconditions: Run from the repository root. The menu needs the built editor.

- **Templates.** Run `node --test test/gen_dom.test.cjs test/gen_forms.test.cjs test/gen_cleanup.test.cjs test/gen_package.test.cjs test/block_spacing.test.cjs`. Check spread keys through the real compiler, input identity, object ref handoff across roots, callback ref cleanup after errors and fresh mounts after failure.
- **Editor.** Run `node --test test/examples.test.cjs test/typography.test.cjs test/board.test.cjs`. The gallery keeps its preview canvases and filter focus. Typing 12.05 preserves the zero. Escape cancels a color change after a click on the picker padding.
- **Batch.** Run `node --test test/gen_component.test.cjs test/gen_batch.test.cjs`. The counter renders A0, A1, A2 and B3. Equal patches request a repaint. Null updates still run their callbacks. A rejected label update leaves the queued count visible under Total.
- **Unmount and retry.** In the same run, double unmount fires cleanup once. Clicks while detached do nothing. Remount and retry each restore exactly one listener. Removing a component during its first render skips event setup.
- **Lifecycle.** In the same suite, verify the update hook sees the previous committed props and state. A state update from that hook renders in the next microtask. A throwing unmount hook still removes listeners.
- **Check focus.** Run `node --test test/file_menu.test.cjs test/welcome.test.cjs test/focus.test.cjs`. Change viewport width while focused and confirm that the panel toggle and welcome layout agree. ArrowUp focuses the GitHub link. ArrowDown wraps to New canvas. End returns to GitHub and ArrowUp moves to Settings on an empty board. Escape restores Main menu. Opening Settings transfers focus into its dialog.
- **Child ownership.** Run `node --test test/gen_children.test.cjs`. Reusing a key keeps the instance. Changing a slot key releases its listeners. Removing the parent during creation cancels the mount. A render requested during cleanup keeps its own props. Queue child state before parent state and verify one render with fresh props, or zero if removed.
- **Functional updates.** Run `node --test test/gen_component.test.cjs`. Consecutive updates read the latest count. An updater that removes its own component cannot schedule work on a new mount.

## Gotchas

Read the committed state after one microtask. Object updates in the same event share a snapshot. A successful remount must also discard work queued before teardown.
