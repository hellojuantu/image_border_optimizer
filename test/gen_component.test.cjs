const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {GenComponent} = require('@inktack/gen-optimizer')

for (const {initial, step} of cartesian({
    initial: [0, -2],
    step: [1, 2],
})) {
    test(`object patches share a snapshot and explicit props consume queued updates [initial=${initial}, step=${step}]`, async () => {
        const renders = []
        class Counter extends GenComponent {
            state = {value: initial}

            render(name) {
                renders.push([name, this.state.value])
            }
        }

        const count = new Counter().buildWith('A')
        count.setState({value: initial + step})
        count.setState({value: count.state.value + step})
        assert.deepEqual(renders, [['A', initial]])
        await Promise.resolve()
        count.setState({value: initial + 2 * step})
        await Promise.resolve()
        count.setState({value: initial + 3 * step})
        count.buildWith('B')
        await Promise.resolve()
        assert.deepEqual(renders, [
            ['A', initial],
            ['A', initial + step],
            ['A', initial + 2 * step],
            ['B', initial + 3 * step],
        ])
    })
}

for (const {start, step} of cartesian({
    start: [1, 0],
    step: [1, -1],
})) {
    test(`functional patches compose in order when the batch commits [start=${start}, step=${step}]`, async () => {
        const renders = []
        const count = new GenComponent()
        count.render = () => renders.push(count.state.value)
        count.buildWith()
        const increment = ({value}) => ({value: value + step})
        const total = start + 2 * step
        count.setState({value: start, label: 'Total'})
        count.setState(increment)
        count.setState(increment)
        assert.deepEqual(count.state, {})
        assert.deepEqual(renders, [undefined])
        await Promise.resolve()
        assert.deepEqual(renders, [undefined, total])

        assert.deepEqual(count.state, {value: total, label: 'Total'})
        const state = count.state
        count.setState(() => null)
        count.setState(() => undefined)
        count.setState(null)
        const callbacks = []
        count.setState(() => null, () => callbacks.push(count.state.value))
        await Promise.resolve()
        assert.equal(count.state, state)
        assert.deepEqual(callbacks, [total])
        assert.deepEqual(renders, [undefined, total])
    })
}

for (const {priorPatch, explicit} of cartesian({
    priorPatch: [false, true],
    explicit: [false, true],
})) {
    test(`updaters only run and apply within the same mount [priorPatch=${priorPatch}, explicit=${explicit}]`, async () => {
        let renders = 0
        const item = new GenComponent()
        item.render = () => renders++
        item.setState(() => assert.fail('before mount'))
        item.buildWith()
        if (priorPatch) {
            item.setState({prior: true})
        }

        item.setState(() => {
            item.unmount()
            item.setState(() => assert.fail('after unmount'))
            item.buildWith()
            return {stale: true}
        })

        if (explicit) {
            item.buildWith()
        }

        await Promise.resolve()
        assert.deepEqual(item.state, {})
        assert.equal(renders, 2)
    })
}

for (const {capture, clicksPerBatch} of cartesian({
    capture: [true, false],
    clicksPerBatch: [1, 2],
})) {
    test(`unmount removes listeners and pending work even on immediate remount [capture=${capture}, clicksPerBatch=${clicksPerBatch}]`, async () => {
        const target = new EventTarget()
        let clicks = 0
        let builds = 0
        let cleanups = 0
        class Button extends GenComponent {
            render() {
                builds++
            }

            componentDidMount() {
                this.listen(target, 'click', () => this.setState({value: ++clicks}), capture)
                this.onCleanup(() => cleanups++)
            }
        }

        function clickBatch() {
            for (let i = 0; i < clicksPerBatch; i++) {
                target.dispatchEvent(new Event('click'))
            }
        }

        const button = new Button().buildWith().buildWith()
        clickBatch()
        button.unmount()
        button.unmount()
        target.dispatchEvent(new Event('click'))
        assert.equal(clicks, clicksPerBatch)
        assert.equal(cleanups, 1)
        button.buildWith()
        await Promise.resolve()
        assert.equal(builds, 3)
        clickBatch()
        await Promise.resolve()
        assert.equal(clicks, 2 * clicksPerBatch)
        assert.equal(builds, 4)
    })
}

for (const {capture, failures} of cartesian({
    capture: [undefined, true],
    failures: [1, 2],
})) {
    test(`a failed mount releases partially bound events and allows retry [capture=${capture}, failures=${failures}]`, () => {
        const target = new EventTarget()
        let attempts = 0
        let handled = 0
        class Retry extends GenComponent {
            componentDidMount() {
                this.listen(target, 'click', () => handled++, capture)
                if (attempts++ < failures) {
                    throw new Error('missing root')
                }
            }
        }

        const item = new Retry()
        for (let i = 0; i < failures; i++) {
            assert.throws(() => item.buildWith(), /missing root/)
            target.dispatchEvent(new Event('click'))
            assert.equal(handled, 0)
        }

        item.buildWith()
        target.dispatchEvent(new Event('click'))
        assert.equal(handled, 1)
    })
}

for (const {removals, pending} of cartesian({
    removals: [1, 2],
    pending: [false, true],
})) {
    test(`a component removed during its first render never sets up events [removals=${removals}, pending=${pending}]`, async () => {
        let setups = 0
        class Optional extends GenComponent {
            render(visible) {
                if (!visible) {
                    if (pending) {
                        this.forceUpdate(() => assert.fail('removed mount'))
                    }

                    this.unmount()
                }
            }

            componentDidMount() {
                setups++
            }
        }

        const item = new Optional()
        for (let i = 0; i < removals; i++) {
            item.buildWith(false)
            assert.equal(setups, 0)
        }

        item.buildWith(true)
        assert.equal(setups, 1)
        await Promise.resolve()
        assert.equal(setups, 1)
    })
}

for (const {initialStep, nextStep} of cartesian({
    initialStep: [2, 0],
    nextStep: [3, -1],
})) {
    test(`lifecycle hooks see the last rendered props and state across batched updates [initialStep=${initialStep}, nextStep=${nextStep}]`, async () => {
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

        const counter = new Counter().buildWith(initialStep)
        counter.setState(({count}, step) => ({count: count + step}))
        counter.buildWith(nextStep)
        counter.setState(({count}, step) => ({count: count + step}))
        await Promise.resolve()
        counter.unmount()
        counter.unmount()
        assert.deepEqual(events, [
            ['render', initialStep, 0], ['mount', initialStep],
            ['render', nextStep, 2 * nextStep], ['update', initialStep, 0],
            ['render', nextStep, 3 * nextStep], ['update', nextStep, 2 * nextStep],
            ['unmount', nextStep],
        ])
    })
}

for (const {invalid, functional} of cartesian({
    invalid: ['', null],
    functional: [false, true],
})) {
    test(`a rejected props update preserves queued state and the last successful render [invalid=${JSON.stringify(invalid)}, functional=${functional}]`, async () => {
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
        const count = functional ? 'Total'.length : 1
        label.setState(functional ? (_, name) => ({count: name?.length}) : {count: 1})
        assert.throws(() => label.buildWith(invalid), /missing label/)
        assert.equal(label.props, 'Total')
        await Promise.resolve()
        assert.deepEqual(renders, [['Total', undefined], ['Total', count]])
        assert.deepEqual(updates, [['Total', undefined, 'Total', count]])
    })
}

for (const {cleanups, forced} of cartesian({
    cleanups: [1, 2],
    forced: [false, true],
})) {
    test(`a throwing unmount hook still releases listeners and cancels queued work [cleanups=${cleanups}, forced=${forced}]`, async () => {
        const events = []
        const item = new GenComponent()
        item.render = name => events.push(name)
        item.componentWillUnmount = () => {
            item.unmount()
            throw new Error('cleanup failed')
        }

        item.buildWith('first')
        const target = new EventTarget()
        item.listen(target, 'click', () => events.push('stale listener'))
        for (let i = 0; i < cleanups; i++) {
            item.onCleanup(() => events.push('released'))
        }

        item.setState({queued: true})
        if (forced) {
            item.forceUpdate(() => assert.fail('stale force update'))
        }

        assert.throws(() => item.unmount(), /cleanup failed/)
        target.dispatchEvent(new Event('click'))
        item.buildWith('next')
        await Promise.resolve()
        assert.deepEqual(events, ['first', ...Array(cleanups).fill('released'), 'next'])
    })
}

for (const {pending, nestedRemount} of cartesian({
    pending: [false, true],
    nestedRemount: [false, true],
})) {
    test(`removing a component during an update skips the update hook [pending=${pending}, nestedRemount=${nestedRemount}]`, async () => {
        const events = []
        const item = new GenComponent()
        item.render = visible => {
            if (!visible) {
                item.unmount()
                if (nestedRemount) {
                    item.buildWith(true)
                }
            }
        }

        item.componentDidMount = () => events.push('mounted')
        item.componentDidUpdate = () => assert.fail('detached update')
        item.componentWillUnmount = () => events.push('unmounted')
        item.buildWith(true)
        if (pending) {
            item.setState({value: 1}, () => assert.fail('detached callback'))
        }

        item.buildWith(false)
        if (!nestedRemount) {
            item.buildWith(true)
        }

        assert.deepEqual(events, ['mounted', 'unmounted', 'mounted'])
        await Promise.resolve()
        assert.deepEqual(events, ['mounted', 'unmounted', 'mounted'])
    })
}

for (const {first, next} of cartesian({
    first: [1, 0],
    next: [2, -1],
})) {
    test(`state queued during an update renders in the next batch [first=${first}, next=${next}]`, async () => {
        const renders = []
        const view = new GenComponent()
        view.render = () => renders.push(view.state.value)
        view.componentDidUpdate = () => {
            if (view.state.value === first) {
                view.setState({value: next})
            }
        }

        view.buildWith()
        view.setState({value: first})
        await Promise.resolve()
        assert.deepEqual(renders, [undefined, first])
        await Promise.resolve()
        assert.deepEqual(renders, [undefined, first, next])
    })
}

for (const {hidden, countOnHide} of cartesian({
    hidden: ['hidden', null],
    countOnHide: [1, -1],
})) {
    test(`skipped updates commit new props and state without repainting [hidden=${hidden}, countOnHide=${countOnHide}]`, async () => {
        const events = []
        class Label extends GenComponent {
            state = {count: 0}

            shouldComponentUpdate(label, state) {
                events.push(['check', this.props, this.state.count, label, state.count])
                return label === 'visible'
            }

            render(label) {
                events.push(['render', label, this.state.count])
            }

            componentDidUpdate(label, state) {
                events.push(['update', label, state.count])
            }
        }

        const label = new Label().buildWith('initial')
        label.setState({count: countOnHide}, function () {
            events.push(['commit', this.props, this.state.count])
        })

        label.buildWith(hidden)
        label.setState(({count}) => ({count: count + 1}))
        await Promise.resolve()
        label.buildWith('visible')
        assert.deepEqual(events, [
            ['render', 'initial', 0],
            ['check', 'initial', 0, hidden, countOnHide],
            ['commit', hidden, countOnHide],
            ['check', hidden, countOnHide, hidden, countOnHide + 1],
            ['check', hidden, countOnHide + 1, 'visible', countOnHide + 1],
            ['render', 'visible', countOnHide + 1],
            ['update', hidden, countOnHide + 1],
        ])
    })
}

for (const {last, explicit} of cartesian({
    last: [2, 0],
    explicit: [false, true],
})) {
    test(`forced updates bypass the predicate once and callbacks follow each commit in order [last=${last}, explicit=${explicit}]`, async () => {
        const events = []
        const item = new GenComponent().buildWith()
        item.shouldComponentUpdate = () => false
        item.render = () => events.push('render')
        item.componentDidUpdate = () => events.push('updated')
        item.setState({n: 1}, () => {
            events.push('first')
            item.setState({n: 3}, () => events.push('next batch'))
        })

        item.forceUpdate(() => events.push('forced'))
        item.setState({n: last}, () => events.push('last ' + item.state.n))
        item.forceUpdate()
        assert.deepEqual(events, [])
        if (explicit) {
            item.buildWith()
        } else {
            await Promise.resolve()
        }

        assert.deepEqual(events, ['render', 'updated', 'first', 'forced', 'last ' + last])
        await Promise.resolve()
        assert.deepEqual(events, ['render', 'updated', 'first', 'forced', 'last ' + last, 'next batch'])
    })
}

for (const {invalid, repaint} of cartesian({
    invalid: ['', null],
    repaint: [true, false],
})) {
    test(`a failed update check restores current state and retries the queued callbacks with committed props [invalid=${JSON.stringify(invalid)}, repaint=${repaint}]`, async () => {
        const item = new GenComponent().buildWith('saved')
        const commits = []
        const renders = []
        item.render = label => renders.push(label)
        item.shouldComponentUpdate = label => {
            if (!label) {
                throw new Error('invalid label')
            }

            return repaint
        }

        item.setState({n: 42}, () => commits.push([item.props, item.state.n]))
        assert.throws(() => item.buildWith(invalid), /invalid label/)
        assert.equal(item.state.n, undefined)
        assert.equal(item.props, 'saved')
        assert.deepEqual(commits, [])
        await Promise.resolve()
        assert.deepEqual(commits, [['saved', 42]])
        assert.deepEqual(renders, repaint ? ['saved'] : [])
    })
}

function queueCallback(item, method, patch, callback) {
    if (method === 'forceUpdate') {
        item.forceUpdate(callback)
    } else {
        item.setState(patch, callback)
    }
}

for (const {beforeUnmount, afterCallback} of cartesian({
    beforeUnmount: ['forceUpdate', 'setState'],
    afterCallback: ['setState', 'forceUpdate'],
})) {
    test(`unmount cancels remaining callbacks across remounts [beforeUnmount=${beforeUnmount}, afterCallback=${afterCallback}]`, async () => {
        const item = new GenComponent()
        const stale = () => assert.fail('stale callback')
        item.forceUpdate(stale)
        item.buildWith()
        queueCallback(item, beforeUnmount, {stale: true}, stale)
        item.unmount()
        item.buildWith()
        let remounts = 0
        item.setState({n: 1}, () => {
            remounts++
            item.unmount()
            item.buildWith()
        })

        queueCallback(item, afterCallback, {n: 2}, stale)
        await Promise.resolve()
        assert.equal(remounts, 1)
        assert.equal(item.state.stale, undefined)
    })
}

for (const {throwing, later} of cartesian({
    throwing: ['setState', 'forceUpdate'],
    later: ['setState', 'forceUpdate'],
})) {
    test(`a throwing callback does not block later callbacks or replay on the next render [throwing=${throwing}, later=${later}]`, async () => {
        const item = new GenComponent().buildWith()
        const events = []
        queueCallback(item, throwing, {n: 1}, () => {
            throw new Error('failed callback')
        })

        queueCallback(item, later, {n: 2}, () => events.push(item.props))
        assert.throws(() => item.buildWith('current'), /failed callback/)
        item.buildWith('next')
        await Promise.resolve()
        assert.deepEqual(events, ['current'])
    })
}

for (const {first, newer} of cartesian({
    first: ['setState', 'forceUpdate'],
    newer: ['setState', 'forceUpdate'],
})) {
    test(`a rejected explicit render keeps both old and new callbacks in order for retry [first=${first}, newer=${newer}]`, async () => {
        const item = new GenComponent().buildWith('saved')
        const events = []
        item.render = name => {
            if (!name) {
                queueCallback(item, newer, {newer: true}, () => events.push('newer'))
                throw new Error('missing label')
            }

            events.push(name)
        }

        queueCallback(item, first, {first: true}, () => events.push('first'))
        assert.throws(() => item.buildWith(''), /missing label/)
        assert.deepEqual(events, [])
        await Promise.resolve()
        assert.deepEqual(events, ['saved', 'first', 'newer'])
        assert.equal(Object.hasOwn(item.state, 'first'), first === 'setState')
        assert.equal(Object.hasOwn(item.state, 'newer'), newer === 'setState')
    })
}

for (const {functional, repaint} of cartesian({
    functional: [false, true],
    repaint: [true, false],
})) {
    test(`an update requested by a guard sees the next committed state [functional=${functional}, repaint=${repaint}]`, async () => {
        const item = new GenComponent().buildWith()
        let calls = 0
        const renders = []
        item.render = () => renders.push(item.state)
        item.shouldComponentUpdate = (_, next) => {
            if (++calls < 5 && !next.done) {
                item.setState(functional ? ({ready}) => ({done: ready}) : {done: true})
            }

            return repaint
        }

        item.setState({ready: true})
        await Promise.resolve()
        await Promise.resolve()
        assert.deepEqual(item.state, {ready: true, done: true})
        assert.equal(calls, 2)
        assert.deepEqual(renders, repaint ? [{ready: true}, {ready: true, done: true}] : [])
    })
}

for (const {functional, patch} of cartesian({
    functional: [false, true],
    patch: [{}, null],
})) {
    test(`state callbacks and default rendering with functional=${functional} and patch=${JSON.stringify(patch)}`, async () => {
        const events = []
        const item = new GenComponent().buildWith()
        const previous = item.state
        item.render = () => events.push('render')
        item.setState(functional ? () => patch : patch, () => events.push('callback'))
        await Promise.resolve()
        const skipped = patch === null
        assert.equal(item.state === previous, skipped)
        assert.deepEqual(events, skipped ? ['callback'] : ['render', 'callback'])
    })
}
