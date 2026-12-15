const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, openEmptyBoard, drag, boardPanel, setWidth} = require('../test-support/editor.cjs')

const shapes = [
    {key: 'r', type: 'rect', name: 'Rectangle'},
    {key: 'o', type: 'circle', name: 'Ellipse'},
]

async function paste(page) {
    await page.mouse.click(350, 430, {button: 'right'})
    await page.getByRole('menuitem', {name: 'Paste', exact: true}).click()
}

async function drawShape(page, tool) {
    await page.keyboard.press(tool)
    await drag(page, [340, 180], [460, 260])
}

async function startText(page, text) {
    await page.keyboard.press('t')
    await page.mouse.click(510, 210)
    await page.keyboard.type(text)
}

async function pendingPaste(t, tool = 'r') {
    const page = await editor(t, () => {
        navigator.clipboard.read = () => new Promise(resolve => {
            window.finishPaste = (type = 'text/plain') => resolve([{
                types: [type],
                getType() {
                    if (type === 'image/png') {
                        const image = new OffscreenCanvas(30, 30)
                        image.getContext('2d').fillRect(0, 0, 30, 30)
                        return image.convertToBlob()
                    }

                    return new Blob(['Late paste'])
                },
            }])
        })
    })

    await drawShape(page, tool)
    await paste(page)
    return page
}

async function finishPaste(page) {
    await page.evaluate(() => window.finishPaste())
    await page.getByRole('button', {name: 'Late paste', exact: true}).waitFor()
}

for (const {shape, order, deleted} of cartesian({
    shape: shapes,
    order: [[0, 1], [1, 0]],
    deleted: [false, true],
})) {
    test(`two pending pastes settling in one frame undo separately [${shape.name}, ${order}, deleted=${deleted}]`, async t => {
        const page = await editor(t, () => {
            window.reads = []
            navigator.clipboard.read = () => new Promise(resolve => {
                const text = 'Paste ' + window.reads.length
                window.reads.push(() => resolve([{
                    types: ['text/plain'],
                    getType: () => ({text: async () => text}),
                }]))
            })
        })

        await drawShape(page, shape.key)
        await paste(page)
        await paste(page)
        if (deleted) {
            await page.keyboard.press('Control+a')
            await page.evaluate(indices => {
                window.addEventListener('keydown', () => indices.forEach(index => window.reads[index]()), {once: true})
            }, order)

            await page.keyboard.press('Delete')
        } else {
            await page.evaluate(indices => indices.forEach(index => window.reads[index]()), order)
        }

        const initial = deleted ? [] : [shape.name]
        const rows = page.locator('.canvas-objects button')
        const first = 'Paste ' + order[0]
        const last = 'Paste ' + order[1]
        assert.deepEqual(await rows.allInnerTexts(), [last, first, ...initial])
        await page.keyboard.press('Control+z')
        assert.deepEqual(await rows.allInnerTexts(), [first, ...initial])
        await page.keyboard.press('Control+y')
        assert.deepEqual(await rows.allInnerTexts(), [last, first, ...initial])
        await page.keyboard.press('Control+z')
        await page.keyboard.press('Control+z')
        assert.deepEqual(await rows.allInnerTexts(), initial)
        if (deleted) {
            await page.keyboard.press('Control+z')
            assert.deepEqual(await rows.allInnerTexts(), [shape.name])
        }
    })
}

for (const {shape, trigger} of cartesian({
    shape: shapes,
    trigger: ['right-click', 'Shift+F10'],
})) {
    test(`late paste preserves the target of an open layer menu [${shape.name}, ${trigger}]`, async t => {
        const page = await pendingPaste(t, shape.key)
        if (trigger === 'right-click') {
            await page.mouse.click(340, 220, {button: 'right'})
        } else {
            await page.locator('.canvas-objects button').press(trigger)
        }

        const remove = page.getByRole('menuitem', {name: 'Delete', exact: true})
        await remove.waitFor()
        await finishPaste(page)
        await remove.click()
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Late paste'])
    })
}

for (const {draft, caret} of cartesian({
    draft: ['part', 'x'],
    caret: ['end', 'before last'],
})) {
    test(`late paste preserves text input and focus [${draft}, ${caret}]`, async t => {
        const page = await pendingPaste(t)
        await startText(page, draft)
        if (caret === 'before last') {
            await page.keyboard.press('ArrowLeft')
        }

        await finishPaste(page)
        await page.locator('#id-text:focus').waitFor()
        await page.keyboard.type('two')
        await page.keyboard.press('Escape')
        const name = caret === 'end' ? draft + 'two' : draft.slice(0, -1) + 'two' + draft.at(-1)
        await page.getByRole('button', {name, exact: true}).waitFor()
        await page.keyboard.press('Control+z')
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), [draft, 'Late paste', 'Rectangle'])
        await page.keyboard.press('Control+z')
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), [draft, 'Rectangle'])
    })
}

for (const {shape, width} of cartesian({
    shape: shapes,
    width: [4, 1],
})) {
    test(`late paste keeps the ${width}px width on the original ${shape.type}`, async t => {
        const page = await pendingPaste(t, shape.key)
        await page.locator('.canvas-objects button').press('Space')
        await setWidth(page, width)
        await finishPaste(page)
        const original = (await boardPanel(page)).layers.at(-1)
        assert.equal(original.type, shape.type)
        assert.equal(original.border, width)
    })

    test(`an immediate paste from a property button selects the inserted text for Delete [${shape.name}, ${width}px]`, async t => {
        const page = await editor(t)
        await drawShape(page, shape.key)
        await setWidth(page, width)
        await page.evaluate(() => {
            const clipboardData = new DataTransfer()
            clipboardData.setData('text/plain', 'New')
            document.activeElement.dispatchEvent(new ClipboardEvent('paste', {clipboardData, bubbles: true, cancelable: true}))
        })

        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').innerText(), 'New')
        await page.keyboard.press('Delete')
        await page.locator('.canvas-objects button').nth(1).waitFor({state: 'detached'})
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), [shape.name])
    })
}

for (const {existing, query} of cartesian({
    existing: ['none', 'Early'],
    query: ['Late', 'Early'],
})) {
    test(`late paste closes an outdated search [${existing}, ${query}]`, async t => {
        const page = await pendingPaste(t)
        if (existing !== 'none') {
            await startText(page, existing)
            await page.keyboard.press('Escape')
        }

        await page.keyboard.press('Control+f')
        const field = page.getByRole('searchbox')
        await field.fill(query)
        const status = existing === query ? '1 of 1' : 'No results'
        assert.equal(await page.getByRole('search').getByRole('status').innerText(), status)
        await finishPaste(page)
        await field.waitFor({state: 'hidden'})
    })
}

for (const {original, drawing} of cartesian({
    original: shapes,
    drawing: shapes,
})) {
    test(`late paste reports cancellation while drawing and leaves the gesture intact [${original.name}, drawing ${drawing.name}]`, async t => {
        const page = await pendingPaste(t, original.key)
        await page.keyboard.press(drawing.key)
        await page.mouse.move(540, 180)
        await page.mouse.down()
        await page.mouse.move(660, 260)
        await page.evaluate(() => window.finishPaste())
        await page.getByText('Finish the current action and try again.').waitFor()
        await page.mouse.up()
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), [drawing.name, original.name])
    })
}

for (const {shape, type} of cartesian({
    shape: shapes,
    type: ['text/plain', 'image/png'],
})) {
    test(`returning to the same canvas cannot revive a cancelled paste [${shape.name}, ${type}]`, async t => {
        const page = await pendingPaste(t, shape.key)
        await openEmptyBoard(t, page)
        await page.keyboard.press('Control+z')
        await page.evaluate(type => window.finishPaste(type), type)
        await page.getByText('Canvas changed. Try importing again.').waitFor()
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), [shape.name])
    })
}

for (const {missing, textOrder} of cartesian({
    missing: [['image/svg+xml'], ['image/webp', 'image/jpeg']],
    textOrder: ['last', 'first'],
})) {
    test(`paste falls back to a readable PNG on the same clipboard item before plain text [${missing.join('+')}, text ${textOrder}]`, async t => {
        const page = await editor(t)
        await page.evaluate(async ({missing, textOrder}) => {
            const image = new OffscreenCanvas(30, 30)
            image.getContext('2d').fillRect(0, 0, 30, 30)
            const png = await image.convertToBlob()
            const images = [...missing, 'image/png']
            const types = textOrder === 'last' ? [...images, 'text/plain'] : ['text/plain', ...images]
            window.requested = []
            navigator.clipboard.read = async () => [{
                types,
                getType(type) {
                    window.requested.push(type)
                    if (missing.includes(type)) {
                        throw new DOMException('Unavailable', 'NotFoundError')
                    }

                    return type === 'image/png' ? png : new Blob(['Fallback'])
                },
            }]
        }, {missing, textOrder})

        await paste(page)
        await page.getByText('Image imported', {exact: true}).waitFor()
        assert.deepEqual(await page.evaluate(() => window.requested), [...missing, 'image/png'])
        const rows = page.locator('.canvas-objects button')
        assert.equal(await rows.count(), 1)
        assert.match(await rows.innerText(), /^clipboard_.*\.png$/)
    })
}

for (const {clientX, width} of cartesian({
    clientX: [8, 0],
    width: [100, 1],
})) {
    test(`dropping an image at the left edge respects the pointer [x=${clientX}, ${width}px]`, async t => {
        const page = await editor(t)
        await page.evaluate(async ({clientX, width}) => {
            const target = document.elementFromPoint(clientX, 200)
            const dataTransfer = new DataTransfer()
            const image = new OffscreenCanvas(width, 80)
            image.getContext('2d').fillRect(0, 0, width, 80)
            dataTransfer.items.add(new File([await image.convertToBlob()], 'tile.png', {type: 'image/png'}))
            for (const type of ['dragover', 'drop']) {
                target.dispatchEvent(new DragEvent(type, {dataTransfer, bubbles: true, cancelable: true, clientX, clientY: 200}))
            }
        }, {clientX, width})

        await page.getByText('Image imported', {exact: true}).waitFor()
        const [{x, y, w}] = (await boardPanel(page)).layers
        assert.deepEqual([x, y], [clientX, 200])
        assert.equal(w, width)
    })
}

for (const {shape, opacity} of cartesian({
    shape: shapes,
    opacity: [42, 0],
})) {
    test(`a paste while changing image opacity refreshes stacking actions and undoes separately [${shape.name}, ${opacity}%]`, async t => {
        const page = await pendingPaste(t, shape.key)
        await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
        const front = page.getByRole('button', {name: 'Bring to front', exact: true})
        await front.waitFor()
        await front.click()
        assert.equal((await boardPanel(page)).layers[0].type, 'image')
        await page.getByLabel('Opacity').fill(String(opacity))
        await finishPaste(page)
        const pasted = (await boardPanel(page)).layers
        assert.equal(pasted[0].type, 'text')
        await front.click()
        assert.equal((await boardPanel(page)).layers[0].type, 'image')
        await page.getByTitle('Undo', {exact: true}).click()
        assert.deepEqual((await boardPanel(page)).layers, pasted)
        await page.getByTitle('Undo', {exact: true}).click()
        const layers = (await boardPanel(page)).layers
        assert.deepEqual(layers.map(layer => layer.type), ['image', shape.type])
        assert.equal(layers[0].opacity, opacity)
    })
}

for (const {shape, pan} of cartesian({
    shape: shapes,
    pan: [true, false],
})) {
    test(`cut before duplicate keyup preserves both edits [${shape.name}, pan=${pan}]`, async t => {
        const page = await editor(t)
        await drawShape(page, shape.key)
        if (pan) {
            await page.mouse.move(550, 460)
            await page.mouse.down({button: 'middle'})
            await page.mouse.move(560, 460)
        }

        await page.keyboard.down('Control')
        await page.keyboard.down('d')
        const rows = page.locator('.canvas-objects button')
        assert.deepEqual(await rows.allInnerTexts(), [shape.name, shape.name])
        await page.evaluate(() => {
            const clipboardData = new DataTransfer()
            document.activeElement.dispatchEvent(new ClipboardEvent('cut', {bubbles: true, cancelable: true, clipboardData}))
        })

        await page.keyboard.up('d')
        await page.keyboard.up('Control')
        if (pan) {
            await page.mouse.up({button: 'middle'})
        }

        assert.deepEqual(await rows.allInnerTexts(), [shape.name])
        await page.keyboard.press('Control+z')
        assert.deepEqual(await rows.allInnerTexts(), [shape.name, shape.name])
        await page.keyboard.press('Control+z')
        assert.deepEqual(await rows.allInnerTexts(), [shape.name])
    })
}

for (const {size, plainFirst} of cartesian({
    size: [[0, 30], [40, 0], [40, 30]],
    plainFirst: [true, false],
})) {
    test(`clipboard tries PNG only when SVG has no drawable area [${size}, text first=${plainFirst}]`, async t => {
        const page = await editor(t)
        await page.evaluate(async ({size: [w, h], plainFirst}) => {
            const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%"/></svg>`
            const tile = new OffscreenCanvas(30, 30)
            tile.getContext('2d').fillRect(0, 0, 30, 30)
            const png = await tile.convertToBlob()
            window.requested = []
            const images = ['image/svg+xml', 'image/png']
            navigator.clipboard.read = async () => [{
                types: plainFirst ? ['text/plain', ...images] : [...images, 'text/plain'],
                async getType(type) {
                    window.requested.push(type)
                    return type === 'image/png' ? png : new Blob([svg], {type})
                },
            }]
        }, {size, plainFirst})

        await paste(page)
        await page.getByText('Image imported', {exact: true}).waitFor()
        const expected = size.every(Boolean) ? ['image/svg+xml'] : ['image/svg+xml', 'image/png']
        assert.deepEqual(await page.evaluate(() => window.requested), expected)
        assert.equal(await page.getByText(/Could not open clipboard_/).count(), 0)
        assert.equal(await page.locator('.canvas-objects button').count(), 1)
    })
}
