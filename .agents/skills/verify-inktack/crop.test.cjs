const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../../../test-support/cartesian.cjs')
const {editor, boardPanel, drag, saveCanvasPng, zoomPercent} = require('../../../test-support/editor.cjs')

async function dropImage(page, x, y) {
    await page.locator('#id-canvas').evaluate(async (target, [clientX, clientY]) => {
        const tile = new OffscreenCanvas(120, 80)
        const context = tile.getContext('2d')
        context.fillStyle = 'red'
        context.fillRect(0, 0, 60, 80)
        context.fillStyle = 'blue'
        context.fillRect(60, 0, 60, 80)
        const dataTransfer = new DataTransfer()
        dataTransfer.items.add(new File([await tile.convertToBlob()], 'colors.png', {type: 'image/png'}))
        target.dispatchEvent(new DragEvent('drop', {dataTransfer, clientX, clientY}))
    }, [x, y])

    await page.getByText('Image imported', {exact: true}).waitFor()
}

async function exportedColor(page, x, y) {
    const png = await readFile(await (await saveCanvasPng(page)).path())
    return page.evaluate(async ({bytes, x, y}) => {
        const image = await createImageBitmap(new Blob([Uint8Array.from(bytes)]))
        const context = new OffscreenCanvas(image.width, image.height).getContext('2d')
        context.drawImage(image, 0, 0)
        return [...context.getImageData(x, y, 1, 1).data]
    }, {bytes: [...png], x, y})
}

for (const {mirror, edge} of cartesian({
    mirror: [true, false],
    edge: ['left', 'right'],
})) {
    test(`cropping the ${edge} edge of a group member preserves the visible half through board transfer (mirror=${mirror})`, async t => {
        const page = await editor(t)
        await dropImage(page, 440, 220)
        await page.keyboard.press('r')
        await drag(page, [410, 310], [590, 330])
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        if (mirror) {
            await page.keyboard.down('Alt')
            await drag(page, [590, 330], [410, 330])
            await page.keyboard.up('Alt')
        }

        await page.mouse.dblclick(500, 260)
        await page.keyboard.press('Enter')
        const trimLeft = edge === 'left'
        await drag(page, [trimLeft ? 440 : 560, 260], [500, 260])
        await page.keyboard.press('Enter')
        const [file] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')])
        const other = await editor(t)
        const [chooser] = await Promise.all([
            other.waitForEvent('filechooser'),
            other.getByRole('button', {name: 'Open board'}).click(),
        ])

        await chooser.setFiles(await file.path())
        await other.getByRole('button', {name: 'colors.png'}).waitFor()
        const keepRed = trimLeft === mirror
        const color = keepRed ? [255, 0, 0, 255] : [0, 0, 255, 255]
        for (const current of [page, other]) {
            const {layers} = await boardPanel(current)
            const image = layers.find(item => item.type === 'image')
            assert.equal(image.flipX, mirror ? true : undefined)
            assert.deepEqual(image.crop, {x: keepRed ? 0 : .5, y: 0, w: .5, h: 1})
            assert.deepEqual(await exportedColor(current, trimLeft ? 140 : 80, 60), color)
            assert.deepEqual(await exportedColor(current, trimLeft ? 80 : 140, 60), [255, 255, 255, 255])
        }
    })
}

for (const {edge, pinch} of cartesian({
    edge: [
        {name: 'left', start: 100, cropX: .5, color: [0, 0, 255, 255]},
        {name: 'right', start: 220, cropX: 0, color: [255, 0, 0, 255]},
    ],
    pinch: [2, 1.5],
})) {
    test(`a touch crop survives pan, Return to content, pinch and rotation before Apply [${edge.name}, ${pinch}×]`, async t => {
        const page = await editor(t, null, {isMobile: true, hasTouch: true, viewport: {width: 320, height: 568}})
        const session = await page.context().newCDPSession(page)
        const touch = (type, ...points) => session.send('Input.dispatchTouchEvent', {
            type: 'touch' + type,
            touchPoints: points.map(([x, y], id) => ({x, y, id})),
        })

        const tap = name => page.getByRole('button', {name, exact: true}).tap()
        await dropImage(page, 100, 180)
        const [initial] = (await boardPanel(page)).layers
        for (const action of ['Cancel crop', 'Apply crop']) {
            await tap('Fit')
            const center = await page.locator('.center').boundingBox()
            const y = Math.round(center.y + center.height / 2)
            await tap('Properties')
            await tap('Crop image')
            await touch('Start', [edge.start, y])
            await touch('Move', [160, y])
            await touch('End')
            await touch('Start', [70, 100], [220, 100])
            await touch('Move', [70, 480], [220, 480])
            await touch('End')
            await tap('Return to content')
            if (action === 'Apply crop') {
                const zoom = Number(await zoomPercent(page))
                await touch('Start', [110, 280], [210, 280])
                const radius = 50 * pinch
                await touch('Move', [160 - radius, 280], [160 + radius, 280])
                await touch('End')
                assert.equal(Number(await zoomPercent(page)), zoom * pinch)
                await page.setViewportSize({width: 568, height: 320})
                await page.waitForFunction(() => document.getElementById('id-canvas').width === 568)
                assert.equal(Number(await zoomPercent(page)), zoom * pinch)
            }

            await tap(action)
            const [saved] = (await boardPanel(page)).layers
            if (action === 'Cancel crop') {
                assert.deepEqual(saved, initial)
            } else {
                assert.equal(saved.w, 60)
                assert.deepEqual(saved.crop, {x: edge.cropX, y: 0, w: .5, h: 1})
            }
        }

        assert.deepEqual(await exportedColor(page, 50, 60), edge.color)
    })
}
