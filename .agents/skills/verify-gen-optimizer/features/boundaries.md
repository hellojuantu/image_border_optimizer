# Error boundaries and cleanup

## Sub-features

- Catch descendant failures, report the committed fallback and retry with a fresh key.
- Release subscriptions, refs and portal content when rendering or cleanup fails.
- Check which queued changes survive an error and which siblings remain usable.

## How to get to it

In the [browser fixture](../../../../test/gen_boundary.test.cjs), call `createRoot(host)` and render a child inside a `GenComponent` boundary. Use static `getDerivedStateFromError(error)` to select fallback state. Record the error, `info.componentStack` and host text in `componentDidCatch(error, info)`.

For a visible example, open **Browse examples** with `IntersectionObserver` unavailable. The [gallery boundary](../../../../src/components/examples.jsx) should leave working links. Choose **Release flow** and check for eight layers. The [editor journey](editor.md) runs this case.

## Driving it

Run from the repository root with the [browser setup](../SKILL.md#launch).

```sh
node --test test/gen_boundary.test.cjs test/gen_cleanup.test.cjs
node --test test/gen_component.test.cjs test/gen_batch.test.cjs test/gen_commit.test.cjs
```

1. Render `[ready]` under key `1`. Make the child throw `offline`. Expect one report with the original error, a stack containing `Child` and the already visible `[offline]`. Clear the failing prop. Key `1` keeps the fallback and key `2` restores `[ready]`.
2. Throw from a child constructor after scheduling a portal sibling. Its ref and layout effect must never run. In a mounted portal, click the failing button, wait one event-loop turn and click the saved node again. Expect one click, one cleanup and a cleared ref. The sibling input survives until unmount and unrelated target text survives even then.
3. Fail a mount or update hook and dispatch `ping` after recovery. The old listener must stay silent. Throw during layout or passive effect setup, then during cleanup in separate runs. Check that the remaining cleanup runs and the surviving boundary shows the failing phase.
4. Make the inner fallback throw during render, effect setup or error reporting. The outer boundary must take over. When the inner handler schedules recovery itself, it should report only `initial` and the outer boundary should display `fallback`.
5. Queue a count of one on `Total`, then reject `buildWith('')`. The pending count still commits against `Total`. In the unhandled child failure case, click `#bad` once and `#ok` twice with a microtask between clicks. Expect `[0, 1]` then `[0, 2]` after the error.
6. Replace a component whose `componentWillUnmount` throws. Check that the replacement sees a connected input, receives one `ping` and stops listening after root disposal. If a ref callback mounts a new root during disposal, its text must survive.

## Gotchas

- Boundaries follow component ancestry across portals. Separate roots need their own boundaries. Handle event handler failures and rejected promises at the call site.
- A failed scheduled job drops its own batch. Check the browser error event after the healthy sibling commits. A synchronous catch around `setState` misses that error.
- Completed siblings can keep their updates. A discarded ref gets neither an attachment nor a detachment. A failed transfer from `a` to `b` leaves `a` attached until a successful retry.
