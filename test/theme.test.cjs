const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {saveCanvasPng, editor, drag} = require('../test-support/editor.cjs')

const menu = page => page.getByRole('button', {name: 'Main menu'})
const mode = (page, name) => page.getByRole('radio', {name, exact: true})
const appearance = (page, name) => page.locator(`html[data-theme="${name}"]`).waitFor({state: 'attached'})

test('System follows the OS, keyboard overrides persist, and Escape returns to the menu trigger', async t => {
    const page = await editor(t)
    await page.emulateMedia({colorScheme: 'dark'})
    await appearance(page, 'dark')
    await menu(page).click()
    assert.ok(await mode(page, 'System').isChecked())
    await mode(page, 'System').press('ArrowRight')
    assert.ok(await mode(page, 'Light').isChecked())
    await appearance(page, 'light')
    await page.keyboard.press('ArrowRight')
    assert.ok(await mode(page, 'Dark').isChecked())
    await page.keyboard.press('Escape')
    assert.ok(await page.locator('.menu-trigger:focus').isVisible())
    await page.emulateMedia({colorScheme: 'light'})
    await page.reload()
    await appearance(page, 'dark')
    await menu(page).click()
    assert.ok(await mode(page, 'Dark').isChecked())
    await mode(page, 'System').check()
    await appearance(page, 'light')
    await page.emulateMedia({colorScheme: 'dark'})
    await appearance(page, 'dark')
    assert.ok(await mode(page, 'System').isChecked())
    assert.ok(await page.locator('[data-history=undo]').isDisabled())
})

test('theme remains usable when local storage is blocked', async t => {
    const page = await editor(t, () => {
        Object.defineProperty(window, 'localStorage', {get() {
            throw new DOMException('Blocked', 'SecurityError')
        }})
    })

    await menu(page).click()
    assert.ok(await mode(page, 'System').isChecked())
    await mode(page, 'Dark').check()
    await appearance(page, 'dark')
    await mode(page, 'Light').check()
    await appearance(page, 'light')
})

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

test('dark ink and map preserve inserted pixels, board data, PNG bytes and undo history', async t => {
    const page = await editor(t)
    const canvas = page.locator('#id-canvas')
    await canvas.evaluate(async element => {
        const tile = new OffscreenCanvas(80, 60)
        const context = tile.getContext('2d')
        context.fillStyle = '#c82255'
        context.fillRect(0, 0, 80, 60)
        const dataTransfer = new DataTransfer()
        dataTransfer.items.add(new File([await tile.convertToBlob()], 'tile.png', {type: 'image/png'}))
        element.dispatchEvent(new DragEvent('drop', {dataTransfer, clientX: 420, clientY: 260}))
    })

    await page.locator('.layer-label').waitFor()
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
    assert.deepEqual(await pixel(canvas, 387, 141), [32, 33, 36, 255])
    assert.deepEqual(await pixel(map, 2, 2), [255, 255, 255, 255])
    await menu(page).click()
    await mode(page, 'Dark').check()
    await page.keyboard.press('Escape')
    assert.ok((await pixel(canvas, 387, 141))[0] > 180)
    assert.deepEqual(await pixel(canvas, 432, 270), [200, 34, 85, 255])
    assert.ok((await pixel(map, 2, 2))[0] < 30)
    assert.deepEqual(await png(), original)
    assert.deepEqual(await board(), data)
    await page.keyboard.press('Control+z')
    assert.equal(await page.locator('.layer-label').count(), 1)
})

test('an image layer keeps its pixels when the surrounding workspace goes dark', async t => {
    const page = await editor(t)
    await page.emulateMedia({colorScheme: 'light'})
    await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
    await page.locator('.layer-label').waitFor()
    await page.keyboard.press('Escape')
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

test('scrollable panels share a slim thumb without covering layer actions', async t => {
    const page = await editor(t)
    await page.goto('https://editor.test/?demo=sprint-retrospective')
    const layers = page.locator('.layers')
    await layers.waitFor()
    const thumbs = []
    for (const colorScheme of ['light', 'dark']) {
        await page.emulateMedia({colorScheme})
        await appearance(page, colorScheme)
        const result = await layers.evaluate(panel => {
            const bar = getComputedStyle(panel, '::-webkit-scrollbar')
            const thumb = getComputedStyle(panel, '::-webkit-scrollbar-thumb')
            panel.scrollTop = panel.scrollHeight
            const last = panel.querySelector('.layer-row:nth-last-child(2) [aria-label="Move down"]')
            const bounds = last.getBoundingClientRect()
            return {
                width: bar.width,
                height: bar.height,
                ink: thumb.backgroundColor,
                scroll: panel.scrollTop,
                fits: panel.scrollWidth === panel.clientWidth && bounds.width > 0
                    && bounds.right <= panel.getBoundingClientRect().left + panel.clientWidth,
                reachable: last.contains(document.elementFromPoint(bounds.right - 2, bounds.y + bounds.height / 2)),
            }
        })

        assert.equal(result.width, '4px')
        assert.equal(result.height, '3px')
        assert.ok(result.scroll > 0 && result.fits && result.reachable)
        thumbs.push(result.ink)
    }

    assert.notEqual(thumbs[0], thumbs[1])
    await page.goto('https://editor.test/?examples')
    const grid = page.locator('.example-grid')
    await grid.waitFor()
    const width = () => grid.evaluate(el => getComputedStyle(el, '::-webkit-scrollbar').width)
    assert.equal(await width(), '4px')
    await page.emulateMedia({forcedColors: 'active'})
    assert.equal(await width(), 'auto')
})

test('theme and background share the same column and control size across menu layouts', async t => {
    const page = await editor(t)
    for (const [width, height] of [[1280, 800], [701, 600], [390, 844], [320, 568]]) {
        await page.setViewportSize({width, height})
        await menu(page).click()
        for (const colorScheme of ['dark', 'light']) {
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
        }

        await page.keyboard.press('Escape')
    }
})
