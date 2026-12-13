const {test} = require('node:test')
const assert = require('node:assert/strict')
const GenComponent = require('../src/gen_optimizer/gen_component.js').default

test('state updates batch, explicit props supersede a queued render and unchanged state stays idle', async () => {
    const renders = []
    class Counter extends GenComponent {
        state = {value: 0}

        builder(name) {
            renders.push([name, this.state.value])
        }
    }

    const count = new Counter().buildWith('A')
    count.setState({value: 1})
    count.setState({value: count.state.value + 1})
    assert.deepEqual(renders, [['A', 0]])
    await Promise.resolve()
    count.setState({value: 2})
    await Promise.resolve()
    count.setState({value: 3})
    count.buildWith('B')
    await Promise.resolve()
    assert.deepEqual(renders, [['A', 0], ['A', 2], ['B', 3]])
})

test('functional updates read the latest state synchronously and batch with object patches', async () => {
    const renders = []
    const count = new GenComponent()
    count.builder = () => renders.push(count.state.value)
    count.buildWith()
    const increment = ({value}) => ({value: value + 1})
    count.setState({value: 1, label: 'Total'})
    count.setState(increment)
    count.setState(increment)
    assert.deepEqual(count.state, {value: 3, label: 'Total'})
    assert.deepEqual(renders, [undefined])
    await Promise.resolve()
    assert.deepEqual(renders, [undefined, 3])

    const state = count.state
    count.setState(() => null)
    count.setState(() => undefined)
    count.setState(null)
    count.setState(({value}) => ({value}))
    await Promise.resolve()
    assert.equal(count.state, state)
    assert.deepEqual(renders, [undefined, 3])
})

test('updaters only run and apply within the same mount', async () => {
    let renders = 0
    const item = new GenComponent()
    item.builder = () => renders++
    item.setState(() => assert.fail('before mount'))
    item.buildWith()
    item.setState(() => {
        item.unmount()
        item.setState(() => assert.fail('after unmount'))
        item.buildWith()
        return {stale: true}
    })

    await Promise.resolve()
    assert.deepEqual(item.state, {})
    assert.equal(renders, 2)
})

test('unmount removes listeners and pending work even on immediate remount', async () => {
    const target = new EventTarget()
    let clicks = 0
    let builds = 0
    let cleanups = 0
    class Button extends GenComponent {
        builder() {
            builds++
        }

        setupEvents() {
            this.listen(target, 'click', () => this.setState({value: ++clicks}), true)
            this.onCleanup(() => cleanups++)
        }
    }

    const button = new Button().buildWith().buildWith()
    target.dispatchEvent(new Event('click'))
    button.unmount()
    button.unmount()
    target.dispatchEvent(new Event('click'))
    assert.equal(clicks, 1)
    assert.equal(cleanups, 1)
    button.buildWith()
    await Promise.resolve()
    assert.equal(builds, 3)
    target.dispatchEvent(new Event('click'))
    await Promise.resolve()
    assert.equal(clicks, 2)
    assert.equal(builds, 4)
})

test('a failed mount releases partially bound events and allows retry', () => {
    const target = new EventTarget()
    let attempts = 0
    let handled = 0
    class Retry extends GenComponent {
        setupEvents() {
            this.listen(target, 'click', () => handled++)
            if (!attempts++) {
                throw new Error('missing root')
            }
        }
    }

    const item = new Retry()
    assert.throws(() => item.buildWith(), /missing root/)
    target.dispatchEvent(new Event('click'))
    assert.equal(handled, 0)
    item.buildWith()
    target.dispatchEvent(new Event('click'))
    assert.equal(handled, 1)
})

test('a rejected props update keeps queued state and the last successful props', async () => {
    const renders = []
    class Label extends GenComponent {
        builder(label) {
            if (!label) {
                throw new Error('missing label')
            }

            renders.push([label, this.state.count])
        }
    }

    const label = new Label().buildWith('Total')
    label.setState({count: 1})
    assert.throws(() => label.buildWith(''), /missing label/)
    await Promise.resolve()
    assert.deepEqual(renders, [['Total', undefined], ['Total', 1]])
})

test('a component removed during its first render never sets up events', () => {
    let setups = 0
    class Optional extends GenComponent {
        builder(visible) {
            if (!visible) {
                this.unmount()
            }
        }

        setupEvents() {
            setups++
        }
    }

    const item = new Optional().buildWith(false)
    assert.equal(setups, 0)
    item.buildWith(true)
    assert.equal(setups, 1)
})
