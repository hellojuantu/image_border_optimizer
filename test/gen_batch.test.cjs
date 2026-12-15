const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {openRuntime} = require('../test-support/runtime.cjs')

test('sibling hooks see the whole commit and callback updates wait for the next batch', async t => {
    const page = await openRuntime(t)
    const log = await page.evaluate(async () => {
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
        items.b.setState({n: 1}, () => record('first'))
        items.a.setState({n: 1}, () => {
            record('both')
            items.b.setState({n: 2}, () => record('second'))
        })

        await Promise.resolve()
        record('between')
        await Promise.resolve()
        root.unmount()
        return events
    })

    assert.deepEqual(log, [
        ['a', '11', 1], ['both', '11', 1], ['b', '11', 1], ['first', '11', 1], ['between', '11', 1],
        ['b', '12', 2], ['second', '12', 2],
    ])
})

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

test('destroy during blur stops remaining key releases', async t => {
    const page = await openRuntime(t)
    const events = await page.evaluate(async () => {
        const {GenOptimizer, GenScene} = await import('/index.js')
        const canvas = document.querySelector('canvas')
        const engine = new GenOptimizer(canvas)
        const log = []
        await engine.runWithScene(new GenScene(engine))
        canvas.focus()
        for (const key of ['a', 'b']) {
            engine.registerAction(key, phase => {
                log.push([key, phase])
                if (phase === 'up') {
                    engine.destroy()
                }
            })

            canvas.dispatchEvent(new KeyboardEvent('keydown', {key}))
        }

        canvas.blur()
        return log
    })

    assert.deepEqual(events, [['a', 'down'], ['b', 'down'], ['a', 'up']])
})

test('a manual parent can read its own refs before passing props to a queued child', async t => {
    const page = await openRuntime(t)
    const events = await page.evaluate(async () => {
        const {GenComponent, createRoot, h, childSlot} = await import('/index.js')
        const root = createRoot(document.querySelector('output'))
        const log = []
        class Parent extends GenComponent {
            render() {
                root.render(h('span', {ref: node => this.label = node}, this.state.label))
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
        child.setState({n: 1})
        parent.setState({label: 'after'})
        await Promise.resolve()
        parent.unmount()
        root.unmount()
        return log
    })

    assert.deepEqual(events, [['before', undefined], ['after', 1]])
})

test('failed scheduled jobs still report errors and flush successful updates', async t => {
    const page = await openRuntime(t)
    const events = await page.evaluate(async () => {
        const {GenComponent, h} = await import('/index.js')
        const log = []
        const failure = new Promise(resolve => window.addEventListener('error', event => {
            event.preventDefault()
            log.push(event.error.message)
            resolve()
        }, {once: true}))

        const broken = new GenComponent().mount(document.querySelector('output'))
        const healthy = new GenComponent().mount(document.querySelector('button'))
        healthy.render = () => h('span', null, healthy.state.n)
        healthy.componentDidUpdate = () => log.push('updated')
        broken.setState(() => {
            throw new Error('updater')
        })

        healthy.setState({n: 1}, () => log.push(document.querySelector('button').textContent))
        await failure
        broken.unmount()
        healthy.unmount()
        return log
    })

    assert.deepEqual(events, ['updated', '1', 'updater'])
})

test('skipping a parent still commits its queued descendants before its callback', async t => {
    const page = await openRuntime(t)
    const events = await page.evaluate(async () => {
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
                return h('section', null, h('div', null, h(Row)))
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
        middle.setState({active: true})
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
    })

    assert.deepEqual(events, [
        'child updated', 'child callback', 'parent sees new',
        'child updated', 'child callback', 'outer sees next',
        'accepted', 'child failed',
    ])
})
