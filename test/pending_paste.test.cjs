const {test} = require('node:test')
const assert = require('node:assert/strict')
const {editor, command, drag, boardPanel, openWidth} = require('../test-support/editor.cjs')

async function paste(page) {
    await page.mouse.click(350, 430, {button: 'right'})
    await page.getByRole('menuitem', {name: 'Paste', exact: true}).click()
}

async function pendingPaste(t) {
    const page = await editor(t, () => {
        navigator.clipboard.read = () => new Promise(resolve => {
            window.finishPaste = () => resolve([{types: ['text/plain'], getType: () => new Blob(['Late paste'])}])
        })
    })

    await page.keyboard.press('r')
    await drag(page, [340, 180], [460, 260])
    await paste(page)
    return page
}

async function finishPaste(page) {
    await page.evaluate(() => window.finishPaste())
    await page.getByRole('button', {name: 'Late paste', exact: true}).waitFor()
}

test('late paste preserves the target of an open layer menu', async t => {
    const page = await pendingPaste(t)
    await page.mouse.click(400, 220, {button: 'right'})
    const remove = page.getByRole('menuitem', {name: 'Delete', exact: true})
    await remove.waitFor()
    await finishPaste(page)
    await remove.click()
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['Late paste'])
})

test('late paste preserves text input and focus', async t => {
    const page = await pendingPaste(t)
    await page.keyboard.press('t')
    await page.mouse.click(510, 210)
    await page.keyboard.type('part')
    await finishPaste(page)
    await page.locator('#id-text:focus').waitFor()
    await page.keyboard.type('two')
    await page.keyboard.press('Escape')
    await page.getByRole('button', {name: 'parttwo', exact: true}).waitFor()
    await page.keyboard.press('Control+z')
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['part', 'Late paste', 'Rectangle'])
    await page.keyboard.press('Control+z')
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['part', 'Rectangle'])
})

test('late paste keeps pending width on its original shape', async t => {
    const page = await pendingPaste(t)
    await page.locator('.layer-label').click()
    const width = await openWidth(page)
    await width.fill('18')
    await finishPaste(page)
    await width.and(page.locator(':focus')).waitFor()
    await page.keyboard.press('Enter')
    assert.equal((await boardPanel(page)).layers.at(-1).border, 18)
})

test('late paste closes an outdated search', async t => {
    const page = await pendingPaste(t)
    await page.keyboard.press('Control+f')
    const field = page.getByRole('searchbox')
    await field.fill('Late')
    await finishPaste(page)
    await field.waitFor({state: 'hidden'})
})

test('late paste reports cancellation while drawing and leaves the gesture intact', async t => {
    const page = await pendingPaste(t)
    await page.keyboard.press('r')
    await page.mouse.move(540, 180)
    await page.mouse.down()
    await page.mouse.move(660, 260)
    await page.evaluate(() => window.finishPaste())
    await page.getByText('Finish the current action and try again.').waitFor()
    await page.mouse.up()
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['Rectangle', 'Rectangle'])
})

test('returning to the same canvas cannot revive a cancelled paste', async t => {
    const page = await pendingPaste(t)
    await command(page, 'New canvas')
    await page.locator('.image-name').first().click()
    await page.evaluate(() => window.finishPaste())
    await page.getByText('Canvas changed. Try importing again.').waitFor()
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['Rectangle'])
})

test('paste falls back to a readable PNG on the same clipboard item before plain text', async t => {
    const page = await editor(t)
    await page.evaluate(async () => {
        const image = new OffscreenCanvas(30, 30)
        image.getContext('2d').fillRect(0, 0, 30, 30)
        const png = await image.convertToBlob()
        navigator.clipboard.read = async () => [{
            types: ['image/svg+xml', 'image/png', 'text/plain'],
            getType(type) {
                if (type === 'image/svg+xml') {
                    throw new DOMException('Unavailable', 'NotFoundError')
                }

                return type === 'image/png' ? png : new Blob(['Fallback'])
            },
        }]
    })

    await paste(page)
    await page.getByText('Image imported', {exact: true}).waitFor()
    const rows = page.locator('.layer-label')
    assert.equal(await rows.count(), 1)
    assert.match(await rows.innerText(), /^clipboard_.*\.png$/)
})

test('dropping an image at the left edge respects the pointer with the sidebar collapsed', async t => {
    const page = await editor(t)
    await command(page, 'New canvas')
    await page.locator('[data-panel=canvases]').click()
    await page.evaluate(async () => {
        const target = document.elementFromPoint(8, 200)
        const dataTransfer = new DataTransfer()
        const image = new OffscreenCanvas(100, 80)
        image.getContext('2d').fillRect(0, 0, 100, 80)
        dataTransfer.items.add(new File([await image.convertToBlob()], 'tile.png', {type: 'image/png'}))
        for (const type of ['dragover', 'drop']) {
            target.dispatchEvent(new DragEvent(type, {dataTransfer, bubbles: true, cancelable: true, clientX: 8, clientY: 200}))
        }
    })

    await page.getByText('Image imported', {exact: true}).waitFor()
    const [{x, y}] = (await boardPanel(page)).layers
    assert.deepEqual([x, y], [8, 200])
})

test('reordering during a delayed paste moves the dragged layer and persists its order', async t => {
    const page = await pendingPaste(t)
    await page.keyboard.press('o')
    await drag(page, [620, 160], [710, 240])
    const rows = page.locator('.layer-row')
    const handle = await rows.last().locator('.layer-handle').boundingBox()
    await page.mouse.move(handle.x + 5, handle.y + 10)
    await page.mouse.down()
    await page.mouse.move(handle.x + 35, handle.y + 10, {steps: 3})
    await page.locator('.layer-row.sortable-ghost').waitFor()
    await finishPaste(page)
    const target = await rows.nth(1).boundingBox()
    await page.mouse.move(target.x + 30, target.y + 3, {steps: 5})
    await rows.nth(1).filter({hasText: 'Rectangle'}).waitFor()
    await page.mouse.up()
    const labels = page.locator('.layer-label')
    const expected = ['Late paste', 'Rectangle', 'Ellipse']
    assert.deepEqual(await labels.allInnerTexts(), expected)
    assert.equal(await page.locator('.layer-label[aria-pressed=true]').innerText(), 'Rectangle')
    await page.reload()
    await labels.nth(2).waitFor()
    assert.deepEqual(await labels.allInnerTexts(), expected)
})

test('an immediate paste from a property button selects the inserted text for Delete', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [340, 180], [460, 260])
    await page.getByRole('button', {name: '4 px', exact: true}).click()
    await page.evaluate(() => {
        const clipboardData = new DataTransfer()
        clipboardData.setData('text/plain', 'New')
        document.activeElement.dispatchEvent(new ClipboardEvent('paste', {clipboardData, bubbles: true, cancelable: true}))
    })

    assert.equal(await page.locator('.layer-label[aria-pressed=true]').innerText(), 'New')
    await page.keyboard.press('Delete')
    await page.locator('.layer-label').nth(1).waitFor({state: 'detached'})
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['Rectangle'])
})

test('a paste while changing image opacity refreshes stacking actions and undoes separately', async t => {
    const page = await pendingPaste(t)
    await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
    const front = page.getByRole('button', {name: 'Bring to front', exact: true})
    await front.waitFor()
    assert.ok(await front.isDisabled())
    await page.getByLabel('Opacity').fill('42')
    await finishPaste(page)
    assert.ok(await front.isEnabled())
    await page.getByTitle('Undo', {exact: true}).click()
    const layers = (await boardPanel(page)).layers
    assert.deepEqual(layers.map(layer => layer.type), ['image', 'rect'])
    assert.equal(layers[0].opacity, 42)
})
