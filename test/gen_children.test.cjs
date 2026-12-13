const {test} = require('node:test')
const assert = require('node:assert/strict')
const GenComponent = require('../src/gen_optimizer/gen_component.js').default
const {childSlot} = require('../src/gen_optimizer/gen_children.js')
const {editor, command, setGrid} = require('../test-support/editor.cjs')

test('a parent reuses its child for the same key and releases it before replacement', async () => {
    const target = new EventTarget()
    const events = []
    class Child extends GenComponent {
        builder(label) {
            events.push(label)
        }

        setupEvents() {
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
    parent.setupEvents = () => {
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
        child.builder = () => events.push(key)
        child.setupEvents = () => child.onCleanup(() => events.push('cleanup'))
        return child
    })

    render('active').setState({pending: true})
    parent.unmount()
    parent.buildWith()
    render('stale')
    await Promise.resolve()
    assert.deepEqual(events, ['active', 'cleanup'])
})

test('board settings follow the active paper and disappear for images and on teardown', async t => {
    const page = await editor(t)
    const grid = page.locator('#board-grid')
    await setGrid(page, 'Dots')
    const old = await grid.elementHandle()
    await command(page, 'New canvas')
    assert.equal(await grid.getAttribute('aria-checked'), 'false')
    await old.evaluate(button => button.click())
    await page.locator('#image-upload-input').setInputFiles('test/fixtures/tile.png')
    await page.locator('.image-name').nth(2).waitFor()
    assert.equal(await grid.count(), 0)
    await page.locator('.image-name').first().click()
    assert.equal(await grid.getAttribute('aria-checked'), 'true')
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
    assert.equal(await grid.count(), 0)
})

test('a child factory cannot mount after removing its parent', () => {
    const parent = new GenComponent().buildWith()
    const child = new GenComponent()
    child.builder = () => assert.fail('orphan render')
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
        child.builder = label => events.push([key, label])
        return child
    })

    render('first', 'initial').onCleanup(() => render('nested', 'latest'))
    render('other', 'stale')
    assert.deepEqual(events, [['first', 'initial'], ['nested', 'latest']])
    parent.unmount()
})
