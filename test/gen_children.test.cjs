const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {childSlot, GenComponent} = require('@inktack/gen-optimizer')
const {editor, setGrid} = require('../test-support/editor.cjs')

test('a parent reuses its child for the same key and releases it before replacement', async () => {
    const target = new EventTarget()
    const events = []
    class Child extends GenComponent {
        render(label) {
            events.push(label)
        }

        componentDidMount() {
            this.listen(target, 'click', () => events.push('click'))
            this.onCleanup(() => events.push('cleanup'))
        }
    }

    const parent = new GenComponent().buildWith()
    const render = childSlot(parent, () => new Child())
    const first = render(0, 'first')
    parent.buildWith()
    assert.equal(render(0, 'updated'), first)
    first.setState({pending: true})
    assert.notEqual(render(1, 'next'), first)
    target.dispatchEvent(new Event('click'))
    render(null)
    target.dispatchEvent(new Event('click'))
    await Promise.resolve()
    assert.deepEqual(events, ['first', 'updated', 'cleanup', 'next', 'click', 'cleanup'])
})

test('a failed parent mount releases its child before a retry', () => {
    const parent = new GenComponent()
    const children = []
    parent.componentDidMount = () => {
        const render = childSlot(parent, () => new GenComponent())
        children.push(render('status'))
        if (children.length === 1) {
            throw new Error('missing root')
        }
    }

    assert.throws(() => parent.buildWith(), /missing root/)
    assert.ok(children[0].signal.aborted)
    parent.buildWith()
    assert.ok(!children[1].signal.aborted)
    parent.unmount()
    assert.ok(children[1].signal.aborted)
})

test('teardown cancels a child render and stale callbacks cannot repopulate a remounted parent', async () => {
    const parent = new GenComponent().buildWith()
    const events = []
    const render = childSlot(parent, key => {
        const child = new GenComponent()
        child.render = () => events.push(key)
        child.componentDidMount = () => child.onCleanup(() => events.push('cleanup'))
        return child
    })

    render('active').setState({pending: true})
    parent.unmount()
    parent.buildWith()
    render('stale')
    await Promise.resolve()
    assert.deepEqual(events, ['active', 'cleanup'])
})

test('board settings survive image insertion and disappear on teardown', async t => {
    const page = await editor(t)
    const grid = page.locator('#board-grid')
    await setGrid(page, 'Dots')
    await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
    await page.locator('.canvas-objects button').waitFor()
    assert.equal(await grid.getAttribute('aria-checked'), 'true')
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
    assert.equal(await grid.count(), 0)
})

test('a child factory cannot mount after removing its parent', () => {
    const parent = new GenComponent().buildWith()
    const child = new GenComponent()
    child.render = () => assert.fail('orphan render')
    const render = childSlot(parent, () => {
        parent.unmount()
        return child
    })

    assert.equal(render('first'), undefined)
    assert.ok(child.signal.aborted)
})

test('a newer child requested during cleanup keeps its own props', () => {
    const parent = new GenComponent().buildWith()
    const events = []
    const render = childSlot(parent, key => {
        const child = new GenComponent()
        child.render = label => events.push([key, label])
        return child
    })

    render('first', 'initial').onCleanup(() => render('nested', 'latest'))
    render('other', 'stale')
    assert.deepEqual(events, [['first', 'initial'], ['nested', 'latest']])
    parent.unmount()
})

test('a child queued first renders once with the new parent props', async () => {
    const renders = []
    const parent = new GenComponent()
    const child = new GenComponent()
    child.render = label => renders.push([label, child.state.value])
    parent.componentDidMount = () => {
        parent.show = childSlot(parent, () => child)
        parent.show('row', 'before')
    }

    parent.componentDidUpdate = () => parent.show('row', parent.state.label)
    parent.buildWith()
    child.setState({value: 1})
    parent.setState({label: 'after'})
    await Promise.resolve()
    assert.deepEqual(renders, [['before', undefined], ['after', 1]])
})

test('a parent can remove a queued child without committing a stale update', async () => {
    const parent = new GenComponent().buildWith()
    const show = childSlot(parent, () => new GenComponent())
    const child = show('row')
    let updates = 0
    child.componentDidUpdate = () => updates++
    parent.render = () => show(null)
    child.setState({value: 1})
    parent.setState({visible: false})
    await Promise.resolve()
    assert.equal(updates, 0)
    assert.ok(child.signal.aborted)
})

test('a child removed before commit never executes its updater', async () => {
    const parent = new GenComponent().buildWith()
    const slot = childSlot(parent, () => new GenComponent())
    const child = slot('first')
    let calls = 0
    child.setState(() => ({count: ++calls}))
    slot(null)
    await Promise.resolve()
    assert.equal(calls, 0)
})

test('a reentrant child render cannot register two mount handlers', () => {
    const parent = new GenComponent().buildWith()
    const child = new GenComponent()
    const slot = childSlot(parent, () => child)
    let mounts = 0
    child.componentDidMount = () => mounts++
    child.render = value => {
        if (value === 'outer') {
            slot(1, 'nested')
        }
    }

    assert.throws(() => slot(1, 'outer'), /already rendering/)
    slot(1, 'retry')
    assert.equal(child.props, 'retry')
    assert.equal(mounts, 1)
})

for (const {hook, failing} of cartesian({
    hook: ['componentWillUnmount', 'onCleanup'],
    failing: ['first', 'second'],
})) {
    test(`a failed ${hook} on the ${failing} child is reported after releasing sibling slots`, () => {
        const parent = new GenComponent().buildWith()
        const first = childSlot(parent, () => new GenComponent())('one')
        const second = childSlot(parent, () => new GenComponent())('two')
        const fail = () => {
            throw new Error('child cleanup failed')
        }

        const firstFails = failing === 'first'
        const child = firstFails ? first : second
        if (hook === 'componentWillUnmount') {
            child.componentWillUnmount = fail
        } else {
            child.onCleanup(fail)
        }

        assert.throws(() => parent.unmount(), /child cleanup failed/)
        assert.ok(first.signal.aborted)
        assert.ok(second.signal.aborted)
    })
}
