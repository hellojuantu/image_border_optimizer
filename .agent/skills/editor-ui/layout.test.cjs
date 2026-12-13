#!/usr/bin/env node
const assert = require('node:assert/strict')
const {pathToFileURL} = require('node:url')
const {test} = require('node:test')
const {editor, drag, getBrowser} = require('../../../test-support/editor.cjs')

test('grouping nonadjacent layers keeps selection controls aligned and undo restores the stack', async t => {
    const page = await editor(t)
    for (const [key, x] of [['r', 340], ['o', 530], ['d', 720]]) {
        await page.keyboard.press(key)
        await drag(page, [x, 180], [x + 120, 260])
    }

    const labels = page.locator('.layer-label')
    const original = ['Diamond', 'Ellipse', 'Rectangle']
    await labels.last().click({modifiers: ['Shift']})
    assert.deepEqual(await labels.allInnerTexts(), original)
    const button = name => page.getByRole('button', {name, exact: true})
    const border = name => button(name).evaluate(node => getComputedStyle(node).border)
    for (const colorScheme of ['light', 'dark']) {
        await page.emulateMedia({colorScheme})
        await page.locator(`html[data-theme="${colorScheme}"]`).waitFor({state: 'attached'})
        const lock = await border('Lock')
        assert.match(lock, /^1px solid rgb\(/)
        assert.equal(await border('Delete'), lock, colorScheme)
    }

    await button('Group').click()
    assert.deepEqual(await labels.allInnerTexts(), ['Diamond', 'Rectangle', 'Ellipse'])
    await button('Undo').click()
    assert.deepEqual(await labels.allInnerTexts(), original)
})

test('the minimap keeps its desktop size on a high-density display', async t => {
    const page = await getBrowser().newPage({deviceScaleFactor: 2})
    t.after(() => page.close())
    page.setDefaultTimeout(5000)
    await page.goto(pathToFileURL('dist/index.html').href)
    await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
    await page.getByRole('button', {name: 'Minimap', exact: true}).click()
    const {width, height} = await page.locator('.minimap canvas').boundingBox()
    assert.deepEqual([width, height], [200, 140])
})

test('layer names share the row hover and stay clear of the selected row in both themes', async t => {
    const page = await editor(t)
    await page.goto('https://editor.test/?demo=release')
    const layers = page.getByRole('region', {name: 'Layers'})
    const label = name => layers.getByRole('button', {name, exact: true})
    const ready = label('Ready?')
    for (const colorScheme of ['dark', 'light']) {
        await page.emulateMedia({colorScheme})
        await page.locator(`html[data-theme="${colorScheme}"]`).waitFor({state: 'attached'})
        await ready.hover()
        const style = await ready.evaluate(button => {
            const row = button.parentElement
            const selected = row.nextElementSibling
            return {
                background: getComputedStyle(button).backgroundColor,
                hover: getComputedStyle(row).backgroundColor,
                active: getComputedStyle(selected).backgroundColor,
                gap: selected.getBoundingClientRect().top - row.getBoundingClientRect().bottom,
                title: button.title,
            }
        })

        assert.equal(style.background, 'rgba(0, 0, 0, 0)')
        assert.notEqual(style.hover, style.active)
        assert.notEqual(style.hover, style.background)
        assert.ok(style.gap >= 2)
        assert.equal(style.title, '')
    }

    const name = 'A long layer name that cannot fit in the list'
    await page.mouse.dblclick(600, 160)
    await page.locator('#id-text').fill(name)
    await page.keyboard.press('Escape')
    await label(name).hover()
    assert.equal(await label(name).getAttribute('title'), name)
})
