const {test} = require('node:test')
const assert = require('node:assert/strict')
const {editor, command} = require('../test-support/editor.cjs')
const {cartesian} = require('../test-support/cartesian.cjs')

async function openLink(page) {
    await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
    await page.getByRole('button', {name: 'Add link', exact: true}).click()
}

for (const {entry, cached} of cartesian({
    entry: ['Settings', 'Keyboard shortcuts', '?', 'Add link'],
    cached: [true, false],
})) {
    test(`dialogs follow the owning editor lifetime [${entry}, cached=${cached}]`, async t => {
        const page = await editor(t)
        if (entry === 'Add link') {
            await openLink(page)
        } else if (entry === '?') {
            await page.keyboard.press('?')
        } else {
            await command(page, entry)
        }

        const dialog = page.locator('dialog[open]')
        await dialog.waitFor()
        const hide = persisted => page.evaluate(persisted => {
            window.dispatchEvent(new PageTransitionEvent('pagehide', {persisted}))
        }, persisted)

        if (cached) {
            await hide(true)
            assert.equal(await dialog.count(), 1)
        }

        await hide(false)
        assert.equal(await dialog.count(), 0)
        await page.locator('dialog').waitFor({state: 'detached'})
    })
}

for (const {start, end} of cartesian({start: ['input', 'backdrop'], end: ['input', 'backdrop']})) {
    test(`a link edit closes only on a backdrop click [${start} to ${end}]`, async t => {
        const page = await editor(t)
        await openLink(page)
        const input = page.getByLabel('URL')
        await input.fill('https://example.com')
        const {x, y} = await input.boundingBox()
        const points = {input: [x + 10, y + 10], backdrop: [14, 16]}
        await page.mouse.move(...points[start])
        await page.mouse.down()
        await page.mouse.move(...points[end], {steps: 3})
        await page.mouse.up()
        const closed = start === 'backdrop' && end === 'backdrop'
        assert.equal(await page.locator('dialog[open]').count(), closed ? 0 : 1)
        if (!closed) {
            assert.equal(await input.inputValue(), 'https://example.com')
        }
    })
}

for (const {control, key} of cartesian({control: ['board-color', 'board-grid'], key: ['ArrowUp', 'ArrowDown']})) {
    test(`menu navigation starts at the edge from ${control} with ${key}`, async t => {
        const page = await editor(t)
        await page.getByRole('button', {name: 'Main menu'}).click()
        await page.locator('#' + control).press(key)
        const focused = await page.evaluate(() => document.activeElement.getAttribute('aria-label'))
        assert.equal(focused, key === 'ArrowUp' ? 'GitHub' : 'Paste image')
    })
}
