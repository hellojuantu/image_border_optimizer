const {test} = require('node:test')
const assert = require('node:assert/strict')
const {boardPanel, command, drag, editor} = require('../../../test-support/editor.cjs')
const {cartesian} = require('../../../test-support/cartesian.cjs')

for (const {tool, gesture} of cartesian({
    tool: [{key: 'r', type: 'rect'}, {key: 'd', type: 'diamond'}],
    gesture: [
        {direction: 'down-right', from: [340, 160], to: [460, 280], size: [120, 120]},
        {direction: 'up-left', from: [500, 340], to: [340, 240], size: [160, 100]},
    ],
})) {
    test(`a board decoded during drawing is rejected without disturbing the gesture and can be retried [${tool.type}, ${gesture.direction}]`, async t => {
        const source = await editor(t)
        await source.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
        await source.locator('.canvas-objects button').waitFor()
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
        await page.keyboard.press(tool.key)
        await page.mouse.move(...gesture.from)
        await page.mouse.down()
        await page.mouse.move(...gesture.to, {steps: 4})
        await page.evaluate(() => window.resumeDecode())
        await page.getByText('Finish the current action and open the board again.').waitFor()
        await page.mouse.up()
        const names = page.locator('.canvas-objects button')
        assert.equal(await names.count(), 1)
        const before = await boardPanel(page)
        const [shape] = before.layers
        assert.deepEqual([shape.type, shape.w, shape.h], [tool.type, ...gesture.size])
        await picker.setInputFiles(file)
        await names.filter({hasText: 'tile.png'}).waitFor()
        assert.equal((await boardPanel(page)).layers[0].source.name, 'tile.png')
        await page.keyboard.press('Control+z')
        assert.deepEqual(await boardPanel(page), before)
    })
}

for (const {trigger, failure} of cartesian({
    trigger: ['shortcut', 'menu'],
    failure: ['download URL', 'encoding'],
})) {
    test(`saving via ${trigger} reports ${failure} failure and a retry downloads the unchanged drawing`, async t => {
        const page = await editor(t)
        await page.keyboard.press('d')
        await drag(page, [320, 180], [470, 260])
        const original = await boardPanel(page)
        const downloads = []
        page.on('download', file => downloads.push(file.suggestedFilename()))
        await page.evaluate(stage => {
            if (stage === 'encoding') {
                const originalBlob = window.Blob
                window.Blob = function() {
                    window.Blob = originalBlob
                    throw new Error('Cannot encode board')
                }

                return
            }

            const create = URL.createObjectURL
            URL.createObjectURL = () => {
                URL.createObjectURL = create
                throw new Error('Cannot create download URL')
            }
        }, failure)

        if (trigger === 'shortcut') {
            await page.keyboard.press('Control+s')
        } else {
            await command(page, 'Save board')
        }

        await page.getByText('Could not save this board.').waitFor()
        assert.deepEqual(downloads, [])
        assert.deepEqual(await boardPanel(page), original)
        assert.deepEqual(downloads, ['Whiteboard.board'])
    })
}
