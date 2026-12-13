const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const JSZip = require('jszip')
const {editor, drag, command} = require('../test-support/editor.cjs')

async function center(canvas, offset = 0) {
    return canvas.evaluate(async (element, dx) => {
        await new Promise(requestAnimationFrame)
        const {width, height} = element
        return Array.from(element.getContext('2d').getImageData(width / 2 + dx, height / 2, 1, 1).data)
    }, offset)
}

async function labelArrow(page) {
    await page.getByRole('button', {name: 'Main menu'}).click()
    await page.getByRole('button', {name: 'Background', exact: true}).click()
    const code = page.getByLabel('Hex color')
    await code.fill('#aaddcc')
    await code.press('Enter')
    await page.keyboard.press('Escape')
    await page.keyboard.press('a')
    await drag(page, [440, 360], [840, 360])
    await page.keyboard.press('Enter')
    return page.locator('#id-text')
}

test('only the arrow stroke is clipped under a label during editing and in the dark overview', async t => {
    const page = await editor(t)
    const canvas = page.locator('#id-canvas')
    await page.keyboard.press('l')
    await drag(page, [616, 310], [616, 410])
    await page.keyboard.press('Escape')
    const crossing = await center(canvas, -24)
    const input = await labelArrow(page)
    await input.fill('I')
    assert.equal((await center(canvas, 24))[3], 255)
    await input.fill('I            I')
    assert.equal((await center(canvas, 24))[3], 0)
    assert.equal(await input.evaluate(element => getComputedStyle(element).backgroundImage), 'none')
    await input.press('Escape')
    await page.keyboard.press('Escape')
    assert.equal((await center(canvas))[3], 0)
    assert.deepEqual(await center(canvas, -24), crossing)
    assert.equal((await center(canvas, 100))[3], 255)

    await page.emulateMedia({colorScheme: 'dark'})
    await page.getByTitle('Minimap').click()
    const map = page.locator('.minimap canvas')
    assert.deepEqual(await center(map), await center(map, 60))
})

test('batch export leaves a non-active board’s paper visible between label glyphs', async t => {
    const page = await editor(t, () => {
        window.showSaveFilePicker = undefined
    })

    const input = await labelArrow(page)
    await input.fill('I            I')
    await input.press('Escape')
    await command(page, 'New canvas')
    const [file] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', {name: 'Export all'}).click(),
    ])

    const zip = await JSZip.loadAsync(await readFile(await file.path()))
    const bytes = await zip.file('Whiteboard.png').async('uint8array')
    const pixel = await page.evaluate(async data => {
        const bitmap = await createImageBitmap(new Blob([data]))
        const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')
        context.drawImage(bitmap, 0, 0)
        return Array.from(context.getImageData(bitmap.width / 2, bitmap.height / 2, 1, 1).data)
    }, bytes)

    assert.deepEqual(pixel, [170, 221, 204, 255])
})
