# React DOM comparisons

## Sub-features

Compare [35 named scenarios](../../../../doc/gen_optimizer.md#how-to-measure-agreement-with-react) across class updates, Hooks, composition and DOM changes. Each scenario runs twice, once in an empty container and once in a container with `Loading` placeholder text. Compare the ordered observations from both renderers for each initial state.

## How to get to it

Follow the [React setup](../SKILL.md#react-comparison) to install React and React DOM 18.3.1 under `.cache/react`. The [class consumer](../compare.cjs) and [Hooks and DOM consumer](../compare-hooks.cjs) load the production bundles in Chrome alongside the local GenOptimizer package. Each mounts the same tree with each renderer's `createRoot` in a fresh DOM container. Explicit React renders use `flushSync`.

## Driving it

```sh
.agents/skills/verify-gen-optimizer/check react .cache/react/node_modules
```

**13 class scenarios** start with two counters at zero. Click the first button and compare both state values, DOM text and callback order.

- Queue two increments. `object` ends at 1 and `functional` at 2. Both still read zero inside the click. In `new props` the queued child uses the incoming step of 5. In `receiver` the updater receives its instance and returns 1.
- Compare `null`, `equal`, `skip` and `force`. A null patch runs the callback without an update. An equal object still updates. A skipped render advances state to 1 while the button stays at 0. A forced update bypasses the guard.
- In `nested` the callback queues 3 after the batch reaches 2. In `remove` the parent drops the child before its queued callback can run.
- Queue B before A in `siblings`. Both buttons show 1 before A's callback. In `sibling callback` A queues B's change to 2 for a later commit. In `skipped parent` the child's callback precedes the parent's.

**10 Hooks scenarios** compare state, identity and effect timing.

- Click twice in `state batching` for `2 → 7 → 17` with a stable setter. In `replacement and function values` the stored formatter sees only the new key `value`. In `reducer and incoming props` the totals are `6 → 12 → 21` as the step increases to 2 then 3.
- For `ref, memo and callback identity` and `equal state`, repeat `NaN` and change 0 to -0. The ref stays stable. Equal dependencies reuse the memo and callback. Only changed state commits.
- In `effect dependencies and ref cleanup` render values 1, 1, 2. On unmount layout cleanup sees a connected node and passive cleanup sees a cleared ref. In `parent and sibling effects` compare setup for A, B, then parent. In `updates from effects` expect `0 → 1 → 3`.
- In `keyed reorder and remount` move A after B, remove A and restore it. The move preserves the button and count. The remount starts at zero and ignores the stale setter's 99. For `effects after reorder and deletion` move `ab` to `ba`, update both and remove A. Compare cleanup and setup in the new order and expect `b1a1` then `b1`.

**7 composition scenarios** follow changes across component boundaries.

- In `context through memo`, change light to dark. Only the inner consumer of that provider changes. In `pure component props and state`, repeat equal props and clicks. Updates occur only as the display changes from `1/0` through `1/1` and `2/1` to `2/2`.
- For `portal target and context`, click once and change theme on the same target for `dark1`. Moving targets disconnects the old button and shows `moved0`. Closing clears the second target.
- For `keyed field IDs` render `ab → ba → b → ab`. Labels retain their controls and only remounted A gets a fresh ID. In `imperative handle replacement` pass `handleRef` as an ordinary prop. Repeating `a` retains the handle. Switching to a callback clears the object ref before assignment.
- In `external store subscription`, switch stores and publish to both. Only `current` reaches the DOM. In `class error boundary`, throw from Child. The catch sees `broken` in the DOM and Child in the stack. A new boundary key restores `ready`.

**5 DOM scenarios** compare live nodes and browser state.

- In `keyed fragment ranges` focus A, enter `draft`, select offsets 1 to 4 and reorder `abc` to `cab`. Compare focus, selection and field values through hiding and deletion. In `identity by type and key` an edit survives only while both type and key match.
- In `controlled form updates` edit the controls locally and render the same props again. Expect `first`, checked and options `a` and `c` selected. Changed props yield `second`, unchecked and only `b` selected.
- In `event update and release` replace then remove the button handler. Capture and bubble surround only the current handler. Clicking the detached button logs nothing. In `svg and style patch` deactivate the icon. Red turns blue, `--accent` clears and the viewBox, SVG path namespace and HTML span namespace survive.

## Gotchas

Require 26 class `Match` lines and 44 passing top-level tests. Report 70/70 only after all 35 scenarios pass with both initial states and no skips. On failure record the first differing trace entry even if the final screens agree. Compare label associations and ID reuse across moves, allowing different ID formats. Native portal bubbling and DOM move counts have separate assertions in [portal tests](../../../../test/gen_portal.test.cjs) and [list checks](lists.md).
