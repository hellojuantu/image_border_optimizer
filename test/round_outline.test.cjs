const {test} = require('node:test')
const assert = require('node:assert/strict')
const {boardPanel, choose, drag, editor} = require('../test-support/editor.cjs')
const {inkBounds} = require('../test-support/ink_bounds.cjs')

test('a tight marquee encloses the rotated hollow outline only with rounded corners', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await page.getByRole('button', {name: 'Round', exact: true}).click()
    await drag(page, [400, 240], [600, 320])
    await drag(page, [500, 216], [564, 216])
    await page.keyboard.press('Escape')

    const selected = page.locator('.canvas-objects button[aria-pressed=true]')
    await page.mouse.click(500, 280)
    assert.equal(await selected.count(), 0)
    const [left, top, right, bottom] = await inkBounds(page, {x: 390, y: 170, width: 220, height: 220})
    const start = [390 + left - 2, 170 + top - 2]
    const end = [390 + right + 2, 170 + bottom + 2]
    await drag(page, start, [end[0] - 5, end[1]])
    assert.equal(await selected.count(), 0)
    await drag(page, start, end)
    assert.equal(await selected.count(), 1)
    await page.getByRole('button', {name: 'Sharp', exact: true}).click()
    await page.keyboard.press('Escape')
    await drag(page, start, end)
    assert.equal(await selected.count(), 0)
})

async function rotatedSquare(t) {
    const page = await editor(t)
    await page.keyboard.press('r')
    await page.getByRole('button', {name: 'Round', exact: true}).click()
    await page.getByRole('button', {name: 'Fill Sky'}).click()
    await drag(page, [400, 200], [560, 360])
    await drag(page, [480, 176], [584, 176])
    await page.keyboard.press('Escape')
    return page
}

test('the transparent cutout can attract a straight arrow without binding it inside', async t => {
    const page = await rotatedSquare(t)
    await page.keyboard.press('a')
    await drag(page, [290, 140], [480, 171])
    await page.keyboard.press('a')
    await drag(page, [290, 300], [480, 200])
    const [inside, near, square] = (await boardPanel(page)).layers
    assert.equal(near.toBinding.nodeId, square.nodeId)
    assert.equal(near.toBinding.mode, 'orbit')
    const radius = 32 + square.border / 2
    const top = 280 - (80 - radius) * Math.SQRT2 - radius
    assert.ok(Math.abs(top - near.toY - 5 - square.border / 2) < 0.01)
    assert.equal(inside.toBinding.mode, 'inside')
    assert.deepEqual([inside.toX, inside.toY].map(Math.round), [480, 200])
})

test('a straight arrow extends horizontally to the rounded corner gap after a board round trip', async t => {
    const source = await editor(t)
    await source.keyboard.press('r')
    await source.getByRole('button', {name: 'Round', exact: true}).click()
    await drag(source, [500, 250], [660, 410])
    await source.keyboard.press('a')
    await drag(source, [400, 250], [500, 250])
    const [file] = await Promise.all([source.waitForEvent('download'), source.keyboard.press('Control+s')])
    const page = await editor(t)
    await page.locator('#board-upload').setInputFiles(await file.path())
    await page.locator('.canvas-objects button').nth(1).waitFor()

    const [arrow, square] = (await boardPanel(page)).layers
    assert.equal(arrow.toBinding.mode, 'orbit')
    assert.equal(arrow.toBinding.nodeId, square.nodeId)
    assert.equal(arrow.toY, 250)
    assert.ok(arrow.toX > 500 && arrow.toX < 533)
    assert.ok(Math.abs(Math.hypot(533 - arrow.toX, 283 - arrow.toY) - 39) < 0.01)
})

for (const route of ['Straight', 'Elbow']) {
    test(route + ' arrow follows the rounded corner with the usual gap', async t => {
        const page = await rotatedSquare(t)
        await page.keyboard.press('a')
        if (route === 'Elbow') {
            await choose(page, 'Route', route)
        }

        await drag(page, [480, 110], [480, 171])
        const [arrow, square] = (await boardPanel(page)).layers
        const radius = 32 + square.border / 2
        const top = 280 - (80 - radius) * Math.SQRT2 - radius
        assert.equal(arrow.toBinding.mode, 'orbit')
        assert.ok(Math.abs(arrow.toX - 480) < 0.01)
        assert.ok(Math.abs(top - arrow.toY - 5 - square.border / 2) < 0.01)
    })
}
