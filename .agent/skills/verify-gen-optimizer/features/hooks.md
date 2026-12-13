# Hooks and effect timing

## Sub-features

- Lazy initialization, state replacement and queued reducer actions
- Stable refs, memoized values and callbacks across renders
- Layout and passive effects on update, failure and unmount

## How to get to it

Run both commands from the repository root. The first loads local package sources. The second needs a matching editor build.

Open **Main menu → Examples**. The `Gallery` component in `src/components/examples.jsx` keeps the filter in state and observes preview canvases in a layout effect. For the reducer trace, mount `Parent` in the first Hooks fixture and click its child button once.

## Driving it

```sh
node --test test/gen_hooks.test.cjs test/gen_commit.test.cjs
node --test test/examples.test.cjs
node --test .agent/skills/verify-gen-optimizer/identity.test.cjs
```

1. Choose **Planning**, **Design**, then **All**. Expect 9 links, then 8, then the original first preview canvas. The observer disconnects once on close and stays connected during filtering.
2. Creating the view leaves the initializer idle. Mount doubles the seed from 3 to 6. The click queues action 1, replaces the parent state with step 2, increments that step, then queues action 2. Both reducer calls receive two arguments and use step 3. The next layout reads 15.
3. Click `Counter` and let both effects run. The ref and callback retain identity. Layout cleanup sees a connected button and passive cleanup for count 0 reads the new text `1`. Click again and unmount immediately. Layout cleanup still sees a live node, passive cleanup sees `null`, and count 2 never commits.

## Gotchas

- The sum alone cannot prove dispatch order. Inspect **reducer and incoming props** in the [React comparison](../SKILL.md#react-comparison) for actions 1 then 2. In **effects after reorder and deletion**, compare cleanup and setup order after moving `ab` to `ba`, updating both rows to `b1a1` and removing `a`.
- A shorter Hook list or a changed Hook at index 1 must fail. Only the initial and retry effects run. After a child throws, click `#ok` twice. Expect parent states `[0, 1]` and `[0, 2]`. In the separate reducer failure case, dispatch `-1`, wait one microtask for the failure and dispatch `2`. Expect `3` on screen.
