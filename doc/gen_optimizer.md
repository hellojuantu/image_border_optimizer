# GenOptimizer

GenOptimizer renders InkTack’s interface and schedules its Canvas frames. The [local ESM package](../packages/gen-optimizer/) has no runtime dependencies. Its UI layer works without a canvas.

## Write a component

InkTack’s [Babel configuration](../babel.config.json) compiles JSX to `@inktack/gen-optimizer/jsx-runtime`. Save views as `.jsx`. TypeScript consumers can use `"jsx": "react-jsx"` and `"jsxImportSource": "@inktack/gen-optimizer"` with the [package declarations](../packages/gen-optimizer/index.d.ts).

```jsx
import {createRoot, GenComponent} from '@inktack/gen-optimizer'

function Count({value}) {
    return <output>{value} clicks</output>
}

class Counter extends GenComponent {
    state = {count: 0}

    increment = () => this.setState(({count}) => ({count: count + 1}))

    render({label}) {
        return (
            <section>
                <button type="button" onClick={this.increment}>{label}</button>
                <Count value={this.state.count}/>
            </section>
        )
    }
}

const root = createRoot(document.querySelector('main'))
root.render(<Counter label="Add"/>)
```

Call `root.render` again to change props and `root.unmount()` to release the tree. A function component computes a view from props. Use a class for local state or a lifetime. Nested classes return one HTML or SVG element. A function or standalone root can also return an array or an unkeyed fragment.

- **Lists** use unique sibling keys. Matching keys and types keep the same instance, input and focus. InkTack keys [layer rows](../src/components/layer_list.jsx) by shape identity.
- **Events** use browser events. Use `onInput` for each edit and `onChange` for the browser’s change event. A controlled field takes its value from the view. Omit `value` for an uncontrolled field.
- **Refs** receive the node after insertion and `null` on release. Use them for focus, layout and Canvas drawing. The [gallery](../src/components/examples.jsx) observes visible previews and keeps their canvases when switching categories.
- **Styles** take an object. Use explicit units for lengths. SVG attributes such as `stroke-width` keep their native spelling.

## Update state

`setState` queues an object patch or an updater. Reading `this.state` during the event returns the committed snapshot. Updaters run in order with the accumulated state and latest props. Returning `null` skips the patch. An equal object patch still requests a render.

| Method | Timing |
| --- | --- |
| `render(props)` | Produces the current view. Keep it free of effects. |
| `componentDidMount()` | Runs once after the first commit, when refs are ready. |
| `shouldComponentUpdate(nextProps, nextState)` | Return false to commit the values without repainting. |
| `componentDidUpdate(previousProps, previousState)` | Runs after a repaint. |
| `setState(patch, callback)` | Runs the callback after the batch, including skipped repaints. |
| `forceUpdate(callback)` | Bypasses the update guard. |
| `componentWillUnmount()` | Releases resources before the component detaches its listeners. |

A microtask processes parents before their children. A parent supplying fresh props consumes the child’s pending patches in that render. Removing the child cancels its queued work. Updates scheduled by a commit callback run in a later batch.

Use `this.listen` for external events and `this.onCleanup` for resources such as a Sortable instance. Re-entering a component during its own render throws. The [choice control](../src/components/choice.jsx) owns its popover and releases outside listeners when it closes.

## Connect a canvas

```js
import {GenOptimizer, GenScene} from '@inktack/gen-optimizer'

const optimizer = new GenOptimizer(document.querySelector('canvas'))
const scene = new GenScene(optimizer)
await optimizer.runWithScene(scene)
```

Try [Connect the dots](examples/gen-optimizer.html) on a local static host serving the repository root. It imports the ESM package directly and uses `h` to construct views without a compiler. Each edit updates the counter and asks for one frame.

For a scene-owned component, call `scene.bindComponent(name, instance).mount(host, props)`. Use `instance.buildWith(nextProps)` for a synchronous props update. Components managing an existing element, such as [CommandMenu](../src/components/command_menu.js), can start with `buildWith` and handle the element directly. `childSlot` ties a single child to a parent and a key. [MainScene](../src/scene/main_scene.jsx) uses it to switch board settings when the active paper changes.

By default the focused canvas receives shortcuts. [InkTack](../src/main.jsx) opts into window shortcuts and supplies a wrapper, area and pixel ratio. The engine waits for scene restoration before dispatching input or painting. `updateCanvasHW(height, width)` takes logical dimensions and restores the pixel scale. Calls to `requestDraw()` share a frame. `optimizer.destroy()` cancels pending frames and unmounts the scene.

## Verify a change

Run `npm test` from the repository root, then follow the [framework verification guide](../.agent/skills/verify-gen-optimizer/SKILL.md). The JSX lint rule in [eslint.config.mjs](../eslint.config.mjs) rejects hand-built elements and HTML injection in editor views. [The lint fixture](../test/block_spacing.test.cjs) checks both the rejected and accepted patterns.
