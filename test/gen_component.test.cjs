const {test} = require('node:test')
const assert = require('node:assert/strict')
const {GenComponent} = require('@inktack/gen-optimizer')

test('state updates batch, explicit props supersede a queued render and unchanged state stays idle', async () => {
    const renders = []
    class Counter extends GenComponent {
        state = {value: 0}

        render(name) {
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
    count.render = () => renders.push(count.state.value)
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
    item.render = () => renders++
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
        render() {
            builds++
        }

        componentDidMount() {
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
        componentDidMount() {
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

test('a component removed during its first render never sets up events', () => {
    let setups = 0
    class Optional extends GenComponent {
        render(visible) {
            if (!visible) {
                this.unmount()
            }
        }

        componentDidMount() {
            setups++
        }
    }

    const item = new Optional().buildWith(false)
    assert.equal(setups, 0)
    item.buildWith(true)
    assert.equal(setups, 1)
})

test('lifecycle hooks see the last rendered props and state across batched updates', async () => {
    const events = []
    class Counter extends GenComponent {
        state = {count: 0}

        render(props) {
            assert.equal(this.props, props)
            events.push(['render', props, this.state.count])
        }

        componentDidMount() {
            events.push(['mount', this.props])
            this.setState(({count}, step) => ({count: count + step}))
        }

        componentDidUpdate(previousProps, previousState) {
            events.push(['update', previousProps, previousState.count])
        }

        componentWillUnmount() {
            events.push(['unmount', this.props])
        }
    }

    const counter = new Counter().buildWith(2)
    counter.setState(({count}, step) => ({count: count + step}))
    counter.buildWith(3)
    counter.setState(({count}, step) => ({count: count + step}))
    await Promise.resolve()
    counter.unmount()
    counter.unmount()
    assert.deepEqual(events, [
        ['render', 2, 0], ['mount', 2],
        ['render', 3, 4], ['update', 2, 0],
        ['render', 3, 7], ['update', 3, 4],
        ['unmount', 3],
    ])
})

test('a rejected props update preserves queued state and the last successful render', async () => {
    const updates = []
    const renders = []
    class Label extends GenComponent {
        render(name) {
            if (!name) {
                throw new Error('missing label')
            }

            renders.push([name, this.state.count])
        }

        componentDidUpdate(name, state) {
            updates.push([name, state.count, this.props, this.state.count])
        }
    }

    const label = new Label().buildWith('Total')
    label.setState({count: 1})
    assert.throws(() => label.buildWith(''), /missing label/)
    assert.equal(label.props, 'Total')
    await Promise.resolve()
    assert.deepEqual(renders, [['Total', undefined], ['Total', 1]])
    assert.deepEqual(updates, [['Total', undefined, 'Total', 1]])
})

test('a throwing unmount hook still releases listeners and cancels queued work', async () => {
    const events = []
    const item = new GenComponent()
    item.render = name => events.push(name)
    item.componentWillUnmount = () => {
        item.unmount()
        throw new Error('cleanup failed')
    }

    item.buildWith('first')
    item.onCleanup(() => events.push('released'))
    item.setState({queued: true})
    assert.throws(() => item.unmount(), /cleanup failed/)
    item.buildWith('next')
    await Promise.resolve()
    assert.deepEqual(events, ['first', 'released', 'next'])
})

test('removing a component during an update skips the update hook', () => {
    const events = []
    const item = new GenComponent()
    item.render = visible => {
        if (!visible) {
            item.unmount()
        }
    }

    item.componentDidMount = () => events.push('mounted')
    item.componentDidUpdate = () => assert.fail('detached update')
    item.componentWillUnmount = () => events.push('unmounted')
    item.buildWith(true).buildWith(false).buildWith(true)
    assert.deepEqual(events, ['mounted', 'unmounted', 'mounted'])
})

test('state queued during an update renders in the next batch', async () => {
    const renders = []
    const view = new GenComponent()
    view.render = () => renders.push(view.state.value)
    view.componentDidUpdate = () => {
        if (view.state.value === 1) {
            view.setState({value: 2})
        }
    }

    view.buildWith()
    view.setState({value: 1})
    await Promise.resolve()
    assert.deepEqual(renders, [undefined, 1])
    await Promise.resolve()
    assert.deepEqual(renders, [undefined, 1, 2])
})
