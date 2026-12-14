const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {editor, drag} = require('../test-support/editor.cjs')

async function layers(page) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')])
    const bytes = await readFile(await download.path())
    return JSON.parse(bytes.subarray(4, 4 + bytes.readUInt32BE(0))).layers
}

async function rectangle(t) {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [300, 160], [400, 240])
    return page
}

test('Alt-drag leaves the original in place, selects one copy and ignores clicks and resize handles', async t => {
    const page = await rectangle(t)
    await page.keyboard.down('Alt')
    await page.mouse.click(350, 200)
    await drag(page, [350, 200], [351, 200])
    await drag(page, [400, 240], [410, 250])
    assert.equal(await page.locator('.canvas-objects button').count(), 1)
    await drag(page, [350, 200], [540, 320])
    await page.keyboard.up('Alt')
    await page.keyboard.press('ArrowRight')
    const shapes = await layers(page)
    assert.deepEqual(shapes.map(({x, y, w, h}) => [x, y, w, h]), [[481, 270, 120, 100], [290, 150, 120, 100]])
})

test('pressing Alt during a group drag restores originals and duplicates internal bindings in one undo step', async t => {
    const page = await rectangle(t)
    await page.keyboard.press('r')
    await drag(page, [700, 160], [800, 240])
    await page.keyboard.press('a')
    await drag(page, [350, 200], [750, 200])
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Control+g')
    const before = await layers(page)
    await page.mouse.move(350, 200)
    await page.mouse.down()
    await page.mouse.move(350, 260)
    await page.keyboard.down('Alt')
    await page.mouse.move(350, 320)
    await page.keyboard.up('Alt')
    await page.mouse.move(350, 400)
    await page.mouse.up()
    const after = await layers(page)
    assert.deepEqual(after.slice(3), before)
    const [arrow, right, left] = after
    assert.notDeepEqual(arrow.groupIds, before[0].groupIds)
    assert.deepEqual(arrow.groupIds, left.groupIds)
    assert.deepEqual(arrow.groupIds, right.groupIds)
    assert.notEqual(left.nodeId, before[2].nodeId)
    assert.deepEqual(arrow.fromBinding, {...before[0].fromBinding, nodeId: left.nodeId})
    assert.deepEqual(arrow.toBinding, {...before[0].toBinding, nodeId: right.nodeId})
    assert.deepEqual([left.y, right.y, arrow.fromY, arrow.toY], [360, 360, 400, 400])
    await page.keyboard.press('Control+z')
    assert.deepEqual(await layers(page), before)
    await page.keyboard.press('Control+y')
    assert.deepEqual(await layers(page), after)
})

for (const action of ['Escape', 'pointercancel', 'lostpointercapture']) {
    test(action + ' removes the drag copy and restores selection without adding undo history', async t => {
        const page = await rectangle(t)
        await page.keyboard.down('Alt')
        await page.mouse.move(350, 200)
        await page.mouse.down()
        await page.mouse.move(550, 200)
        assert.equal(await page.locator('.canvas-objects button').count(), 2)
        await page.keyboard.up('Alt')
        if (action === 'Escape') {
            await page.keyboard.press(action)
        } else {
            await page.locator('#id-canvas').dispatchEvent(action, {pointerId: 1, isPrimary: true, pointerType: 'mouse'})
        }

        await page.mouse.up()
        await page.locator('.canvas-objects button').nth(1).waitFor({state: 'detached'})
        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 1)
        await page.keyboard.press('Control+z')
        assert.equal(await page.locator('.canvas-objects button').count(), 0)
    })
}
