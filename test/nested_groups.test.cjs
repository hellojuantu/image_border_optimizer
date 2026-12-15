const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag} = require('../test-support/editor.cjs')

async function nestedGroup(t, innerSize = 2, depth = 2) {
    const page = await editor(t)
    for (let i = 0; i < innerSize + depth - 1; i++) {
        const x = 300 + i % 3 * 180
        const y = 240 + Math.floor(i / 3) * 180
        await page.keyboard.press('r')
        await drag(page, [x, y], [x + 100, y + 80])
        if (i + 1 >= innerSize) {
            await page.keyboard.press('Control+a')
            await page.keyboard.press('Control+g')
        }
    }

    return page
}

const selected = page => page.locator('.canvas-objects button[aria-pressed=true]').count()

async function checkInnerGroup(page, count, innerSize) {
    for (let size = count; size >= innerSize; size--) {
        await page.keyboard.press('Control+Shift+g')
        await page.keyboard.press('Escape')
        await page.locator('.canvas-objects button').last().press('Space')
        assert.equal(await selected(page), size === innerSize ? 1 : size - 1)
    }
}

for (const {innerSize, depth} of cartesian({
    innerSize: [2, 3],
    depth: [2, 3],
})) {
    test(`ungroup removes one level at a time after undo, reload and board import [${depth} levels, ${innerSize} inner members]`, async t => {
        const count = innerSize + depth - 1
        const page = await nestedGroup(t, innerSize, depth)
        await page.keyboard.press('Control+Shift+g')
        await page.keyboard.press('Control+z')
        await page.reload()
        await page.locator('.canvas-objects button').nth(count - 1).waitFor()
        await page.mouse.click(300, 280)
        assert.equal(await selected(page), count)
        const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')])
        const buffer = await readFile(await download.path())
        await checkInnerGroup(page, count, innerSize)
        const reopened = await editor(t)
        await reopened.locator('#board-upload').setInputFiles({name: 'nested.board', mimeType: 'application/octet-stream', buffer})
        await reopened.locator('.canvas-objects button').nth(count - 1).waitFor()
        await reopened.locator('.canvas-objects button').last().press('Space')
        assert.equal(await selected(reopened), count)
        await checkInnerGroup(reopened, count, innerSize)
    })
}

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
