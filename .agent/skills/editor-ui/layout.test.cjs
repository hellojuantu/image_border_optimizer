#!/usr/bin/env node
const assert = require('node:assert/strict')
const {pathToFileURL} = require('node:url')
const {test} = require('node:test')
const {cartesian} = require('../../../test-support/cartesian.cjs')
const {editor, drag, getBrowser} = require('../../../test-support/editor.cjs')

test('the inspector uses only the right edge and gives the space back on deselection', async t => {
    const page = await editor(t)
    const inspector = page.locator('.attr-container')
    const center = page.locator('.center')
    const initial = await center.boundingBox()
    assert.ok(await inspector.isHidden())
    await page.keyboard.press('r')
    const drawing = await inspector.boundingBox()
    assert.equal(drawing.x + drawing.width, initial.width - 16)
    const available = await center.boundingBox()
    assert.equal(available.x, initial.x)
    assert.equal(available.x + available.width, drawing.x)
    await drag(page, [340, 180], [460, 260])
    const selected = await inspector.boundingBox()
    assert.equal(selected.x, drawing.x)
    assert.equal(selected.width, drawing.width)
    assert.equal(await page.getByRole('button', {name: 'Canvases and layers'}).count(), 0)
    await page.keyboard.press('Escape')
    assert.ok(await inspector.isHidden())
    assert.deepEqual(await center.boundingBox(), initial)
})

test('the menu and the stroke picker leave the right inspector clear', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [340, 180], [460, 260])
    for (const width of [1280, 701]) {
        await page.setViewportSize({width, height: 720})
        await page.getByRole('button', {name: 'Main menu'}).click()
        const menu = await page.locator('#file-menu').boundingBox()
        const panel = await page.locator('.attr-container').boundingBox()
        assert.ok(menu.x + menu.width < panel.x)
        const button = page.getByRole('button', {name: 'Stroke color', exact: true})
        await button.click()
        const picker = await page.getByRole('dialog', {name: 'Custom color'}).boundingBox()
        assert.ok(picker.x >= 8)
        assert.equal(panel.x - picker.x - picker.width, 8)
        await page.keyboard.press('Escape')
    }
})

test('grouping nonadjacent layers keeps selection controls aligned and undo restores the stack', async t => {
    const page = await editor(t)
    for (const [key, x] of [['r', 340], ['o', 530], ['d', 720]]) {
        await page.keyboard.press(key)
        await drag(page, [x, 180], [x + 120, 260])
    }

    const labels = page.locator('.canvas-objects button')
    const original = ['Diamond', 'Ellipse', 'Rectangle']
    await labels.last().press('Shift+Space')
    assert.deepEqual(await labels.allInnerTexts(), original)
    const button = name => page.getByRole('button', {name, exact: true})
    const sections = await page.locator('.selection-bar > [role=group]').evaluateAll(nodes => nodes.map(node => node.ariaLabel))
    assert.deepEqual(sections, ['Layers', 'Align', 'Actions'])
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
    assert.equal(await page.locator('.canvas-objects [aria-pressed=true]').count(), 2)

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

test('menu, toolbar, inspector and dialog use the same section divider', async t => {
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
    await page.locator('.canvas-objects button').press('Shift+F10')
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

test('the stroke picker fits beside compact properties or centers below the row on phones', async t => {
    const page = await editor(t, null, {viewport: {width: 538, height: 674}})
    await page.keyboard.press('r')
    await page.getByRole('button', {name: 'Properties', exact: true}).click()
    const trigger = page.getByLabel('Stroke color')
    await trigger.click()
    const panel = await page.locator('.attr-container').boundingBox()
    const picker = page.locator('.color-picker')
    const side = await picker.boundingBox()
    assert.ok(side.x >= 8)
    assert.equal(panel.x - side.x - side.width, 8)
    for (const colorScheme of ['light', 'dark']) {
        await page.emulateMedia({colorScheme})
        await page.locator(`html[data-theme="${colorScheme}"]`).waitFor({state: 'attached'})
        const surface = node => {
            const {borderWidth, borderRadius, backgroundColor, boxShadow} = getComputedStyle(node)
            return {borderWidth, borderRadius, backgroundColor, boxShadow}
        }

        assert.deepEqual(await picker.evaluate(surface), await page.locator('.attr-container').evaluate(surface))
    }

    await page.setViewportSize({width: 390, height: 674})
    const checkBelow = async () => {
        await page.evaluate(() => new Promise(requestAnimationFrame))
        const below = await picker.boundingBox()
        const row = await trigger.boundingBox()
        assert.ok(below.y > row.y + row.height && below.y + below.height <= 666)
        assert.ok(Math.abs(below.x + below.width / 2 - 195) < 1)
        return below.height
    }

    const initial = await checkBelow()
    await picker.getByRole('button', {name: 'Red color'}).click()
    assert.ok(await checkBelow() > initial)
})

test('keyboard focus preserves the paper shade in both themes', async t => {
    const page = await editor(t)
    await page.getByRole('button', {name: 'Main menu'}).click()
    const paper = page.locator('#board-color')
    await paper.click()
    for (const colorScheme of ['light', 'dark']) {
        await page.emulateMedia({colorScheme})
        await page.locator(`html[data-theme="${colorScheme}"]`).waitFor({state: 'attached'})
        await page.keyboard.press('b')
        await page.keyboard.press('Shift+3')
        await page.keyboard.press('ArrowLeft')
        assert.equal(await paper.getAttribute('value'), '#ffc9c9')
        const shade = page.locator('.swatch:focus-visible')
        assert.equal(await shade.evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(255, 201, 201)')
        assert.notEqual(await shade.evaluate(node => getComputedStyle(node).outlineStyle), 'none')
    }
})

test('the eyedropper reaches paper behind the welcome actions', async t => {
    const page = await editor(t)
    const link = page.getByRole('link', {name: 'Browse examples'})
    const {x, y, width, height} = await link.boundingBox()
    await page.getByRole('button', {name: 'Main menu'}).click()
    await page.locator('#board-color').click()
    await page.keyboard.press('i')
    await page.mouse.move(x + width / 2, y + height / 2)
    assert.equal(await page.locator('.eye-dropper-preview:popover-open').textContent(), '#FFFFFF')
    await page.mouse.click(x + width / 2, y + height / 2)
    assert.ok(await link.isVisible())
    assert.ok(await page.getByLabel('Hex color').isVisible())
})

test('the eyedropper samples the fill inside an active label without ending the edit', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await page.getByRole('button', {name: 'Fill Sky'}).click()
    await drag(page, [315, 165], [515, 315])
    await page.mouse.dblclick(415, 240)
    await page.keyboard.type('AB')
    const label = page.getByRole('textbox', {name: 'Shape label'})
    const {x, y, height} = await label.boundingBox()
    const color = page.getByLabel('Text color')
    await color.click()
    await page.keyboard.press('i')
    await page.mouse.move(x + 8, y + height / 2)
    assert.equal(await page.locator('.eye-dropper-preview:popover-open').textContent(), '#A5D8FF')
    await page.mouse.click(x + 8, y + height / 2)
    assert.equal(await color.getAttribute('value'), '#a5d8ff')
    assert.equal(await label.innerText(), 'AB')
})

for (const {device: [width, height, hasTouch], cancel} of cartesian({
    device: [[568, 320, true], [844, 390, true], [600, 720, false]],
    cancel: ['button', 'Escape'],
})) {
    test(`Cancel picking via ${cancel} restores view controls at ${width} × ${height}, touch=${hasTouch}`, async t => {
        const page = await editor(t, null, {viewport: {width, height}, hasTouch, isMobile: hasTouch})
        await page.getByRole('button', {name: 'Main menu'}).click()
        await page.locator('#board-color').click()
        await page.keyboard.press('i')
        const controls = page.locator('.view-controls')
        assert.ok(await controls.isHidden())
        if (cancel === 'button') {
            await page.getByRole('button', {name: 'Cancel picking'}).click()
        } else {
            await page.keyboard.press('Escape')
        }

        assert.ok(await controls.isVisible())
    })
}
