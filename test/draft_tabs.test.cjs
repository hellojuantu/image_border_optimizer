const {test} = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const {cartesian} = require('../test-support/cartesian.cjs')
const {boardPanel, getBrowser, drag, zoomAction, editor} = require('../test-support/editor.cjs')

async function tabs(t) {
    const context = await getBrowser().newContext()
    const errors = []
    context.on('weberror', error => errors.push(error.error().message))
    t.after(async () => {
        await context.close()
        assert.deepEqual(errors, [])
    })

    context.setDefaultTimeout(5000)
    await context.route('**/*', route => {
        const url = new URL(route.request().url())
        if (url.origin !== 'https://editor.test') {
            return route.abort()
        }

        const file = url.pathname === '/' ? 'index.html' : url.pathname
        return route.fulfill({path: path.join(__dirname, '../dist', file)})
    })

    const pages = [await context.newPage(), await context.newPage()]
    for (const page of pages) {
        await page.goto('https://editor.test/')
        await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
    }

    return pages
}

async function draw(page, key) {
    await page.keyboard.press(key)
    await drag(page, [350, 180], [460, 260])
}

async function reload(page) {
    await page.reload()
    await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
    return page.locator('.canvas-objects button').allInnerTexts()
}

for (const {draft, zoom} of cartesian({
    draft: ['empty', 'saved'],
    zoom: [{before: 'Zoom in', after: 'Zoom out'}, {before: 'Zoom out', after: 'Zoom in'}],
})) {
    test(`${draft} draft retains edits when another tab uses ${zoom.before} then ${zoom.after}`, async t => {
        const [active, other] = await tabs(t)
        const initial = []
        if (draft === 'saved') {
            await draw(active, 'd')
            initial.push('Diamond')
            assert.deepEqual(await reload(active), initial)
            assert.deepEqual(await reload(other), initial)
        }

        await zoomAction(other, zoom.before)
        await draw(active, 'r')
        await zoomAction(other, zoom.after)
        assert.deepEqual(await reload(active), ['Rectangle', ...initial])
        assert.equal(await other.getByRole('alert').count(), 0)
        assert.deepEqual(await reload(other), ['Rectangle', ...initial])
        await draw(other, 'o')
        await other.keyboard.press('Control+z')
        await other.keyboard.press('Control+y')
        assert.deepEqual(await reload(other), ['Ellipse', 'Rectangle', ...initial])
    })
}

for (const {first, second} of cartesian({
    first: [{key: 'r', name: 'Rectangle'}, {key: 'o', name: 'Ellipse'}],
    second: [{key: 'd', name: 'Diamond'}, {key: 'l', name: 'Line'}],
})) {
    test(`conflicting edits warn once, keep local undo and Save board, and leave the stored draft intact [${first.name}, ${second.name}]`, async t => {
        const [active, other] = await tabs(t)
        await draw(active, first.key)
        await other.clock.install()
        await draw(other, second.key)
        await other.getByRole('alert').filter({hasText: 'Save board'}).waitFor()
        await other.keyboard.press('Control+z')
        assert.equal(await other.locator('.canvas-objects button').count(), 0)
        await other.keyboard.press('Control+y')
        assert.equal(await other.getByRole('alert').count(), 1)
        await other.clock.fastForward(15000)
        const save = other.getByRole('alert').getByRole('button', {name: 'Save board'})
        assert.ok(await save.isVisible())
        const [board] = await Promise.all([other.waitForEvent('download'), save.click()])
        const fresh = await editor(t)
        await fresh.locator('#board-upload').setInputFiles(await board.path())
        await fresh.locator('.canvas-objects button').waitFor()
        assert.deepEqual(await fresh.locator('.canvas-objects button').allInnerTexts(), [second.name])
        assert.deepEqual(await reload(other), [first.name])
    })

    test(`draft saving and grouping also work when randomUUID is unavailable [${first.name}, ${second.name}]`, async t => {
        const page = await editor(t, () => Object.defineProperty(crypto, 'randomUUID', {value: undefined}))
        await draw(page, first.key)
        await draw(page, second.key)
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        await page.keyboard.press('Control+d')
        assert.deepEqual(await reload(page), [second.name, first.name, second.name, first.name])
        assert.equal((await boardPanel(page)).layers.filter(layer => layer.groupIds.length).length, 4)
    })
}
