const {test} = require('node:test')
const assert = require('node:assert/strict')
const {boardPanel, command, drag, editor, setGrid} = require('../../../test-support/editor.cjs')

test('one undo removes both imported canvases and preserves the empty gridded original', async t => {
    const source = await editor(t)
    await source.keyboard.press('r')
    await drag(source, [320, 180], [470, 260])
    await command(source, 'New canvas')
    await source.keyboard.press('o')
    await drag(source, [350, 200], [510, 300])
    const [file] = await Promise.all([source.waitForEvent('download'), command(source, 'Save board')])

    const page = await editor(t)
    await setGrid(page, 'Dots')
    const original = {name: 'Whiteboard.png', paper: {grid: true, color: '#ffffff'}, layers: []}
    const names = page.locator('.image-name')
    const order = ['Whiteboard.png', 'Whiteboard.png', 'Canvas 2.png']
    const labels = page.locator('.layer-label')
    await page.locator('#board-upload').setInputFiles(await file.path())
    await names.nth(2).waitFor()
    assert.deepEqual(await names.allInnerTexts(), order)
    assert.equal(await names.last().getAttribute('aria-current'), 'true')
    assert.deepEqual(await labels.allInnerTexts(), ['Ellipse'])

    await page.keyboard.press('Control+z')
    assert.deepEqual(await names.allInnerTexts(), [original.name])
    assert.deepEqual(await boardPanel(page), original)
    await page.keyboard.press('Control+Shift+z')
    assert.deepEqual(await names.allInnerTexts(), order)
    assert.equal(await names.first().getAttribute('aria-current'), 'true')

    await page.reload()
    await names.nth(2).waitFor()
    assert.deepEqual(await names.allInnerTexts(), order)
    assert.deepEqual(await boardPanel(page), original)
    await names.nth(1).click()
    assert.deepEqual(await labels.allInnerTexts(), ['Rectangle'])
    await names.last().click()
    assert.deepEqual(await labels.allInnerTexts(), ['Ellipse'])
})

test('a board decoded during drawing is rejected without disturbing the gesture and can be retried', async t => {
    const source = await editor(t)
    await source.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
    await source.locator('.layer-label').waitFor()
    const [download] = await Promise.all([source.waitForEvent('download'), source.keyboard.press('Control+s')])
    const file = await download.path()

    const page = await editor(t, () => {
        const decode = Image.prototype.decode
        Image.prototype.decode = async function() {
            Image.prototype.decode = decode
            await decode.call(this)
            await new Promise(resolve => window.resumeDecode = resolve)
        }
    })

    const picker = page.locator('#board-upload')
    await picker.setInputFiles(file)
    await page.waitForFunction(() => !!window.resumeDecode)
    await page.keyboard.press('r')
    await page.mouse.move(340, 160)
    await page.mouse.down()
    await page.mouse.move(460, 280, {steps: 4})
    await page.evaluate(() => window.resumeDecode())
    await page.getByText('Finish the current action and open the board again.').waitFor()
    await page.mouse.up()
    const names = page.locator('.image-name')
    assert.equal(await names.count(), 1)
    const before = await boardPanel(page)
    const [rect] = before.layers
    assert.deepEqual([rect.type, rect.w, rect.h], ['rect', 120, 120])
    await picker.setInputFiles(file)
    await names.nth(1).waitFor()
    assert.equal((await boardPanel(page)).layers[0].source.name, 'tile.png')
    await page.keyboard.press('Control+z')
    assert.deepEqual(await boardPanel(page), before)
})

test('a failed board save reports an error and a retry downloads the unchanged drawing', async t => {
    const page = await editor(t)
    await page.keyboard.press('d')
    await drag(page, [320, 180], [470, 260])
    const original = await boardPanel(page)
    const downloads = []
    page.on('download', file => downloads.push(file.suggestedFilename()))
    await page.evaluate(() => {
        const create = URL.createObjectURL
        URL.createObjectURL = () => {
            URL.createObjectURL = create
            throw new Error('Cannot create download URL')
        }
    })

    await page.keyboard.press('Control+s')
    await page.getByText('Could not save this board.').waitFor()
    assert.deepEqual(downloads, [])
    assert.deepEqual(await boardPanel(page), original)
    assert.deepEqual(downloads, ['Whiteboard.board'])
})
