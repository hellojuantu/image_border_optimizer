const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {saveCanvasPng, boardPanel, editor, drag, setZoom, zoomAction} = require('../test-support/editor.cjs')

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

for (const {widths, height} of cartesian({
    widths: [[1280, 701], [931, 930]],
    height: [600, 500],
})) {
    test(`the map sits above zoom, reserves space for layers and yields Escape to an open menu [width ${widths.join('→')}, height ${height}]`, async t => {
        const page = await editor(t)
        await rectangle(page)
        const map = page.locator('.minimap')
        assert.ok(await map.isHidden())
        await toggle(page).click()
        assert.equal(await toggle(page).getAttribute('aria-pressed'), 'true')
        for (const width of widths) {
            await page.setViewportSize({width, height})
            const box = await map.boundingBox()
            const tools = await page.locator('.view-controls').boundingBox()
            assert.equal(box.x, tools.x)
            assert.ok(box.y + box.height < tools.y)
            assert.equal(await page.locator('.canvas-panel').count(), 0)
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
}

for (const {axis, distance} of cartesian({
    axis: [
        {wheel: 'deltaX', coordinate: 'x', size: 'width'},
        {wheel: 'deltaY', coordinate: 'y', size: 'height'},
    ],
    distance: [2200, -2200],
})) {
    test(`clicking distant content after ${axis.wheel}=${distance} recenters without editing layers, exports or undo history`, async t => {
        const page = await editor(t)
        await rectangle(page)
        const original = await png(page)
        await toggle(page).click()
        const full = await viewport(page).boundingBox()
        await page.locator('#id-canvas').dispatchEvent('wheel', {[axis.wheel]: distance})
        const ink = await boardInk(page)
        assert.ok(ink)
        const map = await page.locator('.minimap').boundingBox()
        const away = await viewport(page).boundingBox()
        assert.ok(away.width < full.width / 2)
        const {coordinate, size} = axis
        const position = ink[coordinate] + map[coordinate]
        if (distance > 0) {
            assert.ok(position < away[coordinate])
        } else {
            assert.ok(position > away[coordinate] + away[size])
        }

        await page.mouse.click(map.x + ink.x, map.y + ink.y)
        await page.mouse.click(640, 360)
        assert.equal(await page.locator('.canvas-objects button').getAttribute('aria-pressed'), 'true')
        assert.equal((await boardPanel(page)).layers[0].x, 630)
        await zoomAction(page, 'Zoom in')
        assert.equal(await page.locator('[data-zoom-menu]').innerText(), '125%')
        assert.ok(await viewport(page).isVisible())
        assert.deepEqual(await png(page), original)
        await page.keyboard.press('Control+z')
        await page.locator('.canvas-objects button').waitFor({state: 'detached'})
        assert.equal(await boardInk(page), null)
    })
}

for (const {axis, distance} of cartesian({
    axis: ['x', 'y'],
    distance: [24, -24],
})) {
    test(`dragging the viewport tracks pointer movement and idle hover leaves the overview alone [${axis}=${distance}px]`, async t => {
        const page = await editor(t)
        await rectangle(page)
        await toggle(page).click()
        const box = await viewport(page).boundingBox()
        const x = box.x + box.width / 2, y = box.y + box.height / 2
        const horizontal = axis === 'x'
        const dx = horizontal ? distance : 0
        const dy = horizontal ? 0 : distance
        await page.mouse.move(x, y)
        await page.mouse.down()
        await page.mouse.move(x + dx, y + dy, {steps: 4})
        await page.evaluate(() => new Promise(requestAnimationFrame))
        const moved = await viewport(page).boundingBox()
        assert.ok(Math.abs(moved.x - box.x - dx) < 1)
        assert.ok(Math.abs(moved.y - box.y - dy) < 1)
        await page.mouse.up()
        const {width, height} = page.viewportSize()
        await page.mouse.click(687 - Math.round(dx * width / box.width), 280 - Math.round(dy * height / box.height))
        assert.equal(await page.locator('.canvas-objects button').getAttribute('aria-pressed'), 'true')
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
}

for (const {zoom, deviceScaleFactor} of cartesian({
    zoom: [100, 200],
    deviceScaleFactor: [1, 2],
})) {
    test(`the overview follows the active board and its image layers and is released with its scene [${zoom}%, DPR ${deviceScaleFactor}]`, async t => {
        const page = await editor(t, null, {deviceScaleFactor})
        await setZoom(page, zoom)
        await toggle(page).click()
        assert.equal(await boardInk(page), null)
        await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
        await page.locator('.canvas-objects button').waitFor()
        assert.ok(await boardInk(page))
        await page.keyboard.press('Control+z')
        assert.equal(await boardInk(page), null)
        await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', {persisted: false})))
        assert.equal(await page.locator('.minimap').count(), 0)
        assert.equal(await page.locator('[data-minimap]').count(), 0)
    })
}
