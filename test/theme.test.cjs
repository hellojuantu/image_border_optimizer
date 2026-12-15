const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {saveCanvasPng, editor, drag, setZoom} = require('../test-support/editor.cjs')

const menu = page => page.getByRole('button', {name: 'Main menu'})
const mode = (page, name) => page.getByRole('radio', {name, exact: true})
const appearance = (page, name) => page.locator(`html[data-theme="${name}"]`).waitFor({state: 'attached'})

for (const {colorScheme, override: [key, first, saved]} of cartesian({
    colorScheme: ['dark', 'light'],
    override: [['ArrowRight', 'Light', 'Dark'], ['ArrowLeft', 'Dark', 'Light']],
})) {
    test(`System follows the OS, keyboard overrides persist, and Escape returns to the menu trigger [OS ${colorScheme}, ${key}]`, async t => {
        const page = await editor(t)
        await page.emulateMedia({colorScheme})
        await appearance(page, colorScheme)
        await menu(page).click()
        assert.ok(await mode(page, 'System').isChecked())
        await mode(page, 'System').press(key)
        assert.ok(await mode(page, first).isChecked())
        await appearance(page, first.toLowerCase())
        await page.keyboard.press(key)
        assert.ok(await mode(page, saved).isChecked())
        await page.keyboard.press('Escape')
        assert.ok(await page.locator('.menu-trigger:focus').isVisible())
        await page.emulateMedia({colorScheme: first.toLowerCase()})
        await page.reload()
        await appearance(page, saved.toLowerCase())
        await menu(page).click()
        assert.ok(await mode(page, saved).isChecked())
        await mode(page, 'System').check()
        await appearance(page, first.toLowerCase())
        await page.emulateMedia({colorScheme: saved.toLowerCase()})
        await appearance(page, saved.toLowerCase())
        assert.ok(await mode(page, 'System').isChecked())
        assert.ok(await page.locator('[data-history=undo]').isDisabled())
    })
}

for (const {colorScheme, choices} of cartesian({
    colorScheme: ['light', 'dark'],
    choices: [['Dark', 'Light'], ['Light', 'Dark']],
})) {
    test(`theme remains usable when local storage is blocked [OS ${colorScheme}, ${choices.join('→')}]`, async t => {
        const page = await editor(t, () => {
            Object.defineProperty(window, 'localStorage', {get() {
                throw new DOMException('Blocked', 'SecurityError')
            }})
        }, {colorScheme})

        await appearance(page, colorScheme)
        await menu(page).click()
        assert.ok(await mode(page, 'System').isChecked())
        for (const choice of choices) {
            await mode(page, choice).check()
            await appearance(page, choice.toLowerCase())
        }
    })
}

async function download(page, action) {
    const [file] = await Promise.all([page.waitForEvent('download'), action()])
    return readFile(await file.path())
}

async function pixel(canvas, x, y) {
    return canvas.evaluate(async (element, [x, y]) => {
        await new Promise(requestAnimationFrame)
        return Array.from(element.getContext('2d').getImageData(x, y, 1, 1).data)
    }, [x, y])
}

async function dropTile(canvas, color, clientX) {
    await canvas.evaluate(async (element, {color, clientX}) => {
        const tile = new OffscreenCanvas(80, 60)
        const context = tile.getContext('2d')
        context.fillStyle = color
        context.fillRect(0, 0, 80, 60)
        const dataTransfer = new DataTransfer()
        dataTransfer.items.add(new File([await tile.convertToBlob()], 'tile.png', {type: 'image/png'}))
        element.dispatchEvent(new DragEvent('drop', {dataTransfer, clientX, clientY: 260}))
    }, {color, clientX})
}

async function screenPixel(page, x, y) {
    const shot = await page.screenshot({clip: {x, y, width: 1, height: 1}, scale: 'css'})
    return page.evaluate(async bytes => {
        const bitmap = await createImageBitmap(new Blob([Uint8Array.from(bytes)]))
        const context = new OffscreenCanvas(1, 1).getContext('2d')
        context.drawImage(bitmap, 0, 0)
        return Array.from(context.getImageData(0, 0, 1, 1).data)
    }, Array.from(shot))
}

for (const {key, native} of cartesian({
    key: ['Control', 'Meta'],
    native: [true, false],
})) {
    test(`images retain their colors after ${key} alignment and switching themes [native filter=${native}]`, async t => {
        const disableFilter = () => {
            delete CanvasRenderingContext2D.prototype.filter
        }

        const page = await editor(t, native ? null : disableFilter, {colorScheme: 'dark'})
        const canvas = page.locator('#id-canvas')
        await page.keyboard.press('r')
        await drag(page, [340, 150], [460, 230])
        await page.keyboard.press('r')
        await drag(page, [550, 150], [670, 230])
        await page.mouse.move(610, 190)
        await page.mouse.down()
        await page.keyboard.down(key)
        await page.mouse.move(680, 192)
        assert.ok((await pixel(canvas, 500, 150))[3] > 0)
        await page.mouse.up()
        await page.keyboard.up(key)
        await dropTile(canvas, '#c82255', 500)
        await page.locator('.canvas-objects button').nth(2).waitFor()
        await page.keyboard.press('Escape')
        assert.deepEqual(await screenPixel(page, 510, 270), [200, 34, 85, 255])
        await page.emulateMedia({colorScheme: 'light'})
        await appearance(page, 'light')
        assert.deepEqual(await screenPixel(page, 510, 270), [200, 34, 85, 255])
    })
}

for (const {colorScheme, paper} of cartesian({
    colorScheme: ['light', 'dark'],
    paper: ['#858c99', '#ced4da'],
})) {
    test(`grid dots contrast with ${paper} paper in ${colorScheme} mode`, async t => {
        const page = await editor(t, null, {colorScheme})
        await page.keyboard.press('r')
        await drag(page, [340, 150], [460, 230])
        await page.keyboard.press('Escape')
        await menu(page).click()
        await page.locator('#board-color').click()
        await page.getByLabel('Hex color').fill(paper)
        await page.keyboard.press('Enter')
        await page.locator('#board-grid').click()
        await page.keyboard.press('Escape')
        await page.locator('#id-canvas-wrapper.grid').waitFor()
        const dot = await screenPixel(page, 408, 384)
        const background = await screenPixel(page, 416, 392)
        assert.ok(Math.abs(dot[1] - background[1]) >= 15, `Dot ${dot} on paper ${background}`)
    })
}

for (const {tile: [color, rgba], clientX} of cartesian({
    tile: [['#c82255', [200, 34, 85, 255]], ['#00ffff', [0, 255, 255, 255]]],
    clientX: [420, 360],
})) {
    test(`dark ink and map preserve inserted pixels, board data, PNG bytes and undo history [${color}, x=${clientX}]`, async t => {
        const page = await editor(t)
        const canvas = page.locator('#id-canvas')
        await dropTile(canvas, color, clientX)
        await page.locator('.canvas-objects button').waitFor()
        await page.keyboard.press('r')
        await drag(page, [340, 140], [565, 345])
        await page.keyboard.press('Escape')
        await page.getByTitle('Minimap').click()
        const map = page.locator('.minimap canvas')
        const png = async () => {
            const file = await saveCanvasPng(page)
            return readFile(await file.path())
        }

        const board = () => download(page, () => page.keyboard.press('Control+s'))
        const original = await png()
        const data = await board()
        assert.deepEqual(await pixel(canvas, 387, 141), [30, 30, 30, 255])
        assert.deepEqual(await pixel(map, 2, 2), [255, 255, 255, 255])
        await menu(page).click()
        await mode(page, 'Dark').check()
        await page.keyboard.press('Escape')
        assert.ok((await pixel(canvas, 387, 141))[0] > 180)
        assert.deepEqual(await pixel(canvas, clientX + 12, 270), rgba)
        assert.ok((await pixel(map, 2, 2))[0] < 30)
        assert.deepEqual(await png(), original)
        assert.deepEqual(await board(), data)
        await page.keyboard.press('Control+z')
        assert.equal(await page.locator('.canvas-objects button').count(), 1)
    })
}

for (const {deviceScaleFactor, zoom} of cartesian({
    deviceScaleFactor: [1, 2],
    zoom: [100, 150],
})) {
    test(`an image layer keeps its pixels when the surrounding workspace goes dark [DPR ${deviceScaleFactor}, ${zoom}%]`, async t => {
        const page = await editor(t, null, {deviceScaleFactor})
        await page.emulateMedia({colorScheme: 'light'})
        await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
        await page.locator('.canvas-objects button').waitFor()
        await page.keyboard.press('Escape')
        await setZoom(page, zoom)
        const frame = () => page.locator('#id-canvas').evaluate(async canvas => {
            await new Promise(requestAnimationFrame)
            return canvas.toDataURL()
        })

        const surface = () => page.locator('#id-canvas-wrapper').evaluate(element => element.style.getPropertyValue('--ink-filter'))
        const before = await frame()
        const light = await surface()
        await page.emulateMedia({colorScheme: 'dark'})
        await appearance(page, 'dark')
        assert.equal(await frame(), before)
        assert.notEqual(await surface(), light)
    })
}

for (const {viewport: [width, height], colorScheme} of cartesian({
    viewport: [[1280, 800], [701, 600], [390, 844], [320, 568]],
    colorScheme: ['dark', 'light'],
})) {
    test(`theme and background share the same column and control size at ${width}×${height} after switching to ${colorScheme}`, async t => {
        const page = await editor(t, null, {colorScheme: colorScheme === 'dark' ? 'light' : 'dark'})
        await page.setViewportSize({width, height})
        await menu(page).click()
        await page.emulateMedia({colorScheme})
        await appearance(page, colorScheme)
        const theme = await page.locator('.theme-options').boundingBox()
        const background = await page.locator('#board-color').boundingBox()
        assert.equal(theme.x, background.x)
        assert.equal(theme.width, background.width)
        assert.equal(theme.height, background.height)
        assert.equal(theme.y + theme.height + 8, background.y)
        const label = await page.getByText('Background', {exact: true}).boundingBox()
        assert.equal((await page.locator('.theme-picker > span').boundingBox()).x, label.x)
        assert.ok(label.x + label.width <= background.x)
        await page.keyboard.press('Escape')
    })
}

for (const {origin, colorScheme} of cartesian({
    origin: [999999872, -999999872],
    colorScheme: ['light', 'dark'],
})) {
    test(`the grid and ink pan together near ${origin} in ${colorScheme} mode`, async t => {
        const page = await editor(t, null, {colorScheme})
        const pen = {
            type: 'pen',
            x: origin,
            y: origin,
            w: 16,
            h: 16,
            border: 8,
            color: '#245dd1',
            groupIds: [],
            vertices: [[0, 0], [0.5, 1], [1, 0]],
        }

        const paper = {grid: true, color: '#858c99'}
        const header = Buffer.from(JSON.stringify({format: 'inktack', version: 5, name: 'Ink', layers: [pen], paper}))
        const size = Buffer.alloc(4)
        size.writeUInt32BE(header.length)
        await page.locator('#board-upload').setInputFiles({
            name: 'ink.board',
            mimeType: 'application/octet-stream',
            buffer: Buffer.concat([size, header]),
        })

        await page.locator('.canvas-objects button').waitFor()
        await page.locator('#id-canvas-wrapper.grid').waitFor()
        const canvas = page.locator('#id-canvas')
        const snapshot = async (dx, dy) => {
            const clip = {x: 540 - dx, y: 260 - dy, width: 200, height: 200}
            const index = await canvas.evaluate(async (node, {x, y, width, height}) => {
                await new Promise(requestAnimationFrame)
                const {data} = node.getContext('2d').getImageData(x, y, width, height)
                return data.findIndex((value, i) => i % 4 === 3 && value === 255)
            }, clip)

            assert.ok(index >= 0)
            const pixel = Math.floor(index / 4)
            const x = clip.x + pixel % clip.width
            const y = clip.y + Math.floor(pixel / clip.width)
            return {x, y, image: await page.screenshot({clip})}
        }

        const before = await snapshot(0, 0)
        await canvas.dispatchEvent('wheel', {deltaX: 8, deltaY: 64})
        const after = await snapshot(8, 64)
        assert.ok(before.image.equals(after.image))
        await page.mouse.click(after.x + 0.5, after.y + 0.5)
        assert.equal(await page.locator('.canvas-objects button').getAttribute('aria-pressed'), 'true')
    })
}
