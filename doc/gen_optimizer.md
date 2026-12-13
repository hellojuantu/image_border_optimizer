# GenOptimizer

[GenOptimizer](../packages/gen-optimizer/) is a standalone UI component framework and Canvas rendering engine. It has no runtime dependencies. InkTack uses the local package through the same [public entry point](../packages/gen-optimizer/index.js) as the browser tests.

The UI layer writes directly to DOM nodes and can run without a canvas. The engine handles pointer input, pixel density and frame scheduling. InkTack owns the shapes, board files, menus and notifications.

```mermaid
flowchart LR
    Runtime[GenOptimizer] -->|input and frames| Scene[MainScene]
    Scene --> Controls[Drawing controls]
    Scene --> UI[GenComponent]
    Scene --> Draft[Draft and board files]
    UI -->|layers and canvases| List[GenList]
```

## Start a scene

```js
import {GenOptimizer, GenScene} from '@inktack/gen-optimizer'

const optimizer = new GenOptimizer(document.querySelector('canvas'))
const scene = new GenScene(optimizer)
await optimizer.runWithScene(scene)
```

For a standalone browser page, serve the [package directory](../packages/gen-optimizer/) with the page and import from `./gen-optimizer/index.js`. The bare package name above resolves in InkTack after `npm ci`.

By default, the canvas receives shortcuts while focused. Clicking or tabbing to a second canvas releases held keys on the first. Resizing affects only the canvas. InkTack opts into page-wide shortcuts with `keyboardTarget: window` and supplies a wrapper, area and pixel ratio in [main.js](../src/main.js).

While `scene.restore()` is pending, the runtime ignores registered keyboard and pointer input. The first draw uses the latest pixel ratio and covers any draw requests made during restore. Calling `destroy()` before restore finishes cancels that draw.

After startup, repeated `requestDraw()` calls share one animation frame. Use `updateCanvasHW(height, width)` with logical dimensions. The runtime restores the pixel scale when resizing clears the canvas.

## Mount a component

```js
import {GenComponent} from '@inktack/gen-optimizer'

class Counter extends GenComponent {
    state = {count: 0}
    button = document.querySelector('#counter')

    render(label) {
        this.button.textContent = label + ' ' + this.state.count
    }

    componentDidMount() {
        this.listen(this.button, 'click', () => {
            this.setState(({count}) => ({count: count + 1}))
        })
    }
}

const counter = new Counter().buildWith('Clicks')
```

Use `buildWith(props)` to render immediately. Pass a single value or an object. The component exposes that value as `this.props`.

| Hook | When it runs |
| --- | --- |
| `render(props)` | On the initial build and each update. Write the current view here. |
| `componentDidMount()` | Once after the first successful render. Bind listeners here. |
| `componentDidUpdate(previousProps, previousState)` | After a subsequent render. Compare with the last committed values before moving focus or repainting. |
| `componentWillUnmount()` | Once on teardown. Pending renders are cancelled and listeners are released even if the hook throws. |

`setState(patch)` merges changes immediately. An updater function receives the latest state and props. Return `null` or unchanged values to skip the render. Keep props and state immutable so previous values stay meaningful.

Each microtask processes a batch in mount order. If a parent renders a child with new props, that render includes the child's queued state. If the parent removes the child, its queued render is skipped. A failed props render leaves the previous props and pending work intact.

See [CommandMenu](../src/components/command_menu.js) for the file and zoom menus, [Minimap](../src/components/minimap.js) for viewport navigation and [MobilePanels](../src/components/mobile.js) for compact layouts.

Use `this.listen` for DOM events and `this.onCleanup` for resources such as Sortable. Call `counter.unmount()` to release a standalone instance. For scene ownership, register it with `scene.bindComponent('counter', counter)` and remove it with `scene.unbindComponent('counter')`. `optimizer.destroy()` releases the runtime and unmounts the scene's registered components.

## Give a component one child

Create a [child slot](../packages/gen-optimizer/gen_children.js) once per parent mount. The file menu owns the board settings for the active paper.

```js
import {childSlot} from '@inktack/gen-optimizer'

const renderSettings = childSlot(menu, () => new BoardSettings(scene))
renderSettings(panel.image.file ? null : panel.paper)
```

The same key reuses the child and forwards new props. Changing the key releases the previous child first. A null key clears the slot. Unmounting the parent releases the child and disables the old slot.

## Keep list items stable

```js
import {GenList} from '@inktack/gen-optimizer'

const list = new GenList(document.querySelector('ul'), {
    key: item => item.id,
    create: () => document.createElement('li'),
    update: (row, item) => {
        row.textContent = item.name
    },
})
list.render([{id: 1, name: 'Draft'}])
list.render([{id: 1, name: 'Published'}])
```

Each key must be unique among siblings. When the requested row immediately follows the cursor, the list leaves it in place. The skipped row moves when its own key comes up. This keeps a single reorder to one DOM move in either direction. The default key is the item itself. [LayerList](../src/components/layer_list.js) keeps a row per shape and recalculates its move targets after sorting. [PanelSelector](../src/components/panel_selector.js) reuses each canvas row across renames and reordering, updating its index and active state.

Use [bindView](../packages/gen-optimizer/gen_view.js) once per row to update individual fields. Omitted fields keep their values. Each setter runs on first use and again when its value changes according to `Object.is`.

```js
import {bindView} from '@inktack/gen-optimizer'

const render = bindView({
    name: value => label.textContent = value,
    selected: value => label.setAttribute('aria-pressed', String(value)),
})

render({name: 'Ellipse', selected: false})
render({selected: true})
```

## Handle input

```js
optimizer.registerPointer((event, action, {x, y}) => {
    if (action === 'down') {
        startStroke(x, y)
    }
})

optimizer.registerAction('Backspace', status => {
    if (status === 'up') {
        deleteSelection()
    }
})
```

Pointer coordinates default to canvas offsets. MainScene converts them to board units using pan and zoom. Export uses the drawing bounds or image frame independently of the viewport.
