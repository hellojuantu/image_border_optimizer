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
    const actions = page.getByRole('group', {name: 'Actions', exact: true})
    for (const colorScheme of ['light', 'dark']) {
        await page.emulateMedia({colorScheme})
        await page.locator(`html[data-theme="${colorScheme}"]`).waitFor({state: 'attached'})
        const boxes = await actions.locator('button').evaluateAll(nodes => nodes.map(node => {
            const {width, height, top} = node.getBoundingClientRect()
            return [width, height, top, node.innerText, node.querySelectorAll('svg').length]
        }))

        assert.equal(boxes.length, 4)
        for (const box of boxes) {
            assert.deepEqual(box, [32, 32, boxes[0][2], '', 1], colorScheme)
        }
    }

    await button('Group').click()
    assert.deepEqual(await labels.allInnerTexts(), ['Diamond', 'Rectangle', 'Ellipse'])
    for (const colorScheme of ['light', 'dark']) {
        await page.emulateMedia({colorScheme})
        await page.locator(`html[data-theme="${colorScheme}"]`).waitFor({state: 'attached'})
        const rows = await page.locator('.layer-row').evaluateAll(nodes => nodes.map(node => {
            const style = getComputedStyle(node)
            return {
                stripe: style.borderLeftWidth,
                radius: style.borderRadius,
                grip: node.querySelector('.layer-handle').getBoundingClientRect().left,
                label: node.querySelector('.layer-label').getBoundingClientRect().left,
            }
        }))

        assert.equal(rows[0].stripe, '0px', colorScheme)
        assert.deepEqual(rows[0], rows[2], colorScheme)
        assert.deepEqual(rows[1], rows[2], colorScheme)
    }

    await button('Undo').click()
    assert.deepEqual(await labels.allInnerTexts(), original)
})

test('locking a single layer hides its grip without moving its name or the canvas grip', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [340, 160], [460, 270])
    const label = page.locator('.layer-label')
    const grip = page.locator('.layer-row > i')
    const canvasGrip = page.locator('.image-handle')
    const left = async locator => (await locator.boundingBox()).x
    const nameX = await left(label)
    const gripX = await left(canvasGrip)
    assert.equal(await left(grip), gripX)
    await label.hover()
    await page.getByRole('button', {name: 'Lock layer'}).click()
    assert.ok(await grip.isHidden())
    assert.equal(await left(label), nameX)
    assert.equal(await left(canvasGrip), gripX)
    await page.getByRole('button', {name: 'Unlock layer'}).click()
    assert.ok(await grip.isVisible())
    assert.equal(await left(grip), gripX)
    assert.equal(await left(label), nameX)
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
        const split = await page.locator('.paint .color-trigger').first().evaluate(node => getComputedStyle(node, '::after').borderLeft)
        assert.equal(split, divider)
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

test('style headings never activate the controls they describe', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [350, 170], [520, 330])
    const inspector = page.locator('.gen-attribute')
    const dashed = inspector.getByRole('button', {name: 'Dashed'})
    const width = inspector.getByRole('button', {name: '4 px'})
    await dashed.click()
    await width.click()
    for (const title of ['Stroke style', 'Stroke', 'Background', 'Stroke width', 'Edges', 'Opacity']) {
        await inspector.getByText(title, {exact: true}).click()
        assert.equal(await dashed.getAttribute('aria-pressed'), 'true', title)
        assert.equal(await width.getAttribute('aria-pressed'), 'true', title)
        assert.ok(await page.getByRole('dialog', {name: 'Custom color'}).isHidden(), title)
        assert.ok(await inspector.locator('input:focus').isHidden(), title)
    }
})

test('the Route heading leaves the arrow unchanged and its options match layer and zoom commands', async t => {
    const page = await editor(t)
    await page.keyboard.press('a')
    await drag(page, [350, 170], [520, 330])
    const route = page.getByRole('combobox', {name: 'Route'})
    await route.click()
    await page.getByRole('option', {name: 'Elbow'}).click()
    await page.getByText('Route', {exact: true}).click()
    assert.equal(await route.getAttribute('aria-expanded'), 'false')
    assert.equal(await route.innerText(), 'Elbow')

    const checkRows = async rows => {
        const first = await rows.first().boundingBox()
        const next = await rows.nth(1).boundingBox()
        assert.deepEqual([first.height, next.height, next.y - first.y - first.height], [32, 32, 2], String(rows))
        await page.keyboard.press('Escape')
    }

    await route.click()
    await checkRows(page.getByRole('option'))
    await page.locator('.layer-label').click({button: 'right'})
    await checkRows(page.getByRole('menuitem'))
    await page.locator('[data-zoom-menu]').click()
    await checkRows(page.locator('#zoom-options button'))
})

test('the opacity value lines up with its heading and the slider stays inside the panel gutters', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [320, 160], [460, 230])
    for (const width of [1240, 701, 390, 320]) {
        await page.setViewportSize({width, height: 568})
        if (width <= 700 && await page.locator('.attr-container').isHidden()) {
            await page.getByRole('button', {name: 'Properties', exact: true}).click()
        }

        const box = await page.getByRole('slider', {name: 'Opacity'}).evaluate(input => {
            const bounds = input.getBoundingClientRect()
            const row = input.closest('.property-row')
            const heading = row.firstElementChild.getBoundingClientRect()
            const value = input.nextElementSibling.getBoundingClientRect()
            const groups = Array.from(row.parentElement.children, group => group.getBoundingClientRect())
            return {
                gaps: groups.slice(1).map((group, i) => group.top - groups[i].bottom),
                left: bounds.left - heading.left,
                right: bounds.right - value.right,
                baseline: value.bottom - heading.bottom,
                bottom: getComputedStyle(row).marginBottom,
            }
        })

        assert.deepEqual(box, {gaps: [12, 12, 12, 12, 12, 12], left: 0, right: 0, baseline: 0, bottom: '0px'}, String(width))
    }
})

test('scrolling the active color out of the inspector closes its picker', async t => {
    const page = await editor(t)
    await page.setViewportSize({width: 780, height: 520})
    await page.goto('https://editor.test/?demo=release')
    const panel = page.locator('.gen-attribute')
    const color = panel.getByRole('button', {name: 'Stroke color'})
    await color.click()
    const picker = page.getByRole('dialog', {name: 'Custom color'})
    await picker.waitFor()
    await panel.evaluate(node => node.scrollTop = node.scrollHeight)
    await picker.waitFor({state: 'hidden'})
    assert.equal(await color.getAttribute('aria-expanded'), 'false')
})
