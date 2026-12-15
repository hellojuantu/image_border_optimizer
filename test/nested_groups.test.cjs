const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag} = require('../test-support/editor.cjs')

async function nestedGroup(t) {
    const page = await editor(t)
    for (const x of [300, 480, 660]) {
        await page.keyboard.press('r')
        await drag(page, [x, 240], [x + 100, 320])
        if (x !== 300) {
            await page.keyboard.press('Control+a')
            await page.keyboard.press('Control+g')
        }
    }

    return page
}

const selected = page => page.locator('.canvas-objects button[aria-pressed=true]').count()

async function checkInnerGroup(page) {
    await page.keyboard.press('Control+Shift+g')
    await page.keyboard.press('Escape')
    await page.locator('.canvas-objects button').last().press('Space')
    assert.equal(await selected(page), 2)
    await page.keyboard.press('Control+Shift+g')
    await page.keyboard.press('Escape')
    await page.locator('.canvas-objects button').last().press('Space')
    assert.equal(await selected(page), 1)
}

test('ungroup removes one level at a time after undo, reload and board import', async t => {
    const page = await nestedGroup(t)
    await page.keyboard.press('Control+Shift+g')
    await page.keyboard.press('Control+z')
    await page.reload()
    await page.locator('.canvas-objects button').nth(2).waitFor()
    await page.mouse.click(300, 280)
    assert.equal(await selected(page), 3)
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')])
    const buffer = await readFile(await download.path())
    await checkInnerGroup(page)
    const reopened = await editor(t)
    await reopened.locator('#board-upload').setInputFiles({name: 'nested.board', mimeType: 'application/octet-stream', buffer})
    await reopened.locator('.canvas-objects button').nth(2).waitFor()
    await reopened.locator('.canvas-objects button').last().press('Space')
    assert.equal(await selected(reopened), 3)
    await checkInnerGroup(reopened)
})

for (const {method, target} of cartesian({
    method: ['Control+d', 'Alt drag'],
    target: [
        {name: 'subgroup', x: 316, count: 2},
        {name: 'outer member', x: 676, count: 1},
    ],
})) {
    test(`${method} keeps selection and membership independent when deleting the copied ${target.name}`, async t => {
        const page = await nestedGroup(t)
        if (method === 'Control+d') {
            await page.keyboard.press('Control+d')
            await drag(page, [350, 285], [350, 460])
        } else {
            await page.keyboard.down('Alt')
            await drag(page, [350, 280], [366, 471])
            await page.keyboard.up('Alt')
        }

        await page.keyboard.press('Control+Shift+g')
        await page.keyboard.press('Escape')
        await page.mouse.click(300, 280)
        assert.equal(await selected(page), 3)
        await page.keyboard.press('Control+Shift+g')
        await page.keyboard.press('Escape')
        await page.mouse.click(target.x, 460)
        assert.equal(await selected(page), target.count)
        await page.keyboard.press('Delete')
        await page.locator('.canvas-objects button').nth(6 - target.count).waitFor({state: 'detached'})
        assert.equal(await page.locator('.canvas-objects button').count(), 6 - target.count)
    })
}
