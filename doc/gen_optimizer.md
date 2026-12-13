# GenOptimizer

[GenOptimizer](../src/gen_optimizer/gen_optimizer.js) handles canvas input, pixel density and drawing. [MainScene](../src/scene/main_scene.js) owns the editor's boards, view transforms and draft recovery. [GenComponent](../src/gen_optimizer/gen_component.js) and [GenList](../src/gen_optimizer/gen_list.js) can run without a canvas.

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
import GenOptimizer from './gen_optimizer/gen_optimizer'
import GenScene from './gen_optimizer/gen_scene'

const optimizer = new GenOptimizer(document.querySelector('canvas'))
const scene = new GenScene(optimizer)
await optimizer.runWithScene(scene)
```

The editor supplies its own canvas wrapper, area and pixel ratio in [main.js](../src/main.js). While `scene.restore()` is pending, the runtime ignores registered keyboard and pointer input. The first draw uses the latest pixel ratio and covers any draw requests made during restore. Calling `destroy()` before restore finishes cancels that draw.

After startup, repeated `requestDraw()` calls share one animation frame. Use `updateCanvasHW(height, width)` with logical dimensions. The runtime restores the pixel scale when resizing clears the canvas.

## Mount a component

```js
class Counter extends GenComponent {
    state = {count: 0}
    button = document.querySelector('#counter')

    builder(label) {
        this.button.textContent = label + ' ' + this.state.count
    }

    setupEvents() {
        this.listen(this.button, 'click', () => {
            this.setState(({count}) => ({count: count + 1}))
        })
    }
}

scene.bindComponent('counter', new Counter(scene)).buildWith('Clicks')
```

`buildWith(...props)` renders immediately. The first render calls `setupEvents()` if the component is still mounted. `setState(patch)` merges changed fields immediately and batches renders in a microtask. A function update reads the latest state synchronously. Return a patch or return `null` to skip the update. A successful explicit render consumes the pending update. If `builder` throws during a props update, the queued render still uses the last successful props.

See [CommandMenu](../src/components/command_menu.js) for the file and zoom menus, [Minimap](../src/components/minimap.js) for viewport navigation and [MobilePanels](../src/components/mobile.js) for compact layouts.

Use `this.listen` for DOM events and `this.onCleanup` for resources such as Sortable. Pass `this.signal` to `scene.registerGlobalEvents` for delegated handlers. `scene.unbindComponent('counter')` cancels pending renders, removes listeners and releases the name. `optimizer.destroy()` releases the runtime and unmounts the scene's registered components.

## Give a component one child

Create a [child slot](../src/gen_optimizer/gen_children.js) once per parent mount. The file menu owns the board settings for the active paper.

```js
const renderSettings = childSlot(menu, () => new BoardSettings(scene))
renderSettings(panel.image.file ? null : panel.paper)
```

The same key reuses the child and forwards new props. Changing the key releases the previous child first. A null key clears the slot. Unmounting the parent releases the child and disables the old slot.

## Keep list items stable

```js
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

Use [bindView](../src/gen_optimizer/gen_view.js) once per row to update individual fields. Omitted fields keep their values. Each setter runs on first use and again when its value changes according to `Object.is`.

```js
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
