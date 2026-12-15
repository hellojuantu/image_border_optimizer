const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, setZoom} = require('../test-support/editor.cjs')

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

for (const {x, deviceScaleFactor} of cartesian({x: [411, 412], deviceScaleFactor: [1, 1.5, 2]})) {
    test(`Alt+Shift locks a 45 degree drag from x=${x} horizontally at 150% zoom and DPR ${deviceScaleFactor}`, async t => {
        const page = await editor(t, null, {deviceScaleFactor, viewport: {width: 1280, height: 800}})
        await setZoom(page, 150)
        await page.keyboard.press('r')
        await drag(page, [320, 180], [560, 300])
        await page.keyboard.down('Alt')
        await page.keyboard.down('Shift')
        await drag(page, [x, 180], [x + 10, 190], 1)
        await page.keyboard.up('Shift')
        await page.keyboard.up('Alt')
        const [copy, source] = await layers(page)
        assert.equal(copy.y, source.y)
        assert.ok(Math.abs((copy.x - source.x) * 1.5 - 10) < 1e-9)
    })
}

async function startLateAltDrag(page, distance) {
    await page.mouse.move(350, 200)
    await page.mouse.down()
    await page.mouse.move(355, 200)
    await page.keyboard.down('Alt')
    await page.mouse.move(350 + distance, 200)
}

for (const [distance, expected] of [[8, [308]], [10, [310, 300]]]) {
    test(`Alt pressed after moving five pixels continues the drag to ${distance}px`, async t => {
        const page = await rectangle(t)
        await startLateAltDrag(page, distance)
        await page.mouse.up()
        await page.keyboard.up('Alt')
        assert.deepEqual((await layers(page)).map(shape => shape.x), expected)
        await page.keyboard.press('Control+z')
        assert.deepEqual((await layers(page)).map(shape => shape.x), [300])
    })
}

test('Escape restores the original when Alt is pressed mid-drag below the copy threshold', async t => {
    const page = await rectangle(t)
    const before = await layers(page)
    await startLateAltDrag(page, 8)
    await page.keyboard.press('Escape')
    await page.mouse.up()
    await page.keyboard.up('Alt')
    assert.deepEqual(await layers(page), before)
    await page.keyboard.press('Control+z')
    assert.equal(await page.locator('.canvas-objects button').count(), 0)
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

for (const {action, altTiming} of cartesian({
    action: ['Escape', 'pointercancel', 'lostpointercapture'],
    altTiming: ['before', 'during'],
})) {
    test(`${action} restores selection and history after pressing Alt ${altTiming} the drag`, async t => {
        const page = await rectangle(t)
        if (altTiming === 'before') {
            await page.keyboard.down('Alt')
            await page.mouse.move(350, 200)
            await page.mouse.down()
            await page.mouse.move(550, 200)
        } else {
            await startLateAltDrag(page, 200)
        }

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
