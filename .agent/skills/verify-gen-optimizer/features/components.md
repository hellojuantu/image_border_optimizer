# Components

Run the [doctor](../SKILL.md#doctor) from the repository root. The browser fixtures load local package sources. The editor and one child ownership test also need a matching production build.

## JSX, DOM updates and package consumers

If TypeScript 5.9 is outside your PATH, set `TSC` to the compiler path before running `check types`.

```sh
node --test test/gen_package.test.cjs test/gen_dom.test.cjs test/gen_forms.test.cjs test/block_spacing.test.cjs
.agent/skills/verify-gen-optimizer/check types
```

- Compile inputs and Fragments with a spread before or after an explicit key. The last key wins. Check the isolated ESM import and the [strict TSX consumer](../SKILL.md#strict-tsx) in Bundler and NodeNext modes.
- Reorder a focused field. The same key and type preserve the node, focus and edits. Change the type and check the old handler is inert. A reused view restores controlled values while uncontrolled fields keep edits until form reset.
- Transfer an object ref between hosts. Only a successful commit can transfer ownership. Releasing the old root must leave the new ref intact.

## Batches, Hooks and recovery

```sh
node --test test/gen_component.test.cjs test/gen_batch.test.cjs test/gen_children.test.cjs test/gen_cleanup.test.cjs
node --test test/gen_hooks.test.cjs test/gen_commit.test.cjs test/gen_boundary.test.cjs
```

- Queue the child first, then update its parent. The child consumes incoming props once. A skipped parent still waits for child callbacks. Removing the child cancels its queued updater.
- Check the reducer trace from `6` to `15`. Both actions use the new step of three. Layout cleanup sees a live node on unmount and passive cleanup sees a cleared ref.
- Compare [keyed moves](lists.md) for JSX and `GenList`. Rotating `abcdef` to `bcdefa` moves one node and reversing it moves five. Use the React trace **effects after reorder and deletion** to check cleanup and setup order.
- After a child throws, click the valid button twice. The parent should render `[0, 1]` then `[0, 2]` without replaying the failed update. A boundary reports its committed fallback once and a new key resets it.

## Context, memo, portals and stores

```sh
node --test test/gen_context.test.cjs test/gen_portal.test.cjs test/gen_store.test.cjs
```

- Change the outer provider through a skipped ancestor. Only its consumers update. Nested providers and independent roots retain their values. Repeated `NaN` compares equal, while `0` and `-0` differ. A custom `memo` comparator sees the last rendered props after a skip.
- Click a portal button under a dark provider. Expect `capture → dark → bubble` at the target, with no click at the source section. Moving to another target resets local state and releases the old handler. Unmount leaves unrelated target nodes intact.
- Put the target before the parent in the document and queue the child first. Expect `2/2` after the parent changes the step. Check keyed label IDs across moves, old handle release before assignment, and store changes during subscription and after unmount.

## React evidence

```sh
.agent/skills/verify-gen-optimizer/check react .cache/react/node_modules
```

Use [production React DOM 18.3.1](../SKILL.md#react-comparison). Expect 13 class `Match` lines and 22 named subtests covering 10 Hooks, 7 composition and 5 DOM scenarios. The TAP total of 23 includes the parent test. Report [35 named comparisons](../../../../doc/gen_optimizer.md#how-to-measure-agreement-with-react) only for a complete run with no skips. Record the first differing trace entry on failure. Native portal bubbling and move counts have separate assertions above.

## Editor integration and keyboard navigation

```sh
node --test --test-concurrency=3 test/examples.test.cjs test/typography.test.cjs test/board.test.cjs test/file_menu.test.cjs test/welcome.test.cjs test/focus.test.cjs test/theme.test.cjs
```

Filter examples, close the gallery and check that preview observers disconnect. If observation fails, example links must still open. Toggle the OS theme in System mode, persist a keyboard override across reload, then return to System. Follow the [recorded keyboard journey](../SKILL.md#drive) to check focus on the original Rectangle button after both reordering and Escape.
