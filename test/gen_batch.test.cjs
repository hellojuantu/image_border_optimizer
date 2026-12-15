const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {openRuntime} = require('../test-support/runtime.cjs')

for (const {order, functional} of cartesian({
    order: ['ba', 'ab'],
    functional: [false, true],
})) {
    test(`sibling hooks see the whole commit and callback updates wait for the next batch [${order}, functional=${functional}]`, async t => {
        const page = await openRuntime(t)
        const log = await page.evaluate(async ({order, functional}) => {
            const {GenComponent, createRoot, h} = await import('/index.js')
            const host = document.querySelector('output')
            const root = createRoot(host)
            const items = {}
            const events = []
            const record = name => events.push([name, host.textContent, items.b.state.n])

            class Counter extends GenComponent {
                state = {n: 0}

                componentDidMount() {
                    items[this.props.id] = this
                }

                render() {
                    return h('span', null, this.state.n)
                }

                componentDidUpdate() {
                    record(this.props.id)
                }
            }

            root.render([h(Counter, {id: 'a'}), h(Counter, {id: 'b'})])
            const callbacks = {
                a() {
                    record('both')
                    const next = functional ? state => ({n: state.n + 1}) : {n: 2}
                    items.b.setState(next, () => record('second'))
                },
                b: () => record('first'),
            }

            for (const id of order) {
                items[id].setState({n: 1}, callbacks[id])
            }

            await Promise.resolve()
            record('between')
            await Promise.resolve()
            root.unmount()
            return events
        }, {order, functional})

        assert.deepEqual(log, [
            ['a', '11', 1], ['both', '11', 1], ['b', '11', 1], ['first', '11', 1], ['between', '11', 1],
            ['b', '12', 2], ['second', '12', 2],
        ])
    })
}

for (const {flush, repaint} of cartesian({
    flush: ['buildWith', 'microtask'],
    repaint: [true, false],
})) {
    test(`functional updaters receive the instance and incoming props with ${flush} and repaint=${repaint}`, async () => {
        const {GenComponent} = require('@inktack/gen-optimizer')
        const counter = new GenComponent().buildWith({step: 1})
        let renders = 0
        counter.render = () => renders++
        counter.shouldComponentUpdate = () => repaint
        counter.setState(function (_state, props) {
            return {receiver: this === counter, previous: this?.props?.step, next: props.step}
        })

        const explicit = flush === 'buildWith'
        if (explicit) {
            counter.buildWith({step: 2})
        }

        await Promise.resolve()
        assert.deepEqual(counter.state, {receiver: true, previous: 1, next: explicit ? 2 : 1})
        assert.equal(renders, Number(repaint))
        counter.unmount()
    })
}

for (const {keys, withCode} of cartesian({
    keys: ['ab', 'cba'],
    withCode: [false, true],
})) {
    test(`destroy during blur stops remaining key releases [${keys}, withCode=${withCode}]`, async t => {
        const page = await openRuntime(t)
        const events = await page.evaluate(async ({keys, withCode}) => {
            const {GenOptimizer, GenScene} = await import('/index.js')
            const canvas = document.querySelector('canvas')
            const engine = new GenOptimizer(canvas)
            const log = []
            await engine.runWithScene(new GenScene(engine))
            canvas.focus()
            for (const key of keys) {
                engine.registerAction(key, phase => {
                    log.push([key, phase])
                    if (phase === 'up') {
                        engine.destroy()
                    }
                })

                const code = withCode ? 'Key' + key.toUpperCase() : ''
                canvas.dispatchEvent(new KeyboardEvent('keydown', {key, code}))
            }

            canvas.blur()
            return log
        }, {keys, withCode})

        const downs = Array.from(keys, key => [key, 'down'])
        assert.deepEqual(events, [...downs, [keys[0], 'up']])
    })
}

for (const {tag, childFirst} of cartesian({
    tag: ['span', 'strong'],
    childFirst: [true, false],
})) {
    test(`a manual parent can read its own refs before passing props to a queued child [${tag}, childFirst=${childFirst}]`, async t => {
        const page = await openRuntime(t)
        const events = await page.evaluate(async ({tag, childFirst}) => {
            const {GenComponent, createRoot, h, childSlot} = await import('/index.js')
            const root = createRoot(document.querySelector('output'))
            const log = []
            class Parent extends GenComponent {
                render() {
                    root.render(h(this.state.tag ?? 'span', {ref: node => this.label = node}, this.state.label))
                }

                componentDidUpdate() {
                    this.row('key', this.label?.textContent)
                }
            }

            const parent = new Parent().buildWith()
            const child = new GenComponent()
            child.render = label => log.push([label, child.state.n])
            parent.row = childSlot(parent, () => child)
            parent.row('key', 'before')
            const updateChild = () => child.setState({n: 1})
            const updateParent = () => parent.setState({label: 'after', tag})
            if (childFirst) {
                updateChild()
                updateParent()
            } else {
                updateParent()
                updateChild()
            }

            await Promise.resolve()
            parent.unmount()
            root.unmount()
            return log
        }, {tag, childFirst})

        assert.deepEqual(events, [['before', undefined], ['after', 1]])
    })
}

for (const {stage, brokenFirst} of cartesian({
    stage: ['updater', 'render'],
    brokenFirst: [true, false],
})) {
    test(`failed scheduled jobs still report errors and flush successful updates [${stage}, brokenFirst=${brokenFirst}]`, async t => {
        const page = await openRuntime(t)
        const events = await page.evaluate(async ({stage, brokenFirst}) => {
            const {GenComponent, h} = await import('/index.js')
            const log = []
            const failure = new Promise(resolve => window.addEventListener('error', event => {
                event.preventDefault()
                log.push(event.error.message)
                resolve()
            }, {once: true}))

            const broken = new GenComponent()
            const healthy = new GenComponent()
            const order = brokenFirst ? [broken, healthy] : [healthy, broken]
            for (const component of order) {
                const isBroken = component === broken
                component.mount(document.querySelector(isBroken ? 'output' : 'button'))
            }

            healthy.render = () => h('span', null, healthy.state.n)
            healthy.componentDidUpdate = () => log.push('updated')
            const fail = () => {
                throw new Error(stage)
            }

            if (stage === 'render') {
                broken.render = fail
                broken.setState({n: 1})
            } else {
                broken.setState(fail)
            }

            healthy.setState({n: 1}, () => log.push(document.querySelector('button').textContent))
            await failure
            broken.unmount()
            healthy.unmount()
            return log
        }, {stage, brokenFirst})

        assert.deepEqual(events, ['updated', '1', stage])
    })
}

for (const {queueMiddle, nested} of cartesian({
    queueMiddle: [true, false],
    nested: [true, false],
})) {
    test(`skipping a parent still commits its queued descendants before its callback [queueMiddle=${queueMiddle}, nested=${nested}]`, async t => {
        const page = await openRuntime(t)
        const events = await page.evaluate(async ({queueMiddle, nested}) => {
            const {createRoot, h, GenComponent} = await import('/index.js')
            const host = document.querySelector('output')
            const root = createRoot(host)
            const events = []
            let parent, middle, child

            class Row extends GenComponent {
                componentDidMount() {
                    child = this
                }

                componentDidUpdate() {
                    events.push('child updated')
                }

                render() {
                    return h('span', null, this.state.value)
                }
            }

            class List extends GenComponent {
                componentDidMount() {
                    parent = this
                }

                shouldComponentUpdate() {
                    return false
                }

                render() {
                    const row = h(Row)
                    return nested ? h('section', null, h('div', null, row)) : row
                }
            }

            class Outer extends List {
                componentDidMount() {
                    middle = parent
                    parent = this
                }

                render() {
                    return h('section', null, h(List))
                }
            }

            root.render(h(Outer))
            if (queueMiddle) {
                middle.setState({active: true})
            }

            child.setState({value: 'new'}, () => events.push('child callback'))
            parent.setState({}, () => events.push('parent sees ' + host.textContent))
            await Promise.resolve()
            parent.forceUpdate(() => events.push('outer sees ' + host.textContent))
            child.setState({value: 'next'}, () => events.push('child callback'))
            await Promise.resolve()
            const failure = new Promise(resolve => window.addEventListener('error', event => {
                event.preventDefault()
                resolve(event.error.message)
            }, {once: true}))

            parent.setState({value: 'accepted'}, () => events.push(parent.state.value))
            child.setState(() => {
                throw new Error('child failed')
            })

            events.push(await failure)
            root.unmount()
            return events
        }, {queueMiddle, nested})

        assert.deepEqual(events, [
            'child updated', 'child callback', 'parent sees new',
            'child updated', 'child callback', 'outer sees next',
            'accepted', 'child failed',
        ])
    })
}
