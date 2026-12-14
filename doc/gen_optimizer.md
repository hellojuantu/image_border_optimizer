# GenOptimizer developer guide

GenOptimizer renders HTML and SVG components and schedules drawing on a 2D canvas. You can use either part on its own. In InkTack, [App](../src/components/app.jsx) defines the page and [MainScene](../src/scene/main_scene.jsx) connects the editor to the canvas.

- **Start here** · [Run the examples](#run-the-examples) · [Write a component](#write-a-component) · [Build a drawing app](#build-a-drawing-app)
- **UI reference** · [Package exports](#package-exports) · [JSX and DOM updates](#jsx-and-dom-updates) · [Function components and Hooks](#function-components-and-hooks)
- **Composition** · [Context and memoization](#context-and-memoization) · [External stores](#external-stores) · [Portals, IDs, and handles](#portals-ids-and-handles)
- **Updates** · [Component lifetime](#component-lifetime) · [State scheduling](#state-scheduling) · [Error boundaries](#error-boundaries) · [React comparison](#react-comparison) · [Manual bindings](#manual-bindings)
- **Canvas reference** · [Scenes and frames](#scenes-and-frames) · [Sizing and coordinates](#sizing-and-coordinates) · [Keyboard and gestures](#keyboard-and-gestures)
- **Maintenance** · [Avoid redundant work](#avoid-redundant-work) · [Troubleshooting](#troubleshooting) · [Verify a change](#verify-a-change)

## Run the examples

Run the commands from the [InkTack repository root](../README.md#run-locally). For the editor and JSX examples, use Node.js 22.13 or newer and run `npm ci` on a clean checkout. The [project manifest](../package.json) installs `@inktack/gen-optimizer` from [packages/gen-optimizer](../packages/gen-optimizer/). This private ESM package has no runtime dependencies.

| Goal | Command | Open |
| --- | --- | --- |
| Run the editor | `npm run dev` | [InkTack on port 3000](http://localhost:3000/) |
| Try the framework without a build | `python3 -m http.server 8080 --bind 127.0.0.1` | [Connect the dots on port 8080](http://127.0.0.1:8080/doc/examples/gen-optimizer.html) |

[Connect the dots](examples/gen-optimizer.html) imports the package by relative URL and uses `h` instead of JSX. Tap twice to draw a line, then choose **Undo**. Serve the repository root so the browser can load the package modules.

For a separate local project, install the package directory with `npm install /path/to/InkTack/packages/gen-optimizer`. Use a bundler that resolves package exports. The [Babel configuration](../babel.config.json) sets `@babel/plugin-transform-react-jsx` to the automatic runtime with `importSource` set to `@inktack/gen-optimizer`. For TypeScript, set `"jsx": "react-jsx"` and `"jsxImportSource": "@inktack/gen-optimizer"` in `compilerOptions`. The package provides [API types](../packages/gen-optimizer/index.d.ts) and [JSX types](../packages/gen-optimizer/jsx-runtime.d.ts).

## Write a component

Build a color picker in a separate page. The editor keeps its own entry point. These commands use a POSIX shell and the repository's installed tools.

1. Run `mkdir -p .cache/gen-demo`.
2. Save the following page as `.cache/gen-demo/index.html`.

```html
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Dot pad</title>
<main></main>
<script src="main.js"></script>
</html>
```

3. Save this module as `.cache/gen-demo/main.jsx`.

```jsx
import {createRoot, useState} from '@inktack/gen-optimizer'

function ColorField({color, onColor}) {
    return (
        <section>
            <label>
                Color <input type="color" value={color}
                    onInput={event => onColor(event.currentTarget.value)}/>
            </label>
            <output>{color}</output>
        </section>
    )
}

function Picker() {
    const [color, setColor] = useState('#096c63')
    return <ColorField color={color} onColor={setColor}/>
}

const root = createRoot(document.querySelector('main'))
root.render(<Picker/>)
```

4. Build the page with the repository's Babel transform. Repeat this command after each edit.

```sh
./node_modules/.bin/webpack --mode development \
    --entry 'babel-loader!./.cache/gen-demo/main.jsx' \
    --output-path "$PWD/.cache/gen-demo"
```

5. Open `.cache/gen-demo/index.html` in a browser. Choose a color. The output next to the picker shows the new hex value.

`ColorField` is a function that turns props into a view. `Picker` owns the color through `useState`. An input event queues a change to that state, and the next render puts the same value in both controls.

## Build a drawing app

Add a canvas to the picker. Replace the **entire** contents of `.cache/gen-demo/main.jsx` with this module. Rebuild with the [same webpack command](#write-a-component) and refresh the page.

```jsx
import {createRef, createRoot, GenComponent, GenOptimizer, GenScene} from '@inktack/gen-optimizer'

const width = 280
const height = 140
const center = {x: width / 2, y: height / 2}

class Controls extends GenComponent {
    state = {color: '#096c63', point: center}

    componentDidUpdate() {
        this.scene.optimizer.requestDraw()
    }

    render() {
        const {color, point} = this.state
        return (
            <section>
                <label>
                    Color <input type="color" value={color}
                        onInput={event => this.setState({color: event.currentTarget.value})}/>
                </label>
                <button type="button" onClick={() => this.setState({point: center})}>Center</button>
                <output>{Math.round(point.x)}, {Math.round(point.y)}</output>
            </section>
        )
    }
}

class DotScene extends GenScene {
    restore() {
        this.onResolutionChange()
        const controls = this.bindComponent('controls', new Controls(this))
        controls.mount(controlsHost.current)

        this.optimizer.registerPointer((event, action, point) => {
            if (action === 'down' || action === 'move') {
                const x = Math.max(0, Math.min(width, point.x))
                const y = Math.max(0, Math.min(height, point.y))
                controls.setState({point: {x, y}})
            }
        })
        this.optimizer.registerAction('Home', (status, event) => {
            if (status === 'down') {
                event.preventDefault()
                controls.setState({point: center})
            }
        })
    }

    onResolutionChange() {
        this.optimizer.updateCanvasHW(height, width)
    }

    draw() {
        const {point, color} = this.getComponent('controls').state
        const ctx = this.context
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.arc(point.x, point.y, 12, 0, 2 * Math.PI)
        ctx.fill()
    }
}

const canvas = createRef()
const controlsHost = createRef()
const stop = createRef()
const root = createRoot(document.querySelector('main'))
root.render(
    <>
        <canvas ref={canvas} aria-label="Move the dot" style={{background: '#eef3f3', touchAction: 'none'}}/>
        <div id="controls" ref={controlsHost}/>
        <button type="button" id="stop" ref={stop}>Stop</button>
    </>
)

const engine = new GenOptimizer(canvas.current, {
    pixelRatio: () => window.devicePixelRatio || 1,
})
const scene = new DotScene(engine)
scene.listen(stop.current, 'click', () => {
    engine.destroy()
    root.unmount()
})
engine.runWithScene(scene).catch(error => {
    root.render(<p role="alert">{error.message}</p>)
})
```

Try these checks in order.

1. Click or drag on the canvas. The dot follows the pointer and the output shows its coordinates.
2. Press **Home** while the canvas has focus. The dot returns to `140, 70`.
3. Choose a color. The dot changes color even if the pointer stays outside the canvas.
4. Choose **Stop**. The scene releases the controls, then the outer root removes the page content.

`Controls.state` holds the only copy of the current color and position. Its DOM updates commit in a microtask. The scene reads that state on the next requested animation frame. Pointer input already requests a frame. The call in `componentDidUpdate` also covers changes made through the form.

## Package exports

The [manifest](../packages/gen-optimizer/package.json) exposes two import paths. Use named imports from [`@inktack/gen-optimizer`](../packages/gen-optimizer/index.js).

| Export | Purpose |
| --- | --- |
| `createRoot(container)` | Own, update, and release the children of an element or document fragment. |
| `createRef()`, `useImperativeHandle` | Hold a host node or [expose a component handle](#portals-ids-and-handles). |
| `createPortal(children, container, key?)`, `useId()` | [Render into another container and associate controls with labels](#portals-ids-and-handles). |
| `h(type, props, ...children)`, `createElement` | Construct a view in JavaScript. Both names refer to the same function. |
| `element(view)` | Create a detached DOM element from one host view using the current document. Use a root if the view needs updates or managed teardown. |
| `GenComponent` | Own state, render a view, release resources, or [catch errors in a subtree](#error-boundaries). |
| `createContext`, `useContext` | [Read a value from the nearest provider](#context-and-memoization). |
| `memo`, `PureComponent` | [Skip renders when inputs match](#context-and-memoization). |
| `useSyncExternalStore` | [Subscribe to a value outside the tree](#external-stores). |
| `useState`, `useReducer`, `useRef`, `useMemo`, `useCallback`, `useLayoutEffect`, `useEffect` | [Manage values and resources in function components](#function-components-and-hooks). |
| `childSlot`, `GenList`, `bindView` | [Manage a child, a list, or individual fields](#manual-bindings) outside a JSX tree. |
| `GenOptimizer` | Own input listeners, the 2D context, and frame scheduling for a canvas. |
| `GenScene` | Group drawing elements, named components, and scene listeners. |

The [`@inktack/gen-optimizer/jsx-runtime` entry](../packages/gen-optimizer/jsx-runtime.js) exports `jsx(type, props, key?)`, its alias `jsxs`, and `Fragment`. The compiler uses these exports and may use `createElement` for a key after a prop spread. The runtime has no `jsx-dev-runtime` entry. The main entry exports types for views (`Child`, `VNode`, `Component<P>`, `DOMProps`), refs (`Ref<T>`, `RefObject<T>`), context (`Context<T>`, `ContextType<C>`), and errors (`ErrorInfo`).

## JSX and DOM updates

A **host element** is a native HTML or SVG tag such as `<section>` or `<path>`. A view describes what to render. The [renderer](../packages/gen-optimizer/dom.js) creates and updates the DOM nodes.

- `root.render(view)` runs synchronously. The first render replaces existing container contents. Later calls reconcile the children. Render `null` to empty a reusable root.
- `root.unmount()` releases the tree and its listeners. Repeated calls are safe. Create a new root before rendering there again.
- Strings and numbers become text nodes. The renderer flattens arrays and ignores booleans, `null`, and `undefined`. For a host tag, pass children after the props in `h('p', null, 'Hello')`.
- JSX constructs a description. The renderer calls each function with its props and any supplied children when it reaches the component. Render `<Picker/>` to give the picker its own state. Calling `Picker()` directly skips that boundary.
- A component can return one host element, another component, text, an array, a fragment or empty output. The renderer moves the entire output of a keyed component together. Empty component output keeps its place with an empty text node.

### Identity and refs

Use a stable `key` on each sibling that can move. A matching key and type preserve the DOM node, function state or class instance across reorders. Unkeyed children match by position and type. Changing the key or type replaces the child. Duplicate non-null sibling keys throw. Keys belong to the renderer and are absent from component props. In JSX, a defined key in a later spread wins over an earlier explicit key. Put an explicit key last if it must win.

The renderer leaves a longest increasing subsequence of existing nodes in place and moves the rest. For example, moving `A B C D` to `C D B A` keeps `C D` together and moves only `B` and `A`. Browsers with `moveBefore` preserve native focus during the move. The fallback restores focus and selection but can emit blur and focus events.

For example, [LayerList](../src/components/layer_list.jsx) uses `<LayerRow key={shape} .../>` because each shape keeps its object identity. Use `key={record.id}` when a data refresh creates new objects for the same records.

Create an object ref once per host. A class can declare `field = createRef()` and render `<input ref={this.field}/>`. In TypeScript use `createRef<HTMLInputElement>()`. Read `this.field.current` in a mount hook or event handler. It starts at `null`, points at the committed element and returns to `null` on release. A keyed reorder retains the same node. Keep the ref outside `render` so an update preserves the handle. The [drawing example](#build-a-drawing-app) passes a canvas directly to the engine through a ref.

Use a callback ref when attaching the element needs to run code. The renderer calls it with the node after the tree update and with `null` when the ref changes or the node leaves the tree. A fresh inline function triggers both calls on every repaint. Keep a stable callback for work such as attaching an observer. On a component, `ref` is an ordinary prop. Pass it to a host element or supply a [custom handle](#portals-ids-and-handles).

### Attributes, styles, and events

- `className` and `htmlFor` map to `class` and `for`. Use native SVG names such as `viewBox` and `stroke-width`.
- Nullish attributes disappear. Boolean attributes such as `disabled` use presence or absence. Boolean `aria-*`, `data-*`, `draggable`, `spellCheck`, and `contentEditable` values become the strings `"true"` or `"false"`.
- Pass a style object with explicit length units, such as `style={{width: '12px', '--accent': color}}`. Replace changed objects so the renderer can compare old and new fields.
- Handlers receive native browser events. Append `Capture` to run before the target handler. [CommandMenu](../src/components/command_menu.js) uses `onClickCapture` to return focus to the trigger before a command opens a dialog. The dialog can then restore focus when it closes.
- `onDoubleClick` maps to `dblclick`. The names `onGotPointerCapture` and `onLostPointerCapture` refer to pointer events. Append a second `Capture` for their capture phase. Use `this.listen` when you need options such as `passive` or a target outside the rendered tree.
- Use `onInput` for each edit and `onChange` for the browser's change event. Read `event.currentTarget.value` or `.checked` inside the handler, before a queued updater runs.

### Controlled fields

A non-null `value` or `checked` controls the corresponding DOM property. Each render restores that property if the browser value differs, even when the prop stayed the same. For a focused number input, the renderer keeps a nonempty edit if its numeric value matches the prop.

For a multiple select, pass an array of strings or numbers as `value`. Read the selected values from `Array.from(event.currentTarget.selectedOptions, option => option.value)`. The renderer updates selected options after reconciling the option list.

For a browser-managed field, set `defaultValue` or `defaultChecked` on mount. Changing that default later keeps both the edit and the original reset value. For a choice that must follow component state, use `checked` as in [ThemePicker](../src/components/theme_picker.jsx). The [form tests](../test/gen_forms.test.cjs) exercise typing, multiple selections, rerendering, and native reset.

Omit both the value and its default to use the browser's initial state. Removing a previously supplied value clears it. Removing `checked` resets it to false. To start a fresh uncontrolled edit when a record changes, key the input by record ID. See the [form and identity tests](../test/gen_dom.test.cjs).

## Function components and Hooks

Import Hooks from `@inktack/gen-optimizer`. Use the [picker](#write-a-component) to try a local edit. For a complete example, open [Gallery](../src/components/examples.jsx) and follow the filter button through a render. The active section lives in state. The grid ref survives filter changes. An observer paints visible previews and disconnects when the dialog closes.

Call Hooks at the top level in the same order on each render. A helper such as `usePreviewGrid` can call Hooks and share logic between components. Each invocation gets its own slots. Keep conditional work inside the effect or split it into a separate component. The runtime rejects changes to the count or kind of Hooks. It cannot detect two calls of the same kind trading places.

| Hook | Contract |
| --- | --- |
| `useState(initial)` | Returns a value and a stable setter. A function initializer runs on mount. A setter replaces the whole value. Use `setInfo(old => ({...old, name}))` to keep other fields. Store a function with `setFormatter(() => formatter)`. |
| `useReducer(reduce, initial, init?)` | Returns state and a stable dispatch function. The optional initializer receives the initial argument once. Each action goes through `reduce(state, action)` in dispatch order using the reducer from the new render. |
| `useRef(initial)` | Returns the same mutable object across renders. Changing `current` does not schedule a render. Use `useRef<HTMLDivElement>(null)` for a grid in TSX. Read the element from an event or layout effect. |
| `useMemo(create, deps)` | Cache a computed value such as the available gallery sections. Keep the computation pure. |
| `useCallback(fn, deps)` | Keep the same function while its dependencies match. Include every value it reads from the render. |
| `useLayoutEffect(setup, deps?)` | Run setup during commit after the component's DOM and refs are ready. Use it for measurement or observers that need live nodes during cleanup. |
| `useEffect(setup, deps?)` | Queue work in a microtask after the synchronous commit. A new commit may flush pending work early. Browser paint timing is unspecified. |

### Update and cleanup rules

Setters and dispatchers share the class scheduler. The handler that queues an update sees its existing snapshot. Two calls to `setCount(count + 1)` use the same number. Two calls to `setCount(n => n + 1)` add two. A batch of local updates can skip the DOM commit and new effects when props stay the same and `Object.is` finds no change in state, context, or store snapshots. State updates during function rendering throw. Updates sent to an unmounted component are ignored.

For effects, omit the dependency list to run after each commit or pass `[]` for one mounted lifetime. Memo and callback calls take an explicit list. Dependencies compare positionally with `Object.is`. Replace changed objects and arrays. Mutating an existing object leaves its identity unchanged.

Return a cleanup function from setup to release the resource it acquired. Capture the actual node or subscription in that closure. A ref can already be null during passive cleanup. On a dependency change, old cleanup runs before new setup. Avoid relying on the order of different siblings' effects. Keep a shared subscription with their common parent. The [Hooks tests](../test/gen_hooks.test.cjs) exercise cleanups, keyed ranges, retries and state batching.

## Context and memoization

Create a context once at module scope. A function reads it with `useContext`, a class declares `static contextType`, and a `Consumer` calls its child function with the value. Render `<ToolPicker/>` and click **Pen**. Both buttons update their pressed states, and the output shows the new tool.

```tsx
import {createContext, memo, PureComponent, type ContextType, useContext, useState} from '@inktack/gen-optimizer'

const Tool = createContext('Select')
type ToolProps = {name: string, choose: (name: string) => void}

const ToolButton = memo(function ToolButton({name, choose}: ToolProps) {
    const active = useContext(Tool)
    return <button type="button" aria-pressed={active === name} onClick={() => choose(name)}>{name}</button>
})

class ToolName extends PureComponent {
    static contextType = Tool
    declare context: ContextType<typeof Tool>

    render() {
        return <output>{this.context}</output>
    }
}

export function ToolPicker() {
    const [active, choose] = useState('Select')
    return (
        <Tool.Provider value={active}>
            <ToolButton name="Select" choose={choose}/>
            <ToolButton name="Pen" choose={choose}/>
            <ToolName/>
            <Tool.Consumer>{name => name === 'Pen' && <small>Drag to draw</small>}</Tool.Consumer>
        </Tool.Provider>
    )
}
```

The nearest matching provider in the component tree supplies the value. An inner provider shadows an outer one. The default applies only when no provider exists. An explicit `undefined` stays `undefined` if the context type allows it. A portal keeps its parent context. A separate root starts without providers, even inside the same DOM element.

A change under `Object.is` reaches consumers through skipped ancestors. Replace a provider object when its contents change. In [Toolbar](../src/components/app.jsx), `Tools` memoizes `{page, active}` with `[page, active]` and provides it through `ToolContext`. Each memoized `Tool` reads the active name to update `aria-pressed` even when the page object stays the same.

- `memo(Component, compare?)` wraps a function component. Define the wrapper outside render to preserve its identity. The default comparison checks the same set of own enumerable string keys and compares each prop with `Object.is`. Local state, store updates, and context changes can still trigger a render.
- A custom `compare(previous, next)` returns `true` to reuse the last rendered props. Include callbacks and children if they affect behavior. Skipping a changed callback can keep an old closure active.
- `PureComponent` extends `GenComponent` and compares both props and state shallowly. `forceUpdate()` bypasses this check. [LayerRow](../src/components/layer_list.jsx) receives the mutable shape and separate values for the name, lock, group, selection, and move targets. Comparing the shape alone would miss edits made in place.

The [context tests](../test/gen_context.test.cjs) cover nested providers, skipped ancestors, custom comparisons, and independent roots.

## External stores

`useSyncExternalStore(subscribe, getSnapshot)` reads a value during render. The following component tracks the browser's color preference.

```tsx
import {useSyncExternalStore} from '@inktack/gen-optimizer'

const system = matchMedia('(prefers-color-scheme: dark)')

function subscribe(notify: () => void) {
    system.addEventListener('change', notify)
    return () => system.removeEventListener('change', notify)
}

export function SystemTheme() {
    const dark = useSyncExternalStore(subscribe, () => system.matches)
    return <output>{dark ? 'Dark' : 'Light'}</output>
}
```

Return a stable snapshot until the data changes. A fresh object on every read can cause an infinite update loop. Mutating one object in place can hide changes. Use a primitive or cache an immutable snapshot.

The runtime subscribes after commit and rechecks the snapshot to catch changes during setup. A notification queues a render when the snapshot differs under `Object.is`. Keep `subscribe` stable to avoid resubscribing. Its cleanup runs when the subscription changes or the component unmounts. This Hook takes two arguments and has no server snapshot.

[ThemePicker](../src/components/theme_picker.jsx) keeps the user's saved choice in local state. Only the **System** choice uses the browser preference to select the effective theme. A layout effect calls [applyTheme](../src/components/theme.js) to update the document and request a canvas redraw.

## Portals, IDs, and handles

`createPortal(children, container, key?)` renders children in another element or document fragment. The parent still owns the children. In this example, the button and input share a component lifetime even though the input appears in `document.body`.

```tsx
import {createPortal, type Ref, useId, useImperativeHandle, useRef} from '@inktack/gen-optimizer'

type SearchHandle = {focus(): void}

function Search({handle}: {handle: Ref<SearchHandle>}) {
    const id = useId()
    const input = useRef<HTMLInputElement>(null)
    useImperativeHandle(handle, () => ({focus: () => input.current?.focus()}), [])
    return <div>
        <label htmlFor={id}>Find a layer</label>
        <input id={id} ref={input}/>
    </div>
}

export function SearchPanel() {
    const handle = useRef<SearchHandle>(null)
    return <>
        <button type="button" onClick={() => handle.current?.focus()}>Focus search</button>
        {createPortal(<Search handle={handle}/>, document.body, 'search')}
    </>
}
```

- A portal leaves an empty text node at its source. The target can contain unrelated nodes and other portals. Removing the portal releases its own subtree. Changing the target or key remounts the children. Native events follow DOM ancestry at the target.
- `useId()` returns a string for this Hook call. Keyed moves preserve the ID. A remount allocates a new one. Use IDs for label and ARIA relationships. Use record identities for list keys. Avoid relying on the generated format.
- `useImperativeHandle(ref, create, deps?)` publishes a handle during the layout phase, after host refs attach. Pass an object or callback ref as a prop. Omitting dependencies recreates the handle on each commit. With a list, a change to the ref or a dependency replaces it.
- Replacement and unmount release the old handle. An object ref clears if it still points to that handle. A callback ref receives `null` unless it returned a cleanup function, in which case that function runs.

[createDialog](../src/components/dialog.jsx) owns a separate root in a document fragment and portals a native dialog into `document.body`. `Dialog` associates the title with `aria-labelledby` and exposes `show()` and `submit` through a handle. The `submit` field holds the submit button when the dialog has one. The close handler unmounts the root. See the [portal tests](../test/gen_portal.test.cjs) and [ID, handle, and store tests](../test/gen_store.test.cjs).

## Component lifetime

Choose one owner for each part of the DOM.

| Owner | How to start | How to update and stop |
| --- | --- | --- |
| A JSX parent | Return `<Picker/>`. The renderer constructs the class without arguments. See [BoardSettings](../src/components/board_settings.jsx). Pass a scene as a prop if needed. | Render with new props. Removing the child unmounts it. |
| A standalone instance | Call `new Controls(scene).mount(host, props)`. The constructor stores `scene` on the instance. | Call `instance.buildWith(nextProps)`, then `instance.unmount()` when finished. |
| An existing DOM widget | Call `instance.buildWith(props)` directly. The instance manages existing nodes or a separate root. | Later `buildWith` calls reuse the lifetime. Release any separate root in cleanup. See the [manual parent test](../test/gen_batch.test.cjs). |

Both `mount` and `buildWith` run synchronously and return the instance. A first call to `buildWith` starts a lifetime without a rendering target. In that mode the framework ignores the return value of `render`. Calling `mount` on an active instance throws.

### Class lifecycle and cleanup

1. **First render.** Initialize `state` on the instance. The framework assigns props and calls `render(props)`. Keep render logic free of side effects when returning JSX.
2. **Mount.** After the tree update and the component's host refs, `componentDidMount()` runs once per lifetime. Attach listeners or start observers here.
3. **Update.** During `shouldComponentUpdate(nextProps, nextState)`, `this.props` and `this.state` still hold the previous values. Returning `false` commits the new values and skips both `render` and `componentDidUpdate`. Otherwise, the framework assigns the new values, renders, then calls `componentDidUpdate(previousProps, previousState)`.
4. **Unmount.** The framework cancels pending work and calls `componentWillUnmount()` if the mount hook stage began. It clears props, aborts listeners, runs registered cleanup callbacks in order, and unmounts the owned view. For a renderer-owned tree the hook runs before the host is removed. Releasing a callback ref calls it with `null` only if it received a node. A ref scheduled for a discarded mount never attaches. The [cleanup tests](../test/gen_cleanup.test.cjs) cover these cases.

Use `this.listen(target, type, handler, options?)` to scope a native listener to the active lifetime. A listener stops when the component unmounts or the supplied signal aborts, whichever happens first. Register other cleanup with `this.onCleanup(callback)` when you acquire the resource. Capture `const signal = this.signal` before asynchronous work and check `signal.aborted` after awaiting it. A remounted instance has a different signal.

`unmount()` is safe to repeat. Remounting the same instance retains its state. Create a new instance for fresh state. The [component implementation](../packages/gen-optimizer/gen_component.js) ignores calls to `setState` and `forceUpdate` outside an active lifetime.

## State scheduling

`setState(update, callback?)` and `forceUpdate(callback?)` queue work for a microtask. They return immediately. Reading `this.state` again in the same handler normally gives the previous snapshot.

| Update | Effect |
| --- | --- |
| `this.setState({count: this.state.count + 1})` | Shallowly merges a patch computed now. Two such calls starting at zero both write one. |
| `this.setState(({count}, props) => ({count: count + props.step}))` | Computes a patch at commit time using accumulated state and the incoming props. Two calls with step one add two. |
| `this.setState(() => null)` | Skips that patch. An updater returning `undefined` also skips. An empty object or an equal patch still requests a render. |
| `this.forceUpdate(callback)` | Requests a render and bypasses `shouldComponentUpdate` for this batch. Other pending patches still apply. |

Within a batch, a parent runs before its descendants even if the child queued work first or a portal places the child earlier in the document. The scheduler compares the DOM positions of the first branches that differ. For shared nodes and disconnected trees, it uses mount order. A synchronous `buildWith(nextProps)`, including one caused by a parent render, consumes the child's pending patches with the new props. Its original queued job then does nothing. A child removed before its turn runs neither its updaters nor its callbacks.

For a JSX tree, the scheduler applies sibling DOM changes before running update hooks and callbacks. A parent that skips rendering still allows queued descendants to update. When the parent has a callback, descendant effects run first. Only the current batch is eligible. An imperative component started with `buildWith` and no root has an isolated commit so it can read its own refs before supplying props to a queued child. See [batch tests](../test/gen_batch.test.cjs).

A regular function updater receives the component instance as `this`. Callbacks on a given component run in enqueue order with the instance as `this`, after any update hook. They also run for skipped renders. Work queued by a callback starts a later batch. Unmount cancels outstanding callbacks, including any remaining in that commit. See the [scheduler tests](../test/gen_component.test.cjs) and [parent and child tests](../test/gen_children.test.cjs).

## Error boundaries

Wrap the smallest subtree that can fail independently. A class boundary catches errors from descendants in the same component tree, including portal children. A separate root needs its own boundary.

```tsx
import {type Child, type ErrorInfo, GenComponent} from '@inktack/gen-optimizer'

type PanelProps = {children: Child}

export class PanelBoundary extends GenComponent<PanelProps, {failed: boolean}> {
    state = {failed: false}

    static getDerivedStateFromError() {
        return {failed: true}
    }

    componentDidCatch(error: unknown, info: ErrorInfo) {
        console.error(error, info.componentStack)
    }

    render({children}: PanelProps) {
        return this.state.failed ? <p role="alert">Panel unavailable</p> : children
    }
}
```

Use `<PanelBoundary key={panelId}><Panel/></PanelBoundary>`. If a descendant render throws, the nearest boundary removes the failed subtree. The runtime merges the patch from `static getDerivedStateFromError(error)` into state and renders the fallback. Keep that method pure. `componentDidCatch(error, info)` runs after the fallback commits and receives a component stack. With only `componentDidCatch`, the subtree stays empty until the handler schedules recovery.

In the [example gallery](../src/components/examples.jsx), a failed preview setup leaves a list of working example links. Closing and reopening the dialog mounts a fresh gallery.

The example retains its failure state across prop changes. Change the boundary key to retry with fresh state. A boundary cannot handle its own render failure. Place another boundary above it for that case. Class mount and update hooks and effect setup can also trigger recovery. Handle errors in event handlers, timers, and rejected promises at the operation that starts them. See the [boundary tests](../test/gen_boundary.test.cjs).

### Error handling

If no boundary handles an error, these rules apply.

- Synchronously reentering the same component during render throws. Queue a state change from an event or a guarded update hook.
- A failed initial render or mount hook tears down the lifetime. A failed initial render can occur before `componentWillUnmount` is eligible to run. Register cleanup when you acquire each resource.
- If a guard, updater, or render throws during an update, the component restores its previous props and state. A failed **explicit** update preserves pending patches and callbacks for the queued job. A failing queued job does not retry itself. If a reducer or a child render throws, the next dispatch starts from the last committed Hook state. The [commit tests](../test/gen_commit.test.cjs) exercise both failure paths.
- Completed sibling updates and post-render effects can still run after another component fails. There is no tree-wide rollback. A throwing post-commit callback does not undo the commit.
- The [callback runner](../packages/gen-optimizer/run_all.js) attempts the remaining callbacks and cleanup steps. One failure propagates directly. Multiple failures produce an `AggregateError` with an `errors` array. A `try` around `setState` cannot catch a later microtask failure.

## React comparison

GenOptimizer supports function components with Hooks and [class components](https://react.dev/reference/react/Component) in the same tree. Import its own JSX runtime and mount into a browser DOM container. The following boundaries matter when moving a component from React.

| Task | GenOptimizer behavior |
| --- | --- |
| Initialize a tree | `root.render(view)` patches the DOM synchronously. The probes use React's `flushSync` for explicit root renders. |
| Update state | `setState` batches work in a microtask. The scheduler respects component ancestry and uses document order between sibling branches. It has no priorities or interruptible rendering. |
| Preserve a field during sorting | Match key and type. A keyed row retains its state and can own several adjacent DOM nodes. |
| Share state between siblings | Use props for direct children. Use [context](#context-and-memoization) for a subtree or [a subscription](#external-stores) for data owned outside the tree. |
| Skip a render | Use `memo` for functions and `PureComponent` for classes. Both rely on stable prop values. |
| Render outside the parent element | Use [a portal](#portals-ids-and-handles). Events bubble through DOM ancestors at the target. |
| Expose a child method | Pass a ref as a prop and call `useImperativeHandle`. The runtime has no `forwardRef` wrapper. |
| Handle a form | Listeners run on the element with native event timing. Use `onInput` for live text, `onChange` for browser commits, and [capture handlers](https://react.dev/learn/responding-to-events#capture-phase-events) for early dispatch. |
| Recover from an error | Use a [class boundary](#error-boundaries) for descendant failures. Catch rejected operations separately. |
| Draw on a canvas | Keep the scene and bitmap outside the JSX update queue. Use `requestDraw()` for frame scheduling and reserve component state for controls and visible UI. |

### How to measure agreement with React

Run the [React comparison](../.agent/skills/verify-gen-optimizer/SKILL.md#react-comparison) against the production builds of React and React DOM 18.3.1 in Chrome. The probes compare ordered observations so matching final text alone cannot hide an early callback or a lost selection.

| Probe | Cases | What must match |
| --- | ---: | --- |
| [Classes](../.agent/skills/verify-gen-optimizer/compare.cjs) | 13 | State snapshots, fresh props, skipped renders, callbacks, sibling commits and removal |
| [Hooks](../.agent/skills/verify-gen-optimizer/compare-hooks.cjs) | 10 | State and reducer updates, stable references, dependencies, cleanup and setup order through reorders |
| [Composition](../.agent/skills/verify-gen-optimizer/compare-hooks.cjs) | 7 | Context through memo, pure class props and state, portal targets and context, keyed field IDs, handle replacement, store subscriptions, and boundary recovery |
| [DOM](../.agent/skills/verify-gen-optimizer/compare-hooks.cjs) | 5 | Keyed fragment identity, type changes, controlled fields, event replacement, SVG and styles |

Run `.agent/skills/verify-gen-optimizer/check react .cache/react/node_modules` after installing the comparison dependencies. Count 35 named traces once each. Expect 13 class `Match` lines and 22 passing subtests. Node also reports the parent test. Exclude it from the count. A skipped or incomplete run has no score.

The ID probe compares label associations and identity across keyed moves and remounts. It allows different ID formats. The handle probe passes `handleRef` as an ordinary prop to both renderers. The boundary probe checks the DOM during `componentDidCatch` and resets the boundary with a new key. A 35/35 result applies only to these scenarios. Verify the [strict TSX consumer](../.agent/skills/verify-gen-optimizer/SKILL.md#strict-tsx), package exports, editor behavior, focus, and canvas output separately.

### Where to draw the boundary

| Capability | Decision for InkTack | When to revisit |
| --- | --- | --- |
| Suspense and lazy components | Load the example catalog on demand and handle import errors at the operation. An error boundary handles descendant failures, with no protocol for suspending work on a promise. | Independent panels need declarative loading across a subtree. |
| Transitions and interruptible rendering | Batch UI changes and schedule drawing on animation frames. | A measured UI update blocks pointer input after unnecessary work has been removed. |
| Server rendering and hydration | The editor starts in a browser and uses Canvas, IndexedDB and native events. | A server must deliver interactive markup before the client starts. |

The probes run without React Strict Mode. They do not cover development warnings, synthetic event dispatch or React DevTools integration.

### How InkTack divides work

- [Workspace](../src/main.jsx) owns the stable editor shell, startup status and pending operations. Each task has an identity. Completing a second import cannot hide progress for the first. A CSS delay avoids flashing an indicator on quick operations. A failed startup exposes a reload action.
- [Toolbar](../src/components/app.jsx) renders the active tool and mobile panels. The same panel mode drives the toggle label, pressed state and layout. The welcome component requests a toolbar refresh when it mounts or leaves so image placement can measure the new layout immediately. FileMenu shares command behavior with the zoom menu. Changing the active paper keys a fresh settings component. The [welcome view](../src/components/welcome.jsx) derives its contrast directly from that paper.
- [Footer](../src/components/footer.jsx) owns zoom, the map toggle, its pointer events, and overview canvas. The overview projects the visible area and the bounds of the active canvas’s layers.
- [History](../src/scene/history.jsx) owns the undo and redo stacks and their buttons. Edits and panel switches persist immediately. Continuous viewport changes share a pending write for up to 120 ms. Page exit flushes it. An abrupt browser crash can lose the last fraction of a second of navigation.
- [MainScene](../src/scene/main_scene.jsx) connects these views with the canvas engine. The engine owns input, pixel ratio, and drawing. Browser APIs such as pointer capture, file pickers, and modal focus still need explicit calls.

## Manual bindings

Use JSX for a tree the renderer owns. These helpers work with existing nodes or components managed outside that tree.

| Helper | Contract | Example |
| --- | --- | --- |
| [`childSlot(parent, create)`](../packages/gen-optimizer/gen_children.js) | Create the slot during the parent's active lifetime. The returned `slot(key, props)` calls `create(key)` for a new key and returns the child's `buildWith(props)` result. Equal keys use `Object.is`. A different key unmounts the previous child first. A nullish key or parent cleanup clears the slot. | [Child slot tests](../test/gen_children.test.cjs) |
| [`new GenList(parent, {key, create, update})`](../packages/gen-optimizer/gen_list.js) | Give the list its own container. `render(items)` computes `key(item, index, items)`, defaulting to the item itself. Duplicate keys fail before DOM changes. The list removes missing nodes, calls `create(item)` for new keys, and calls `update(node, item, index, items)` for every current item. `get(key)` and `entries()` expose the node map. | [Keyed list tests](../test/gen_runtime.test.cjs) |
| [`bindView(bindings)`](../packages/gen-optimizer/gen_view.js) | Supply one setter per field. The returned function takes partial values and calls each supplied field's setter on first use or when `Object.is` detects a change. Omitted fields keep their last values. | [Field update tests](../test/gen_view.test.cjs) |

## Scenes and frames

`new GenOptimizer(canvas, options?)` obtains the canvas's 2D context and attaches listeners. Pass one scene to `await engine.runWithScene(scene)`. A scene needs `update()` and `draw()`. Extend [`GenScene`](../packages/gen-optimizer/gen_scene.js) for default implementations and resource management.

1. The [engine](../packages/gen-optimizer/gen_optimizer.js) awaits optional `scene.restore()`. Engine input and draw requests during restoration are ignored. Direct listeners attached with `scene.listen` are active as soon as you register them.
2. If the pixel ratio changed during restoration, the engine calls `scene.onResolutionChange?.()`. It then runs `updateAndDraw()` before the startup promise resolves.
3. After startup, request a frame when visible data changes. A static scene needs no continuous loop.
4. Call `engine.destroy()` to cancel a pending frame, release input and pointer capture, clear registrations, and unmount the scene. Destroying during restoration prevents the first draw. Check `scene.lifetime.signal.aborted` after awaits in your own restoration code.

A second startup rejects, including during restoration. If restoration or the first update and draw fail, the engine destroys itself and rejects the promise. If cleanup also fails, the rejection includes both errors in an `AggregateError`. Create a new engine to restart.

### Drawing order

| Engine method | Work while ready |
| --- | --- |
| `update()` | Calls `scene.update()`. |
| `draw()` | Calls `scene.draw()`, restores the pixel-ratio transform, then calls optional `scene.afterDraw()`. The engine skips the initial clear. |
| `updateAndDraw()` | Updates, clears the canvas, and draws synchronously. |
| `requestDraw()` | Schedules one animation frame. Repeated calls share the pending frame. The frame runs `updateAndDraw()`, then optional `scene.afterFrame()`. |

The initial draw and direct draws skip `afterFrame`. InkTack uses `afterDraw` to refresh its minimap and `afterFrame` to save drafts. Balance `context.save()` and `context.restore()` around local changes. The engine resets the transform after drawing, but styles and clipping can persist.

### Scene ownership

- `new GenScene(engine)` exposes `optimizer`, `canvas`, and `context`. Its default `update` and `draw` visit `elements` in array order. Each element implements both methods. Call the superclass method if an override should keep that traversal.
- `scene.bindComponent(name, instance)` registers and returns an unmountable instance. Names must be unique. Mount the instance separately. `getComponent(name)` returns the instance or `undefined`. `unbindComponent(name)` removes it and calls its `unmount()`.
- `scene.listen(target, type, callback, options?)` accepts a capture boolean or event listener options such as `{capture: true, once: true}`. An optional caller signal can end the listener early. `scene.unmount()` aborts those listeners and unbinds all named components. If you override it, call `super.unmount()`. Release resources owned by drawing elements yourself.

## Sizing and coordinates

`engine.updateCanvasHW(height, width)` takes **height first**, in logical pixels. At ratio 2, `updateCanvasHW(140, 280)` sets a CSS size of 280 by 140 and a backing bitmap of 560 by 280. The engine rounds each scaled dimension to the nearest physical pixel. For example, 100 logical pixels at a ratio of 1.15 produce 115 physical pixels. A bitmap resize clears the canvas and resets context state. The engine reapplies the scale. Request a draw after an independent resize.

| Constructor option | Default | Behavior |
| --- | --- | --- |
| `area` | `canvas.parentElement` | Available as `engine.canvasArea`. It can be null for a detached canvas. |
| `wrapper` | Omitted | If supplied, `engine.canvasWrapper` gets the canvas's CSS width and height. |
| `pixelRatio` | `() => 1` | A function that returns the desired scale. The current scale is `engine.ratio`. |
| `keyboardTarget` | The canvas | The event target for shortcuts. |

`applyResolution()` reads the ratio at construction and on window resize. Call it after a settings change. If the ratio changes while ready, the engine sets the transform, calls `scene.onResolutionChange?.()`, and updates and draws. Resize the bitmap in that hook as in the [drawing app](#build-a-drawing-app). Handle changes to the container's dimensions separately.

Pointer coordinates default to `{x: event.offsetX, y: event.offsetY}`. Override `scene.coordinates(event)` to return logical `{x, y}` values. For a borderless canvas scaled by CSS, divide the horizontal distance from the bounding rectangle's left edge by its displayed width and multiply by the logical width. Apply the same calculation vertically. [MainScene](../src/scene/main_scene.jsx) divides offsets by zoom and adds the viewport origin.

## Keyboard and gestures

### Shortcuts

`engine.registerAction(key, (status, event) => { ... })` registers one callback per key. Repeating a registration replaces the mapping. Lookup tries `event.key` and then its lowercase spelling. Use `' '` for Space and `'ArrowLeft'` for the left arrow. Check modifiers and call `event.preventDefault()` in the handler when needed.

- `status` is `'down'` or `'up'`. Repeats can produce more down events. Check `event.repeat` for one action per press. A handled event requests a frame.
- With the default target, the engine adds `tabindex="0"` if missing and focuses the canvas on an accepted press. Blur sends synthetic up events for held keys. Destruction removes the added tab index if unchanged.
- For page-wide shortcuts, [InkTack's entry point](../src/main.jsx) supplies `keyboardTarget: window`. In this mode a canvas press blurs the active element. The canvas-specific held-key tracking and blur releases do not apply.
- The engine skips targets within `input`, `textarea`, `select`, `dialog`, and `[contenteditable]`. Buttons can still trigger window shortcuts. See the [embedding tests](../test/gen_embedding.test.cjs).

### Pointer gestures

`engine.registerPointer((event, action, point) => { ... })` adds a listener. Each listener receives the native event and the point in scene coordinates. Registrations last until engine destruction. Avoid registering listeners again when a panel remounts.

| Action | When it fires |
| --- | --- |
| `down` | A primary pointer presses button zero while idle and `scene.blocksDrawing?.()` is falsy. The canvas captures that pointer and `engine.drawing` becomes true. |
| `move` | The captured primary pointer moves during a gesture. Coordinates can extend beyond the canvas. |
| `up` | The active pointer finishes through `pointerup`, `pointercancel`, or `lostpointercapture`. Check `event.type` to distinguish cancellation. |
| `overmove` | A primary pointer moves while idle. Call `requestDraw()` yourself if a hover effect changes. |
| `dblclick`, `mouseenter`, `mouseleave` | The corresponding mouse event reaches the canvas. |

Every action except `overmove` requests a frame. Use `engine.setCursor(cursor)` to change the CSS cursor. Set `touchAction: 'none'` on a drawing canvas that owns touch gestures. For a separate pan interaction, see [the editor's pointer handling](../src/controls/page_config_controls.js) and [MainScene.blocksDrawing](../src/scene/main_scene.jsx).

## Avoid redundant work

- Reuse the same immutable host JSX object for static content. The renderer can skip that branch when it sees the same object again. [InkTack's icons](../src/components/icons.jsx) cache each SVG view by name. The renderer still visits branches with controlled `value` or `checked` props or nested components.
- Give reordered rows stable keys. For expensive rows, pass the visible fields as separate props so [shallow comparisons](#context-and-memoization) can detect changes to a mutable record.
- Prefer `requestDraw()` for several changes in one frame. Calling `updateAndDraw()` directly neither combines requests nor cancels an already scheduled frame.
- Keep image loading and expensive setup outside `draw`. For many previews, observe visibility and release observers when the view closes, as in [the gallery](../src/components/examples.jsx).
- Check actual DOM writes, focus, and node identity before adding a render guard. The [view tests](../test/gen_view.test.cjs) use a `MutationObserver` to detect unrelated writes.

See the [performance measurements](performance.md) for editor and Canvas results. After building, run `node .agent/skills/verify-gen-optimizer/performance.cjs` to compare updates that reuse a list with updates that rebuild it. The [measurement script](../.agent/skills/verify-gen-optimizer/performance.cjs) also checks that the list retains its last row and displays the expected text.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| JSX imports React or fails to find a runtime | Check the automatic runtime's `importSource` and the local package installation. Use the [repository transform](../babel.config.json). |
| `Hook order changed` or `Rendered fewer hooks than expected` | Check for early returns, loops and conditions around Hook calls. Give each dynamic row its own keyed component. |
| A field loses edits or focus | Check for a stale controlled value, a changing key or type, or an ancestor that replaces the root. |
| An update appears one event late | Read the committed value in a callback or use a functional updater for changes that depend on previous state. |
| The canvas stays blank | Await startup, check the startup error, inspect bitmap dimensions, and request a frame after external changes. |
| A shortcut fires in the wrong editor | Check `document.activeElement` and `keyboardTarget`. Give each embedded editor its own canvas target. |
| A pointer release commits a canceled drag | Inspect `event.type` in the `up` handler. Restore the pre-drag state on cancellation if the app needs that behavior. |

## Verify a change

Run the targeted checks from the repository root with Google Chrome installed. Build first because some framework tests also open the editor.

```sh
npm run build
node --test --test-concurrency=3 test/gen_*.test.cjs
```

To check the [consumer fixture](../.agent/skills/verify-gen-optimizer/consumer.tsx) with TypeScript 5.9, run the [strict TSX command](../.agent/skills/verify-gen-optimizer/SKILL.md#strict-tsx). The fixture checks provider values, required props after `memo`, ref handles, subscriptions, and portal targets. Its `@ts-expect-error` lines verify that invalid uses still fail.

[ESLint configuration](../eslint.config.mjs) · [Lint fixtures](../test/block_spacing.test.cjs)

For a recorded focus and reorder check, run `.agent/skills/verify-gen-optimizer/check proof` after building. The [verification guide](../.agent/skills/verify-gen-optimizer/SKILL.md) explains how to inspect the trace, screenshots, and logs. For isolated examples, see the [package and JSX tests](../test/gen_package.test.cjs), [canvas runtime tests](../test/gen_runtime.test.cjs), and [startup and teardown tests](../test/gen_engine_lifecycle.test.cjs).
