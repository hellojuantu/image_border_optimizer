const {test} = require('node:test')
const assert = require('node:assert/strict')
const {editor, drag} = require('../test-support/editor.cjs')

async function rectangle(page) {
    await page.getByTitle('Rectangle', {exact: true}).click()
    await drag(page, [90, 100], [200, 180])
    await page.locator('.layer-label').first().waitFor()
}

test('one gesture is one edit, zoom stays put and branching discards redo', async t => {
    const page = await editor(t)
    const layers = page.locator('.layer-label')
    const undo = page.getByTitle('Undo')
    const redo = page.getByTitle('Redo')
    assert.ok(await undo.isDisabled())
    await rectangle(page)
    await page.getByTitle('Zoom in').click()
    const zoom = await page.getByLabel('Zoom percentage').inputValue()
    await undo.click()
    assert.equal(await layers.count(), 0)
    assert.ok(await undo.isDisabled())
    assert.equal(await page.getByLabel('Zoom percentage').inputValue(), zoom)
    await redo.click()
    assert.deepEqual(await layers.allInnerTexts(), ['Rectangle'])
    await page.keyboard.press('Control+z')
    assert.equal(await layers.count(), 0)
    await page.keyboard.press('Control+Shift+z')
    assert.deepEqual(await layers.allInnerTexts(), ['Rectangle'])
    await page.getByTitle('Clear', {exact: true}).click()
    await page.keyboard.press('Meta+z')
    assert.deepEqual(await layers.allInnerTexts(), ['Rectangle'])
    await page.getByTitle('Ellipse', {exact: true}).click()
    await drag(page, [180, 220], [320, 290])
    assert.ok(await redo.isDisabled())
    assert.deepEqual(await layers.allInnerTexts(), ['Ellipse', 'Rectangle'])
    await undo.click()
    await page.reload()
    await layers.first().waitFor()
    assert.deepEqual(await layers.allInnerTexts(), ['Rectangle'])
    assert.ok(await undo.isDisabled())
})

test('text entry and property typing each produce one history entry', async t => {
    const page = await editor(t)
    await page.getByTitle('Text', {exact: true}).click()
    await page.locator('#id-canvas').click({position: {x: 80, y: 90}})
    await page.locator('#id-text').pressSequentially('Caption')
    await page.getByTitle('Select', {exact: true}).click()
    const layers = page.locator('.layer-label')
    assert.deepEqual(await layers.allInnerTexts(), ['Caption'])
    await layers.first().click()
    const x = page.getByLabel('X', {exact: true})
    const original = await x.inputValue()
    await x.selectText()
    await x.pressSequentially('170')
    await x.press('Control+z')
    assert.equal(await layers.count(), 1)
    await x.fill('190')
    await page.getByTitle('Undo').click()
    await layers.first().click()
    assert.equal(await x.inputValue(), original)
    await page.keyboard.press('Control+z')
    assert.equal(await layers.count(), 0)
    await page.keyboard.press('Control+y')
    assert.deepEqual(await layers.allInnerTexts(), ['Caption'])
})

test('rapid undo and redo reuse decoded images and preserve panel navigation', async t => {
    const page = await editor(t)
    await rectangle(page)
    await page.locator('#image-upload-input').setInputFiles('test/fixtures/tile.png')
    const panels = page.locator('.panel-canvas')
    await panels.nth(1).waitFor()
    await page.evaluate(() => {
        HTMLImageElement.prototype.decode = () => {
            throw new Error('History should reuse the original decoded image')
        }
        for (const key of ['z', 'z', 'y', 'y']) {
            document.body.dispatchEvent(new KeyboardEvent('keydown', {key, ctrlKey: true, bubbles: true}))
        }
    })
    assert.equal(await panels.count(), 2)
    assert.equal(await page.locator('.image-name').last().innerText(), 'tile.png')
    await panels.first().click()
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['Rectangle'])
    await page.keyboard.press('Control+z')
    assert.equal(await panels.count(), 1)
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['Rectangle'])
})

test('history works in memory when browser storage is unavailable', async t => {
    const page = await editor(t, () => Object.defineProperty(window, 'indexedDB', {value: undefined}))
    await rectangle(page)
    await page.getByTitle('Undo').click()
    assert.equal(await page.locator('.layer-label').count(), 0)
    await page.getByTitle('Redo').click()
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['Rectangle'])
})

test('a legacy pen stroke becomes an editable layer and survives a second reload', async t => {
    const page = await editor(t)
    await page.evaluate(async () => {
        await new Promise(requestAnimationFrame)
        const db = await new Promise(resolve => {
            const request = indexedDB.open('image-border-optimizer')
            request.onsuccess = () => resolve(request.result)
        })
        const transaction = db.transaction('workspace', 'readwrite')
        const panel = {
            source: {name: 'drawing.png'}, width: 400, height: 300, frame: {}, layers: [],
            points: [
                {status: 'down', x: 80, y: 60, color: '#008000', lineWidth: 5},
                {status: 'up', x: 160, y: 100, color: '#008000', lineWidth: 5},
            ],
        }
        transaction.objectStore('workspace').put({index: 0, zoom: 100, panels: [panel]}, 'current')
        await new Promise(resolve => {
            transaction.oncomplete = resolve
        })
        db.close()
    })
    await page.reload()
    const layers = page.locator('.layer-label')
    await layers.first().click()
    assert.deepEqual(await layers.allInnerTexts(), ['Pen stroke'])
    assert.equal(await page.getByLabel('Stroke width').inputValue(), '5')
    await page.keyboard.press('Delete')
    await page.getByTitle('Undo').click()
    await page.reload()
    await layers.first().waitFor()
    assert.deepEqual(await layers.allInnerTexts(), ['Pen stroke'])
})

test('panning is independent of undo and keeps the hand tool active', async t => {
    const page = await editor(t)
    await rectangle(page)
    const hand = page.getByTitle('Hand', {exact: true})
    await hand.click()
    await drag(page, [120, 120], [200, 200])
    await page.getByTitle('Undo').click()
    assert.equal(await hand.getAttribute('aria-pressed'), 'true')
    assert.equal(await page.locator('.layer-label').count(), 0)
    await page.getByTitle('Redo').click()
    await page.waitForFunction(() => {
        const ctx = document.querySelector('#id-canvas').getContext('2d')
        return ctx.getImageData(171, 220, 1, 1).data[3] && !ctx.getImageData(91, 140, 1, 1).data[3]
    })
})
