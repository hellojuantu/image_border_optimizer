const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {childSlot, GenComponent} = require('@inktack/gen-optimizer')
const {editor, setGrid} = require('../test-support/editor.cjs')

function queueRender(child, update) {
    if (update === 'setState') {
        child.setState({pending: true})
    } else {
        child.forceUpdate()
    }
}

for (const {key, update} of cartesian({
    key: [0, NaN],
    update: ['setState', 'forceUpdate'],
})) {
    test(`a parent reuses its child for the same key and releases it before replacement [${key}, ${update}]`, async () => {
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
        const first = render(key, 'first')
        parent.buildWith()
        assert.equal(render(key, 'updated'), first)
        queueRender(first, update)
        assert.notEqual(render(1, 'next'), first)
        target.dispatchEvent(new Event('click'))
        render(null)
        target.dispatchEvent(new Event('click'))
        await Promise.resolve()
        assert.deepEqual(events, ['first', 'updated', 'cleanup', 'next', 'click', 'cleanup'])
    })
}

for (const {phase, slots} of cartesian({
    phase: ['componentDidMount', 'render'],
    slots: [1, 2],
})) {
    test(`a failed parent mount releases its child before a retry [${phase}, ${slots}]`, () => {
        const parent = new GenComponent()
        const attempts = []
        parent[phase] = () => {
            const children = []
            attempts.push(children)
            for (let i = 0; i < slots; i++) {
                const render = childSlot(parent, () => new GenComponent())
                children.push(render('status'))
            }

            if (attempts.length === 1) {
                throw new Error('missing root')
            }
        }

        assert.throws(() => parent.buildWith(), /missing root/)
        assert.equal(attempts[0].length, slots)
        assert.ok(attempts[0].every(child => child.signal.aborted))
        parent.buildWith()
        assert.equal(attempts[1].length, slots)
        assert.ok(attempts[1].every(child => !child.signal.aborted))
        parent.unmount()
        assert.ok(attempts[1].every(child => child.signal.aborted))
    })
}

for (const {occupied, update} of cartesian({
    occupied: [false, true],
    update: ['setState', 'forceUpdate'],
})) {
    test(`teardown cancels a child render and stale callbacks cannot repopulate a remounted parent [occupied=${occupied}, ${update}]`, async () => {
        const parent = new GenComponent().buildWith()
        const events = []
        function create(key) {
            const child = new GenComponent()
            child.render = () => events.push(key)
            child.componentDidMount = () => child.onCleanup(() => events.push('cleanup'))
            return child
        }

        const render = childSlot(parent, create)
        queueRender(render('active'), update)
        parent.unmount()
        parent.buildWith()
        const expected = ['active', 'cleanup']
        if (occupied) {
            childSlot(parent, create)('fresh')
            expected.push('fresh')
        }

        render('stale')
        await Promise.resolve()
        assert.deepEqual(events, expected)
    })
}

for (const {setting, images} of cartesian({
    setting: ['Dots', 'None'],
    images: [1, 2],
})) {
    test(`board settings survive image insertion and disappear on teardown [${setting}, ${images}]`, async t => {
        const page = await editor(t)
        const grid = page.locator('#board-grid')
        await setGrid(page, setting)
        for (let i = 0; i < images; i++) {
            await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
            await page.locator('.canvas-objects button').nth(i).waitFor()
        }

        assert.equal(await grid.getAttribute('aria-checked'), String(setting === 'Dots'))
        await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
        assert.equal(await grid.count(), 0)
    })
}

for (const {remount, mountedChild} of cartesian({
    remount: [false, true],
    mountedChild: [false, true],
})) {
    test(`a child factory cannot mount after removing its parent [remount=${remount}, mountedChild=${mountedChild}]`, () => {
        const parent = new GenComponent().buildWith()
        const child = new GenComponent()
        if (mountedChild) {
            child.buildWith()
        }

        child.render = () => assert.fail('orphan render')
        const render = childSlot(parent, () => {
            parent.unmount()
            if (remount) {
                parent.buildWith()
            }

            return child
        })

        assert.equal(render('first'), undefined)
        assert.ok(child.signal.aborted)
        assert.equal(parent.signal.aborted, !remount)
    })
}

for (const {hook, nestedKey} of cartesian({
    hook: ['onCleanup', 'componentWillUnmount'],
    nestedKey: ['nested', 'other'],
})) {
    test(`a newer child requested during cleanup keeps its own props [${hook}, ${nestedKey}]`, () => {
        const parent = new GenComponent().buildWith()
        const events = []
        const render = childSlot(parent, key => {
            const child = new GenComponent()
            child.render = label => events.push([key, label])
            return child
        })

        const first = render('first', 'initial')
        const replace = () => render(nestedKey, 'latest')
        if (hook === 'onCleanup') {
            first.onCleanup(replace)
        } else {
            first.componentWillUnmount = replace
        }

        render('other', 'stale')
        assert.deepEqual(events, [['first', 'initial'], [nestedKey, 'latest']])
        parent.unmount()
    })
}

for (const {label, update} of cartesian({
    label: ['after', ''],
    update: ['object', 'functional'],
})) {
    test(`a child queued first renders once with the new parent props ["${label}", ${update}]`, async () => {
        const renders = []
        const parent = new GenComponent()
        const child = new GenComponent()
        child.render = props => renders.push([props, child.state.value])
        parent.componentDidMount = () => {
            parent.show = childSlot(parent, () => child)
            parent.show('row', 'before')
        }

        parent.componentDidUpdate = () => parent.show('row', parent.state.label)
        parent.buildWith()
        const functional = update === 'functional'
        if (functional) {
            child.setState((_state, props) => ({value: props.length}))
        } else {
            child.setState({value: 1})
        }

        parent.setState({label})
        await Promise.resolve()
        const expected = functional ? label.length : 1
        assert.deepEqual(renders, [['before', undefined], [label, expected]])
    })
}

for (const {phase, nextKey} of cartesian({
    phase: ['render', 'componentDidUpdate'],
    nextKey: [null, 'replacement'],
})) {
    test(`a parent can remove a queued child without committing a stale update [${phase}, ${nextKey}]`, async () => {
        const parent = new GenComponent().buildWith()
        const show = childSlot(parent, () => new GenComponent())
        const child = show('row')
        let updates = 0
        child.componentDidUpdate = () => updates++
        parent[phase] = () => show(nextKey)
        child.setState({value: 1})
        parent.setState({visible: false})
        await Promise.resolve()
        assert.equal(updates, 0)
        assert.ok(child.signal.aborted)
    })
}

for (const {patches, nextKey} of cartesian({
    patches: [1, 2],
    nextKey: [null, 'replacement'],
})) {
    test(`a child removed before commit never executes its updater [${patches}, ${nextKey}]`, async () => {
        const parent = new GenComponent().buildWith()
        const slot = childSlot(parent, () => new GenComponent())
        const child = slot('first')
        let calls = 0
        for (let i = 0; i < patches; i++) {
            child.setState(() => ({count: ++calls}))
        }

        slot(nextKey)
        await Promise.resolve()
        assert.equal(calls, 0)
    })
}

for (const {key, retry} of cartesian({
    key: [1, NaN],
    retry: ['same', 'replacement'],
})) {
    test(`a reentrant child render cannot register two mount handlers [${key}, ${retry}]`, () => {
        const parent = new GenComponent().buildWith()
        const child = new GenComponent()
        const slot = childSlot(parent, () => child)
        let mounts = 0
        child.componentDidMount = () => mounts++
        child.render = value => {
            if (value === 'outer') {
                slot(key, 'nested')
            }
        }

        assert.throws(() => slot(key, 'outer'), /already rendering/)
        const sameKey = retry === 'same'
        slot(sameKey ? key : 2, 'retry')
        assert.equal(child.props, 'retry')
        assert.equal(mounts, 1)
    })
}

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
