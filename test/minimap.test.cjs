const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {saveCanvasPng, boardPanel, editor, drag, zoomAction, command} = require('../test-support/editor.cjs')

const toggle = page => page.getByRole('button', {name: 'Minimap', exact: true})
const viewport = page => page.locator('.minimap-viewport')

async function rectangle(page) {
    await page.keyboard.press('r')
    await page.getByRole('button', {name: 'Fill Sky'}).click()
    await drag(page, [630, 200], [830, 350])
    await page.keyboard.press('Escape')
}

async function png(page) {
    const file = await saveCanvasPng(page)
    return readFile(await file.path())
}

async function boardInk(page) {
    return page.locator('.minimap canvas').evaluate(async canvas => {
        await new Promise(requestAnimationFrame)
        const {width, height} = canvas
        const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data
        let left = width, right = 0, top = height, bottom = 0
        for (let i = 0; i < pixels.length; i += 4) {
            if (Math.abs(pixels[i] - pixels[0]) > 8) {
                const x = (i / 4) % width
                const y = Math.floor(i / 4 / width)
                left = Math.min(left, x)
                top = Math.min(top, y)
                right = Math.max(right, x)
                bottom = Math.max(bottom, y)
            }
        }

        return left > right ? null : {x: (left + right) / 2, y: (top + bottom) / 2}
    })
}

test('the map sits above zoom, reserves space for layers and yields Escape to an open menu', async t => {
    const page = await editor(t)
    await rectangle(page)
    const map = page.locator('.minimap')
    assert.ok(await map.isHidden())
    await toggle(page).click()
    assert.equal(await toggle(page).getAttribute('aria-pressed'), 'true')
    for (const width of [1280, 701]) {
        await page.setViewportSize({width, height: 600})
        const box = await map.boundingBox()
        const tools = await page.locator('.view-controls').boundingBox()
        const panel = await page.locator('.canvas-panel').boundingBox()
        assert.equal(box.x, tools.x)
        assert.ok(box.y + box.height < tools.y)
        assert.ok(panel.y + panel.height < box.y)
    }

    await page.locator('[data-zoom-menu]').click()
    await page.keyboard.press('Escape')
    assert.ok(await map.isVisible())
    await page.getByRole('button', {name: 'Main menu'}).click()
    await page.keyboard.press('Escape')
    assert.ok(await map.isVisible())
    await page.keyboard.press('Escape')
    assert.ok(await map.isHidden())
    assert.equal(await toggle(page).getAttribute('aria-pressed'), 'false')
    await toggle(page).click()
    await toggle(page).click()
    assert.ok(await map.isHidden())
    await page.setViewportSize({width: 390, height: 844})
    assert.ok(await toggle(page).isHidden())
})

test('a long canvas list leaves the first layer reachable above the minimap', async t => {
    const page = await editor(t)
    await rectangle(page)
    await page.setViewportSize({width: 701, height: 500})
    await toggle(page).click()
    for (let i = 0; i < 8; i++) {
        await command(page, 'New canvas')
    }

    await page.locator('.image-name').nth(8).waitFor()
    await page.getByRole('button', {name: 'Whiteboard.png'}).click()
    const layer = page.locator('.layer-label')
    await layer.click()
    assert.equal(await layer.getAttribute('aria-pressed'), 'true')
    const box = await layer.boundingBox()
    assert.ok(box.y + box.height < (await page.locator('.minimap').boundingBox()).y)
})

test('clicking distant content recenters the canvas without editing layers, exports or undo history', async t => {
    const page = await editor(t)
    await rectangle(page)
    const original = await png(page)
    await toggle(page).click()
    const full = await viewport(page).boundingBox()
    await page.locator('#id-canvas').dispatchEvent('wheel', {deltaX: 2200})
    const ink = await boardInk(page)
    assert.ok(ink)
    const map = await page.locator('.minimap').boundingBox()
    const away = await viewport(page).boundingBox()
    assert.ok(away.width < full.width / 2 && ink.x + map.x < away.x)
    await page.mouse.click(map.x + ink.x, map.y + ink.y)
    await page.mouse.click(640, 360)
    assert.equal(await page.locator('.layer-label').getAttribute('aria-pressed'), 'true')
    assert.equal((await boardPanel(page)).layers[0].x, 630)
    await zoomAction(page, 'Zoom in')
    assert.equal(await page.locator('[data-zoom-menu]').innerText(), '125%')
    assert.ok(await viewport(page).isVisible())
    assert.deepEqual(await png(page), original)
    await page.keyboard.press('Control+z')
    await page.locator('.layer-label').waitFor({state: 'detached'})
    assert.equal(await boardInk(page), null)
})

test('dragging the viewport tracks pointer movement and idle hover leaves the overview alone', async t => {
    const page = await editor(t)
    await rectangle(page)
    await toggle(page).click()
    const box = await viewport(page).boundingBox()
    const x = box.x + box.width / 2, y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 24, y, {steps: 4})
    await page.evaluate(() => new Promise(requestAnimationFrame))
    const moved = await viewport(page).boundingBox()
    assert.ok(Math.abs(moved.x - box.x - 24) < 1)
    await page.mouse.up()
    await page.mouse.click(520, 280)
    assert.equal(await page.locator('.layer-label').getAttribute('aria-pressed'), 'true')
    assert.equal((await boardPanel(page)).layers[0].x, 630)
    const canvas = page.locator('.minimap canvas')
    await canvas.evaluate(async element => {
        await new Promise(requestAnimationFrame)
        const context = element.getContext('2d')
        context.fillStyle = '#00ff00'
        context.fillRect(0, 0, 1, 1)
    })

    await page.mouse.move(640, 440, {steps: 10})
    assert.deepEqual(await canvas.evaluate(element => Array.from(element.getContext('2d').getImageData(0, 0, 1, 1).data)), [0, 255, 0, 255])
})

test('the overview follows the active board and its image layers and is released with its scene', async t => {
    const page = await editor(t)
    await toggle(page).click()
    assert.equal(await boardInk(page), null)
    await command(page, 'New canvas')
    await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
    await page.locator('.layer-label').waitFor()
    assert.ok(await boardInk(page))
    await page.locator('.image-name').first().click()
    assert.equal(await boardInk(page), null)
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', {persisted: false})))
    assert.equal(await page.locator('.minimap').count(), 0)
    assert.equal(await page.locator('[data-minimap]').count(), 0)
})
