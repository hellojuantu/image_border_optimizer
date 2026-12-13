#!/usr/bin/env node
const assert = require('node:assert/strict')
const {pathToFileURL} = require('node:url')
const {test} = require('node:test')
const {editor, drag, command, getBrowser} = require('../../../test-support/editor.cjs')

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

test('canvas and layer rows share spacing, typography, handles and hover colors', async t => {
    const page = await editor(t)
    await command(page, 'New canvas')
    for (const [key, x] of [['r', 320], ['d', 560]]) {
        await page.keyboard.press(key)
        await drag(page, [x, 160], [x + 120, 260])
    }

    await page.keyboard.press('Escape')
    const metrics = async (rows, name) => {
        await rows.first().hover()
        return rows.first().evaluate((row, name) => {
            const next = row.nextElementSibling
            const style = getComputedStyle(row.querySelector(name))
            const box = row.getBoundingClientRect()
            return {
                height: box.height,
                gap: next.getBoundingClientRect().top - box.bottom,
                radius: getComputedStyle(row).borderRadius,
                font: [style.fontSize, style.fontWeight],
                grip: row.querySelector('i').getBoundingClientRect().left,
                hover: getComputedStyle(row).backgroundColor,
            }
        }, name)
    }

    for (const colorScheme of ['light', 'dark']) {
        await page.emulateMedia({colorScheme})
        await page.locator(`html[data-theme="${colorScheme}"]`).waitFor({state: 'attached'})
        const canvases = await metrics(page.locator('.image-block'), '.image-name')
        const layers = await metrics(page.locator('.layer-row'), '.layer-label')
        assert.ok(canvases.gap >= 2)
        assert.deepEqual(canvases, layers)
    }
})

test('menu, toolbar, sidebar, inspector and dialog use the same section divider', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [340, 160], [460, 270])
    const line = selector => page.locator(selector).first().evaluate(node => getComputedStyle(node).borderTop)
    for (const colorScheme of ['light', 'dark']) {
        await page.emulateMedia({colorScheme})
        await page.locator(`html[data-theme="${colorScheme}"]`).waitFor({state: 'attached'})
        await page.getByRole('button', {name: 'Main menu'}).click()
        const divider = await line('.file-menu hr')
        assert.match(divider, /^1px solid rgb\(/)
        await page.keyboard.press('Escape')
        assert.equal(await line('.layers'), divider)
        assert.equal(await line('.transform-toggle'), divider)
        const toolbar = await page.locator('.tools > span').first().evaluate(node => getComputedStyle(node).backgroundColor)
        assert.equal(divider, '1px solid ' + toolbar)
        await page.getByRole('button', {name: 'Export', exact: true}).click()
        assert.equal(await line('.export-image .actions'), divider)
        await page.keyboard.press('Escape')
    }
})

test('menu commands keep a gap and keyboard navigation distinguishes focus from selection', async t => {
    const page = await editor(t)
    const menu = page.getByRole('button', {name: 'Main menu'})
    const button = name => page.getByRole('button', {name, exact: true})
    const color = button => button.evaluate(node => getComputedStyle(node).backgroundColor)
    for (const colorScheme of ['light', 'dark']) {
        await page.emulateMedia({colorScheme})
        await page.locator(`html[data-theme="${colorScheme}"]`).waitFor({state: 'attached'})
        await menu.press('ArrowUp')
        const save = await button('Save board').boundingBox()
        const exportImage = await button('Export image').boundingBox()
        assert.equal(exportImage.y - save.y - save.height, 2)
        await page.keyboard.press('Shift+Tab')
        assert.ok(await page.locator('#board-grid:focus-visible').isVisible())
        assert.equal(await page.locator('label[for=board-grid]').evaluate(node => getComputedStyle(node).textDecorationLine), 'underline')
        await page.keyboard.press('Escape')
        await button('Export').click()
        const selected = await color(button('PNG'))
        await button('PNG').hover()
        assert.equal(await color(button('PNG')), selected)
        await button('PNG').press('Tab')
        assert.ok(await button('SVG').evaluate(node => node.matches(':focus-visible')))
        assert.notEqual(await color(button('SVG')), selected)
        await page.keyboard.press('Escape')
    }
})
