# Class components and child ownership

## Sub-features

- Mount a class, update its props and release listeners when its lifetime ends.
- Compare object patches, functional updaters, skipped renders and forced updates.
- Check which child owns a slot and what each callback can see during a batch.

## How to get to it

Import `GenComponent` and `childSlot` from `@inktack/gen-optimizer`. For a standalone component, call `instance.mount(host, props)` and update it with `instance.buildWith(nextProps)`. The [editor toolbar](../../../../src/components/app.jsx) follows this path. Its JSX child `BoardSettings` gets a new key when the active paper changes.

For a parent that manages its own DOM, start with `parent.buildWith()` and create `show = childSlot(parent, create)` during that lifetime. The [manual parent fixture](../../../../test/gen_batch.test.cjs) reads a committed ref before passing its text to the child.

## Driving it

Run from the repository root after the [doctor](../SKILL.md#doctor). The board settings case needs the matching editor build.

```sh
node --test test/gen_component.test.cjs test/gen_children.test.cjs
node --test test/gen_batch.test.cjs test/gen_commit.test.cjs
```

1. Start at zero and queue two object patches computed from the same count. Expect one after the microtask. Start a fresh batch at one and queue two functional increments. Expect three. Queue a regular function updater and call `buildWith` to change the step from one to two before the flush. The updater sees one in `this.props.step` and two in `props.step`.
2. Return `false` from `shouldComponentUpdate`. The callback sees the new props and state even though the render and update hook were skipped. Queue `forceUpdate` twice in one batch. Expect one render, then `componentDidUpdate`, then callbacks in enqueue order.
3. Call `show(0, 'first')` and `show(0, 'updated')`. Check instance identity. Switch to key `1` and check that cleanup precedes the new render. Queue a functional update and call `show(null)` before the flush. The updater must never run.
4. Queue the child first with value `1`, then change the parent label from `before` to `after`. Expect one additional child render with `['after', 1]`. In a JSX tree, let the parent skip rendering. The child update hook and callback must finish before the parent callback reads the new text.
5. Update sibling counters in reverse order. Both update hooks should read `11`. Queue a second change from the first counter's callback. The text stays `11` through the first microtask and becomes `12` in the next.
6. In InkTack, enable Grid, create a canvas and click the saved Grid button from the first canvas through the fixture. Insert an image. Grid stays off on the new canvas and on when you return to the first. Final page teardown removes the control.
7. In `componentDidMount`, use `this.listen` for clicks and `this.onCleanup` for a release counter. Click once, call `unmount()` twice and click again. Expect one release and one handled click. Remount immediately. The pending render stays cancelled and the next click runs once.

## Gotchas

- Starting with `buildWith` alone leaves the component responsible for displaying its output. The renderer ignores the return value of `render` in this mode.
- Slot keys use `Object.is`. Zero is valid. A nullish key clears the slot. If cleanup requests another child, the newest request keeps its own props.
- Remounting an instance retains its state but creates a new signal. A slot saved from the old lifetime must stay inert. See [errors and cleanup](boundaries.md) for failed mounts and retries.
