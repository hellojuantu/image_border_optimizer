import {createRef, createRoot, GenComponent, GenOptimizer, GenScene, type Child} from '@inktack/gen-optimizer'

type Props = {step: number, children?: Child}

class Counter extends GenComponent<Props, {count: number}> {
    state = {count: 0}

    render({children}: Props) {
        return <button onClickCapture={event => {
            event.currentTarget.disabled = true
            this.setState(function ({count}, props) {
                return this.signal.aborted ? null : {count: count + props.step}
            }, function () {
                this.state.count.toFixed()
            })
        }}>{children} {this.state.count}</button>
    }
}

function Options(): Child {
    return ['one', 'two'].map(value => <option key={value}>{value}</option>)
}

const root = createRoot(document.createDocumentFragment())
const canvas = createRef<HTMLCanvasElement>()
root.render(<>
    <canvas ref={canvas}/>
    <Counter key={{}} step={1}>Add</Counter>
    <input defaultValue="1" ref={input => input?.select()}
        onInput={event => event.currentTarget.value}
        onKeyDownCapture={event => event.key}/>
    <input type="checkbox" defaultChecked/>
    <select multiple value={['one', 2] as const} onChange={event => event.currentTarget.selectedOptions}>
        <Options/>
    </select>
    <div onBeforeToggle={event => event.newState}
        onGotPointerCapture={event => event.pointerId} onLostPointerCapture={event => event.pointerId}/>
    <svg><path ref={path => path?.getTotalLength()}/></svg>
</>)

const engine = new GenOptimizer(canvas.current!)
// @ts-expect-error a canvas ref cannot store an input
root.render(<input ref={canvas}/>)
const scene = new GenScene(engine)
const counter = scene.bindComponent('counter', new Counter(scene))
counter.mount(document.createDocumentFragment(), {step: 1})
engine.registerAction('Home', (status, event) => {
    if (status === 'down' && !event.repeat) {
        counter.setState({count: 0})
    }
})
engine.registerPointer((event, action, point) => {
    if (action === 'down') {
        scene.context.moveTo(point.x, point.y)
    }
})
scene.listen(window, 'pagehide', event => {
    if (!event.persisted) {
        engine.destroy()
    }
})
engine.runWithScene(scene)

// @ts-expect-error step is required for class components
root.render(<Counter/>)
// @ts-expect-error JSX props retain their declared types
root.render(<Counter step="1"/>)
// @ts-expect-error a state updater must return a compatible patch
counter.setState(() => ({count: 'one'}))
// @ts-expect-error array values belong to select controls
root.render(<input value={['one']}/>)
// @ts-expect-error host refs also receive null on release
root.render(<input ref={(node: HTMLInputElement) => node.select()}/>)
// @ts-expect-error capture handlers receive the native keyboard event
root.render(<input onKeyDownCapture={event => event.pointerId}/>)

class Controls extends GenComponent<{}, {}, GenScene> {
    render() {
        return <output>{this.scene.optimizer.ratio}</output>
    }
}
new Controls(scene).mount(document.createDocumentFragment(), {})
// @ts-expect-error JSX constructs components without a scene
root.render(<Controls/>)
