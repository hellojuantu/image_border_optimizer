const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {saveCanvasPng, editor, drag} = require('../test-support/editor.cjs')

async function arrow(page, start, end, direction) {
    const forward = direction === 'forward'
    const [from, to] = forward ? [start, end] : [end, start]
    await page.keyboard.press('a')
    await drag(page, from, to)
    await page.keyboard.press('Escape')
}

async function label(page) {
    await page.locator('.canvas-objects button').press('Space')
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

for (const {span, direction} of cartesian({
    span: [80, 70],
    direction: ['forward', 'reverse'],
})) {
    test(`a short arrow label clears both wings, remains editable and is included in the exported bounds [${span}px, ${direction}]`, async t => {
        const page = await editor(t)
        await arrow(page, [400, 300], [400 + span, 300], direction)
        const region = [395, 284, span + 10, 32]
        const before = await pixels(page, region)
        const {x, y} = await label(page)
        assert.ok(Math.abs(x - (400 + span / 2)) < 1 && y < 280)
        assert.deepEqual(await pixels(page, region), before)
        await page.mouse.dblclick(x, y)
        assert.equal(await page.locator('#id-text').innerText(), 'Yes')
        await page.keyboard.press('Escape')
        const download = await saveCanvasPng(page)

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

    test(`short vertical arrows keep their labels beside the shaft [${span}px, ${direction}]`, async t => {
        const page = await editor(t)
        await arrow(page, [420, 360], [420, 360 - span], direction)
        const {x, y} = await label(page)
        assert.ok(x > 440 && Math.abs(y - (360 - span / 2)) < 1)
        await page.mouse.click(x, y)
        assert.equal(await page.locator('.canvas-objects button').getAttribute('aria-pressed'), 'true')
    })
}

for (const {axis, direction} of cartesian({
    axis: [
        {name: 'horizontal', end: [700, 300], center: [550, 300]},
        {name: 'vertical', end: [400, 600], center: [400, 450]},
    ],
    direction: ['forward', 'reverse'],
})) {
    test(`a long ${axis.name} arrow drawn in the ${direction} direction keeps the label centered on its shaft`, async t => {
        const page = await editor(t)
        const start = [400, 300]
        const {end, center: [cx, cy]} = axis
        await arrow(page, start, end, direction)
        const {x, y} = await label(page)
        assert.ok(Math.abs(x - cx) < 1 && Math.abs(y - cy) < 1)
    })
}

for (const {part, direction} of cartesian({
    part: ['wing', 'label'],
    direction: ['forward', 'reverse'],
})) {
    test(`panning skips offscreen arrows but preserves a visible ${part} alone [${direction}]`, async t => {
        const page = await editor(t)
        await arrow(page, [400, 300], [480, 300], direction)
        if (part === 'label') {
            await label(page)
        }

        const canvas = page.locator('#id-canvas')
        const height = await canvas.evaluate(canvas => canvas.height)
        const y = part === 'label' ? 240 : 306
        const edge = part === 'label' ? height - 42 : 0
        const strip = top => canvas.evaluate(async (canvas, top) => {
            await new Promise(requestAnimationFrame)
            const sample = new OffscreenCanvas(100, 42).getContext('2d')
            sample.drawImage(canvas, 390, top, 100, 42, 0, 0, 100, 42)
            return Array.from(sample.getImageData(0, 0, 100, 42).data)
        }, top)

        const before = await strip(y)
        assert.ok(before.some(value => value))
        await canvas.dispatchEvent('wheel', {deltaY: y - edge})
        assert.deepEqual(await strip(edge), before)

        await canvas.evaluate(canvas => {
            const context = canvas.getContext('2d')
            const stroke = context.stroke.bind(context)
            window.strokes = 0
            context.stroke = (...args) => {
                ++window.strokes
                stroke(...args)
            }
        })

        await canvas.dispatchEvent('wheel', {deltaX: 5000})
        assert.ok((await strip(edge)).every(value => value === 0))
        assert.equal(await page.evaluate(() => window.strokes), 0)
        await canvas.dispatchEvent('wheel', {deltaX: -5000})
        assert.deepEqual(await strip(edge), before)
    })
}
