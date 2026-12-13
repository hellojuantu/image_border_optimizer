const {test} = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const {getBrowser, drag} = require('../test-support/editor.cjs')

async function phone(t) {
    const page = await getBrowser().newPage({isMobile: true, hasTouch: true, viewport: {width: 390, height: 844}})
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    t.after(async () => {
        await page.close()
        assert.deepEqual(errors, [])
    })

    page.setDefaultTimeout(5000)
    await page.route('https://**/*', route => route.abort())
    await page.goto('file://' + path.resolve(__dirname, '../dist/index.html'))
    await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
    return page
}

const tap = (page, name) => page.getByRole('button', {name, exact: true}).tap()

test('phone and landscape layouts leave the entire workspace drawable between the controls', async t => {
    const page = await phone(t)
    for (const [width, height] of [[390, 844], [320, 568], [568, 320], [844, 390]]) {
        await page.setViewportSize({width, height})
        await page.waitForFunction(() => document.getElementById('id-canvas').clientWidth === innerWidth)
        const layout = await page.evaluate(() => {
            const controls = document.querySelectorAll('.toolbar button, .view-controls button')
            const blocked = Array.from(controls).filter(button => {
                const {x, y, width, height} = button.getBoundingClientRect()
                return width && !button.contains(document.elementFromPoint(x + width / 2, y + height / 2))
            })

            return {
                center: document.querySelector('.center').clientWidth,
                canvas: document.elementFromPoint(innerWidth / 2, innerHeight / 2).id,
                blocked: blocked.map(button => button.title),
            }
        })

        assert.deepEqual(layout, {center: width, canvas: 'id-canvas', blocked: []})
        assert.ok(await page.locator('[data-minimap]').isHidden())
        assert.ok(await page.locator('[data-zoom-menu]').isHidden())
        assert.ok(await page.getByLabel('Zoom percentage').isVisible())
        assert.ok(await page.getByRole('button', {name: 'Focus mode'}).isVisible())
        await tap(page, 'Main menu')
        const link = page.locator('#file-menu').getByRole('link', {name: 'GitHub', exact: true})
        await link.scrollIntoViewIfNeeded()
        const box = await link.boundingBox()
        assert.ok(box.y >= 0 && box.y + box.height <= height)
        await tap(page, 'Main menu')
    }
})

test('touch menu and rectangle properties share a compact control height', async t => {
    const page = await phone(t)
    const checkHeight = async selector => {
        const box = await page.locator(selector).boundingBox()
        assert.equal(box.height, 32, selector)
    }

    await tap(page, 'Main menu')
    await checkHeight('#file-menu [data-open-board]')
    await checkHeight('.theme-options')
    await checkHeight('#board-color')
    await checkHeight('#board-grid')
    await tap(page, 'Main menu')

    await tap(page, 'Rectangle')
    await tap(page, 'Properties')
    await checkHeight('#config-shapeColor')
    await checkHeight('#config-shapeFill')
    await checkHeight('#config-shapeBorder')
    await checkHeight('.stroke-pattern button[value=Solid]')
    await checkHeight('.opacity-slider input')
})

test('touch settings actions match the height of the fields', async t => {
    const page = await phone(t)
    await tap(page, 'Main menu')
    await tap(page, 'Settings')
    const dialog = page.getByRole('dialog', {name: 'Settings'})
    const field = await dialog.getByRole('combobox', {name: 'Export mode'}).boundingBox()
    for (const name of ['Cancel', 'Save']) {
        const button = await dialog.getByRole('button', {name}).boundingBox()
        assert.equal(button.height, field.height)
    }
})

test('the compact toolbar draws, edits and navigates layers without using the keyboard', async t => {
    const page = await phone(t)
    await tap(page, 'More tools')
    await tap(page, 'Ellipse')
    await drag(page, [60, 240], [240, 340])
    await tap(page, 'Properties')
    await tap(page, 'Red')
    await tap(page, 'Canvases and layers')
    assert.ok(await page.locator('.attr-container').isHidden())
    assert.equal(await page.locator('.layer-label').innerText(), 'Ellipse')
    await page.locator('.layer-label').tap()
    await tap(page, 'Properties')
    assert.equal(await page.getByLabel('Stroke color').getAttribute('value'), '#d73739')
    await tap(page, 'Undo')
    assert.ok(await page.locator('.attr-container').isHidden())
    await tap(page, 'Undo')
    assert.equal(await page.locator('.layer-label').count(), 0)
    await tap(page, 'Redo')
    assert.equal(await page.locator('.layer-label').count(), 1)
    await tap(page, 'Zoom in')
    assert.equal(await page.getByLabel('Zoom percentage').inputValue(), '125')
    await tap(page, 'Fit')
    assert.equal(await page.getByLabel('Zoom percentage').inputValue(), '100')
    await tap(page, 'Focus mode')
    assert.ok(await page.locator('.mobile-panels').isHidden())
    await tap(page, 'Focus mode')
    assert.ok(await page.locator('.mobile-panels').isVisible())
})

test('image layer dimensions stay in the properties panel and stay editable after rotation', async t => {
    const page = await phone(t)
    await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
    await page.locator('.layer-label').waitFor({state: 'attached'})
    await tap(page, 'Properties')
    await tap(page, 'Transform')
    const width = page.getByLabel('Shape width')
    await width.fill('256')
    await tap(page, 'Properties')
    await page.setViewportSize({width: 844, height: 390})
    await tap(page, 'Properties')
    assert.equal(await width.inputValue(), '256')
    await page.getByLabel('Shape height').fill('12')
    await page.setViewportSize({width: 1024, height: 768})
    await width.waitFor()
    assert.equal(await width.inputValue(), '256')
    assert.equal(await page.getByLabel('Shape height').inputValue(), '12')
})

test('tapping the canvas dismisses mobile panels before drawing or editing text', async t => {
    const page = await phone(t)
    await tap(page, 'Pen')
    for (const name of ['Properties', 'Canvases and layers', 'More tools', 'Main menu']) {
        await tap(page, name)
        await page.touchscreen.tap(40, 650)
        const button = page.getByRole('button', {name, exact: true})
        assert.equal(await button.getAttribute('aria-expanded'), 'false')
        assert.equal(await page.locator('.layer-label').count(), 0)
    }

    await page.touchscreen.tap(90, 470)
    assert.equal(await page.locator('.layer-label').count(), 1)
    await tap(page, 'Text')
    await tap(page, 'Properties')
    await page.touchscreen.tap(40, 370)
    assert.equal(await page.locator('#id-text').count(), 0)
    await page.touchscreen.tap(120, 400)
    assert.ok(await page.locator('#id-text').isVisible())
})

test('touch users can duplicate, lock and delete a single layer from its actions menu', async t => {
    const page = await phone(t)
    await page.setViewportSize({width: 320, height: 568})
    await tap(page, 'Rectangle')
    await drag(page, [48, 130], [215, 210])
    await tap(page, 'Canvases and layers')
    const rows = page.locator('.layer-row')
    const actions = rows.first().getByRole('button', {name: 'Layer actions'})
    const menu = page.getByRole('menu', {name: 'Layer actions'})
    const choose = async name => {
        await actions.tap()
        const box = await menu.boundingBox()
        assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= 320 && box.y + box.height <= 568)
        await menu.getByRole('menuitem', {name, exact: true}).tap()
        assert.ok(await menu.isHidden())
    }

    await choose('Duplicate')
    assert.equal(await rows.count(), 2)
    await choose('Lock')
    await actions.tap()
    assert.deepEqual(await menu.getByRole('menuitem').allInnerTexts(), ['Unlock'])
    await menu.getByRole('menuitem', {name: 'Unlock'}).tap()
    await choose('Delete')
    await rows.nth(1).waitFor({state: 'detached'})
    assert.ok(await rows.first().isVisible())
    await page.setViewportSize({width: 1024, height: 768})
    assert.ok(await actions.isVisible())
})

test('Escape from font size returns to visible text on a small phone', async t => {
    const page = await phone(t)
    await page.setViewportSize({width: 320, height: 568})
    await tap(page, 'Text')
    await page.touchscreen.tap(100, 175)
    const input = page.locator('#id-text')
    await input.fill('Example')
    await tap(page, 'Properties')
    const size = page.getByLabel('Font size', {exact: true})
    await size.fill('24')
    await size.press('Escape')
    assert.ok(await page.locator('.attr-container').isHidden())
    assert.ok(await input.evaluate(element => element === document.activeElement))
})

test('touch users edit board settings in the main menu and see Properties only when available', async t => {
    const page = await phone(t)
    const properties = page.locator('[data-panel=properties]')
    const menu = page.locator('#file-menu')
    const grid = menu.getByRole('switch', {name: 'Grid'})
    for (const [width, height] of [[320, 568], [568, 320]]) {
        await page.setViewportSize({width, height})
        assert.ok(await properties.isHidden())
        await tap(page, 'Main menu')
        await tap(page, 'Background')
        const box = await page.locator('.color-picker').boundingBox()
        assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height)
        await page.getByLabel('Saturation and brightness').tap()
        await grid.tap()
        const enabled = width === 320
        assert.equal(await grid.getAttribute('aria-checked'), String(enabled))
        await page.locator('#id-canvas-wrapper.grid').waitFor({state: enabled ? 'visible' : 'detached'})
        assert.ok(await menu.isVisible())
        assert.ok(await menu.locator('.property-row label').evaluateAll(labels => labels.every(label => label.scrollWidth <= label.clientWidth)))
        await tap(page, 'Main menu')
        assert.equal(await page.locator(':popover-open').count(), 0)
    }

    await tap(page, 'Rectangle')
    assert.ok(await properties.isVisible())
    await tap(page, 'Select')
    assert.ok(await properties.isHidden())
})

test('opening Transform reveals position inputs in the visible part of a short inspector', async t => {
    const page = await phone(t)
    await page.goto('file://' + path.resolve(__dirname, '../dist/index.html') + '?demo=release')
    await page.locator('.layer-label').nth(7).waitFor({state: 'attached'})
    for (const [width, height] of [[390, 844], [320, 568], [568, 320]]) {
        await page.setViewportSize({width, height})
        await tap(page, 'Properties')
        await tap(page, 'Transform')
        const form = await page.locator('.gen-attribute').boundingBox()
        for (const name of ['X', 'Y', 'Shape width', 'Shape height', 'Rotation']) {
            const box = await page.getByLabel(name, {exact: true}).boundingBox()
            assert.ok(box.y >= form.y && box.y + box.height <= form.y + form.height)
        }

        await tap(page, 'Transform')
        await tap(page, 'Properties')
    }
})

test('phone drawing tools align with zoom and history even with More tools open', async t => {
    const page = await phone(t)
    for (const width of [320, 390, 440, 549]) {
        await page.setViewportSize({width, height: 844})
        const zoom = await page.locator('.canvas-zoom').boundingBox()
        const history = await page.locator('.history').boundingBox()
        for (const expanded of [false, true]) {
            const bar = await page.locator('.tools').boundingBox()
            assert.equal(bar.x, zoom.x, `left edge at ${width}px, expanded=${expanded}`)
            assert.equal(bar.x + bar.width, history.x + history.width, `right edge at ${width}px, expanded=${expanded}`)
            await tap(page, 'More tools')
        }
    }
})
