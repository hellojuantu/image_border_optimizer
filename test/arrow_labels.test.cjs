const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {editor, drag} = require('../test-support/editor.cjs')

async function arrow(page, from, to) {
    await page.keyboard.press('a')
    await drag(page, from, to)
    await page.keyboard.press('Escape')
}

async function label(page) {
    await page.locator('.layer-label').click()
    await page.keyboard.press('Enter')
    const input = page.locator('#id-text')
    await input.fill('Yes')
    const bounds = await input.boundingBox()
    await input.press('Escape')
    await page.keyboard.press('Escape')
    return {x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2}
}

async function pixels(page, bounds) {
    return page.locator('#id-canvas').evaluate(async (canvas, bounds) => {
        await new Promise(requestAnimationFrame)
        return Array.from(canvas.getContext('2d').getImageData(...bounds).data)
    }, bounds)
}

test('a short arrow label clears both wings, remains editable and is included in the exported bounds', async t => {
    const page = await editor(t)
    await arrow(page, [400, 300], [480, 300])
    const region = [395, 284, 90, 32]
    const before = await pixels(page, region)
    const {x, y} = await label(page)
    assert.ok(Math.abs(x - 440) < 1 && y < 280)
    assert.deepEqual(await pixels(page, region), before)
    await page.mouse.dblclick(x, y)
    assert.equal(await page.locator('#id-text').innerText(), 'Yes')
    await page.keyboard.press('Escape')
    const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByTitle('Export PNG').click(),
    ])

    const png = await readFile(await download.path())
    assert.ok(png.readUInt32BE(20) > 90)
    const labelInk = await page.evaluate(async bytes => {
        const bitmap = await createImageBitmap(new Blob([Uint8Array.from(bytes)]))
        const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')
        ctx.drawImage(bitmap, 0, 0)
        return ctx.getImageData(40, 20, 40, 28).data.some((channel, i) => i % 4 === 0 && channel < 100)
    }, [...png])

    assert.ok(labelInk)
})

test('short vertical arrows keep their labels beside the shaft', async t => {
    const page = await editor(t)
    await arrow(page, [420, 360], [420, 280])
    const {x, y} = await label(page)
    assert.ok(x > 440 && Math.abs(y - 320) < 1)
    await page.mouse.click(x, y)
    assert.equal(await page.locator('.layer-label').getAttribute('aria-pressed'), 'true')
})

test('a longer arrow keeps the label centered on its shaft', async t => {
    const page = await editor(t)
    await arrow(page, [400, 300], [700, 300])
    const {x, y} = await label(page)
    assert.ok(Math.abs(x - 550) < 1 && Math.abs(y - 300) < 1)
})
