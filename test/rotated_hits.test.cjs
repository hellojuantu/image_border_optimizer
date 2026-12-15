const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {inkBounds} = require('../test-support/ink_bounds.cjs')
const {boardPanel, setWidth, setZoom, saveCanvasPng, editor, drag} = require('../test-support/editor.cjs')

async function turn(page, tool, end, border) {
    await page.keyboard.press(tool)
    if (border) {
        await setWidth(page, border)
    }

    await drag(page, [400, 240], [600, 320])
    if (tool === 'p') {
        await page.keyboard.press('v')
        await page.mouse.click(500, 280)
    }

    await drag(page, [500, 216], end)
    await page.keyboard.press('Escape')
}

async function exportBounds(page) {
    const download = await saveCanvasPng(page)

    const png = await readFile(await download.path())
    const bounds = await page.evaluate(async bytes => {
        const image = await createImageBitmap(new Blob([Uint8Array.from(bytes)]))
        const {width, height} = image
        const context = new OffscreenCanvas(width, height).getContext('2d')
        context.drawImage(image, 0, 0)
        const pixels = context.getImageData(0, 0, width, height).data
        let left = width, top = height, right = 0, bottom = 0
        let innerTop = height, innerBottom = 0
        for (let i = 0; i < pixels.length; i += 4) {
            if (pixels[i] < 230 && pixels[i + 3] > 128) {
                const x = i / 4 % width
                const y = Math.floor(i / 4 / width)
                left = Math.min(left, x)
                top = Math.min(top, y)
                right = Math.max(right, x)
                bottom = Math.max(bottom, y)
                if (x > 26 && x < width - 26 && y > 26 && y < height - 26) {
                    innerTop = Math.min(innerTop, y)
                    innerBottom = Math.max(innerBottom, y)
                }
            }
        }

        return {
            width,
            height,
            cornerAlpha: pixels.at(-1),
            inside: innerBottom - innerTop,
            margins: [left, top, width - right - 1, height - bottom - 1],
        }
    }, [...png])

    assert.equal(bounds.cornerAlpha, 255, 'paper must fill the final exported pixel')
    return bounds
}

for (const {shape, degrees} of cartesian({
    shape: [['r', 'rectangle', 238], ['o', 'ellipse', 193], ['d', 'diamond', 183]],
    degrees: [45, -45],
})) {
    const [tool, name, size] = shape
    test(`marquee and exported bounds follow a ${name} rotated ${degrees} degrees`, async t => {
        const page = await editor(t)
        await turn(page, tool, [500 + Math.sign(degrees) * 50, 230])
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        await drag(page, [585, 200], [545, 235])
        assert.equal(await selected.count(), 0)
        await drag(page, [400, 214], [600, 220])
        assert.equal(await selected.count(), 0)
        await drag(page, [415, 195], [444, 226])
        assert.equal(await selected.count(), 0)
        const [left, top, right, bottom] = await inkBounds(page, {x: 380, y: 160, width: 240, height: 240})
        const clockwise = degrees > 0
        const start = [380 + right + 2, 160 + (clockwise ? top - 2 : bottom + 2)]
        const endY = 160 + (clockwise ? bottom + 2 : top - 2)
        await drag(page, start, [380 + left + 2, endY])
        assert.equal(await selected.count(), 0)
        await drag(page, start, [380 + left - 2, endY])
        assert.equal(await selected.count(), 1)
        const {width, height, margins} = await exportBounds(page)
        assert.equal(width, size)
        assert.equal(height, size)
        assert.ok(margins.every(value => Math.abs(value - 20) <= 1), String(margins))
    })
}

for (const {border, handleX} of cartesian({
    border: [4, 2],
    handleX: [744, 713],
})) {
    test(`a tight marquee follows the rotated curve of a rounded diamond at double zoom [stroke=${border}, handleX=${handleX}]`, async t => {
        const page = await editor(t)
        await setZoom(page, 200)
        await page.keyboard.press('d')
        await page.getByRole('button', {name: 'Round', exact: true}).click()
        await setWidth(page, border)
        await drag(page, [380, 240], [860, 440])
        await drag(page, [620, 216], [handleX, 216])
        await page.keyboard.press('Escape')

        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        const [left, top, right, bottom] = await inkBounds(page, {x: 420, y: 140, width: 400, height: 400})
        const start = [420 + right + 2, 140 + top - 2]
        await drag(page, start, [420 + left - 2, 140 + bottom - 2])
        assert.equal(await selected.count(), 0)
        await drag(page, start, [420 + left - 2, 140 + bottom + 2])
        assert.equal(await selected.count(), 1)
    })
}

const alpha = (page, x, y) => page.locator('#id-canvas').evaluate(async (canvas, [x, y]) => {
    await new Promise(requestAnimationFrame)
    return canvas.getContext('2d').getImageData(x, y, 1, 1).data[3]
}, [x, y])

for (const {boxWidth, direction} of cartesian({
    boxWidth: [200, 240],
    direction: [1, -1],
})) {
    test(`rotating a labeled box swaps the PNG axes and keeps the label with the outline [${boxWidth}px, ${direction * 90}°]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [500 - boxWidth / 2, 240], [500 + boxWidth / 2, 320])
        await page.keyboard.press('Enter')
        await page.locator('#id-text').fill('Project review')
        await page.keyboard.press('Escape')
        await drag(page, [500, 216], [500 + 64 * direction, 280])
        const {width, height, inside, margins} = await exportBounds(page)
        assert.deepEqual([width, height], [120, boxWidth + 40])
        assert.deepEqual(margins, [20, 20, 20, 20])
        assert.ok(inside > 100)
    })
}

for (const {border, edge} of cartesian({
    border: [2, 4],
    edge: [{sweep: 192, hit: 181}, {sweep: 368, hit: 379}],
})) {
    test(`a rotated hollow shape keeps its interior and previews only a sweep over its visible edge [stroke=${border}, sweepY=${edge.sweep}]`, async t => {
        const page = await editor(t)
        await turn(page, 'r', [564, 280], border)
        await page.keyboard.press('e')
        const rows = page.locator('.canvas-objects button')
        await page.mouse.click(401, 280)
        await page.mouse.click(500, 280)
        assert.equal(await rows.count(), 1)
        assert.equal(await alpha(page, 460, 220), 255)
        await page.mouse.move(400, edge.sweep)
        await page.mouse.down()
        await page.mouse.move(590, edge.sweep)
        const faded = await alpha(page, 460, 220)
        assert.ok(faded > 0 && faded < 128)
        await page.keyboard.press('Escape')
        await page.mouse.up()
        assert.equal(await alpha(page, 460, 220), 255)
        await page.mouse.click(500, edge.hit)
        await rows.waitFor({state: 'detached'})
        await page.keyboard.press('Control+z')
        assert.equal(await alpha(page, 460, 220), 255)
    })
}

for (const {border, cap} of cartesian({
    border: [4, 2],
    cap: [[540, 180], [460, 380]],
})) {
    test(`rotated ink keeps both round caps in the PNG and hits the same points for selection and erasing [stroke=${border}, cap=${cap}]`, async t => {
        const page = await editor(t)
        await turn(page, 'p', [564, 280], border)
        const {width, height, margins} = await exportBounds(page)
        assert.deepEqual([width, height], [120 + border, 240 + border])
        assert.ok(margins.every(value => Math.abs(value - 20) <= 1), String(margins))
        await drag(page, [400, 208], [470, 216])
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        assert.equal(await selected.count(), 0)
        await drag(page, [565, 154], [537, 185])
        assert.equal(await selected.count(), 0)
        await drag(page, [565, 154], [435, 410])
        assert.equal(await selected.count(), 1)
        await page.keyboard.press('e')
        await page.mouse.click(405, 242)
        assert.equal(await page.locator('.canvas-objects button').count(), 1)
        await page.mouse.click(...cap)
        await page.locator('.canvas-objects button').waitFor({state: 'detached'})
    })
}

for (const {frameHeight, side} of cartesian({
    frameHeight: [80, 100],
    side: [
        {name: 'top', start: 160, end: 202, select: 195, erase: 204},
        {name: 'bottom', start: 400, end: 358, select: 365, erase: 356},
    ],
})) {
    test(`an image layer can be selected and erased in the part moved beyond its original frame [height=${frameHeight}, ${side.name}]`, async t => {
        const page = await editor(t)
        await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
        await page.locator('.canvas-objects button').waitFor()
        const [{x, y, w, h}] = (await boardPanel(page)).layers
        await drag(page, [x, y], [400, 280 - frameHeight / 2])
        await drag(page, [x + w, y + h], [600, 280 + frameHeight / 2])
        await drag(page, [500, 280 - frameHeight / 2 - 24], [564, 280])
        await page.keyboard.press('Escape')
        const {width, height} = await exportBounds(page)
        assert.deepEqual([width, height], [frameHeight + 40, 240])
        await drag(page, [410, side.start], [480, side.end])
        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 0)
        await page.mouse.click(470, side.select)
        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 1)
        await page.keyboard.press('e')
        await page.mouse.click(425, 280)
        assert.equal(await page.locator('.canvas-objects button').count(), 1)
        await page.mouse.click(500, side.erase)
        await page.locator('.canvas-objects button').waitFor({state: 'detached'})
    })
}
