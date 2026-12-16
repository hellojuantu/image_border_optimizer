const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../../../test-support/cartesian.cjs')
const {editor, drag, boardPanel} = require('../../../test-support/editor.cjs')

for (const {member, shortcut} of cartesian({
    member: ['Rectangle', 'Ellipse'],
    shortcut: ['Shift+F10', 'ContextMenu'],
})) {
    test(`a late image insert keeps ${shortcut} Unlock on the original group and restores ${member} row focus`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [340, 180], [440, 260])
        await page.keyboard.press('o')
        await drag(page, [520, 180], [620, 260])
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        await page.keyboard.press('Control+Shift+l')
        const locked = (await boardPanel(page)).layers
        assert.ok(locked.length === 2 && locked.every(layer => layer.locked))

        await page.evaluate(() => {
            const decode = Image.prototype.decode
            Image.prototype.decode = async function() {
                Image.prototype.decode = decode
                await decode.call(this)
                await new Promise(resolve => window.finishDecode = resolve)
            }
        })

        await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
        await page.waitForFunction(() => !!window.finishDecode)

        const row = page.getByRole('group', {name: 'Canvas objects'}).getByRole('button', {name: member, exact: true})
        await row.press(shortcut)
        const unlock = page.getByRole('menuitem', {name: 'Unlock', exact: true}).and(page.locator(':focus'))
        await unlock.waitFor()
        await page.evaluate(() => window.finishDecode())
        await page.getByRole('button', {name: 'tile.png', exact: true}).waitFor()
        await unlock.waitFor()
        await page.keyboard.press('Enter')
        await row.and(page.locator(':focus')).waitFor()

        const [image, ...group] = (await boardPanel(page)).layers
        assert.equal(image.source.name, 'tile.png')
        assert.ok(!image.locked)
        assert.deepEqual(group, locked.map(({locked, ...layer}) => layer))
        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers, [image, ...locked])
        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers, locked)
    })
}
