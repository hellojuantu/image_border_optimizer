const {test} = require('node:test')
const assert = require('node:assert/strict')
const {setWidth, setZoom, boardPanel, editor, drag} = require('../test-support/editor.cjs')

function tool(page, name) {
    return page.getByRole('group', {name: 'Drawing tools'}).getByRole('button', {name, exact: true}).click()
}

test('pen strokes remain separate, editable layers after a resize and reload', async t => {
    const page = await editor(t)
    await tool(page, 'Pen')
    await setWidth(page, 4)
    await drag(page, [360, 180], [440, 260])
    await drag(page, [360, 260], [440, 180])
    const rows = page.locator('.canvas-objects button')
    assert.deepEqual(await rows.allInnerTexts(), ['Pen stroke', 'Pen stroke'])
    await tool(page, 'Select')
    const canvas = page.locator('#id-canvas')
    await canvas.click({position: {x: 375, y: 220}})
    assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 0)
    await canvas.click({position: {x: 375, y: 195}})
    assert.equal(await rows.last().getAttribute('aria-pressed'), 'true')
    await drag(page, [440, 260], [520, 260])
    await setWidth(page, 1)
    await page.reload()
    await rows.last().press('Space')
    assert.deepEqual((await boardPanel(page)).layers.map(layer => layer.w), [80, 160])
    assert.equal(await page.getByRole('button', {name: '1 px'}).getAttribute('aria-pressed'), 'true')
    await rows.first().press('Space')
    assert.equal(await page.getByRole('button', {name: '4 px'}).getAttribute('aria-pressed'), 'true')
})

test('diamond corners miss and a continuous eraser gesture removes crossed layers', async t => {
    const page = await editor(t)
    await tool(page, 'Diamond')
    await drag(page, [320, 140], [420, 240])
    await tool(page, 'Pen')
    await drag(page, [490, 140], [490, 240])
    await tool(page, 'Eraser')
    await page.locator('#id-canvas').click({position: {x: 325, y: 145}})
    const rows = page.locator('.canvas-objects button')
    assert.deepEqual(await rows.allInnerTexts(), ['Pen stroke', 'Diamond'])
    await drag(page, [300, 180], [540, 180], 1)
    await rows.first().waitFor({state: 'detached'})
    await page.keyboard.press('Control+z')
    await rows.nth(1).waitFor()
    assert.deepEqual(await rows.allInnerTexts(), ['Pen stroke', 'Diamond'])
})

test('duplicate preserves grouping and arrow keys nudge only the copies', async t => {
    const page = await editor(t)
    await tool(page, 'Diamond')
    await drag(page, [310, 160], [380, 240])
    await tool(page, 'Pen')
    await drag(page, [410, 180], [480, 210])
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Control+g')
    await page.keyboard.press('Control+d')
    await page.keyboard.press('Shift+ArrowRight')
    await page.keyboard.press('ArrowLeft')
    const rows = page.locator('.canvas-objects button')
    assert.deepEqual(await rows.allInnerTexts(), ['Pen stroke', 'Diamond', 'Pen stroke', 'Diamond'])
    await rows.first().press('Space')
    assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 2)
    const [penCopy, diamondCopy, pen, diamond] = (await boardPanel(page)).layers
    assert.deepEqual([pen.x, diamond.x], [410, 310])
    assert.deepEqual([penCopy.x, diamondCopy.x], [pen.x + 25, diamond.x + 25])
    assert.equal(pen.groupIds.length, 1)
    assert.equal(penCopy.groupIds.length, 1)
    assert.equal(pen.groupIds[0], diamond.groupIds[0])
    assert.equal(penCopy.groupIds[0], diamondCopy.groupIds[0])
    assert.notEqual(penCopy.groupIds[0], pen.groupIds[0])
})

test('a pen tap is selectable and can be dragged as a single mark', async t => {
    const page = await editor(t)
    const canvas = page.locator('#id-canvas')
    await tool(page, 'Pen')
    await canvas.click({position: {x: 340, y: 170}})
    await tool(page, 'Select')
    await canvas.click({position: {x: 340, y: 170}})
    assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').innerText(), 'Pen stroke')
    const [mark] = (await boardPanel(page)).layers
    await drag(page, [340, 170], [410, 170])
    assert.equal((await boardPanel(page)).layers[0].x, mark.x + 70)
    await tool(page, 'Eraser')
    await canvas.click({position: {x: 410, y: 170}})
    await page.locator('.canvas-objects button').waitFor({state: 'detached'})
})

test('Shift draws squares and snaps a near-horizontal line onto its axis', async t => {
    const page = await editor(t)
    await tool(page, 'Rectangle')
    await page.keyboard.down('Shift')
    await drag(page, [320, 140], [440, 200])
    await page.keyboard.up('Shift')
    const [square] = (await boardPanel(page)).layers
    assert.deepEqual([square.w, square.h], [120, 120])
    await tool(page, 'Line')
    await page.keyboard.down('Shift')
    await drag(page, [320, 310], [490, 325])
    await page.keyboard.up('Shift')
    await page.keyboard.press('Escape')
    await page.locator('#id-canvas').click({position: {x: 435, y: 310}})
    assert.deepEqual(await page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts(), ['Line'])
})

for (const name of ['Rectangle', 'Ellipse', 'Diamond']) {
    test(name + ' picks the outline until selected, filled or labeled', async t => {
        const page = await editor(t)
        const canvas = page.locator('#id-canvas')
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        const cursor = async (x, y) => {
            await canvas.hover({position: {x, y}})
            return canvas.evaluate(node => getComputedStyle(node).cursor)
        }

        await tool(page, name)
        await drag(page, [400, 200], [640, 400])
        await page.keyboard.press('Escape')
        assert.equal(await cursor(520, 300), 'default')
        await canvas.click({position: {x: 520, y: 300}})
        assert.equal(await selected.count(), 0)
        await drag(page, [500, 280], [540, 320])
        assert.equal(await selected.count(), 0)
        assert.equal((await boardPanel(page)).layers[0].x, 400)

        assert.equal(await cursor(520, 197), 'move')
        await drag(page, [520, 200], [550, 210])
        assert.deepEqual(await selected.allInnerTexts(), [name])
        assert.equal(await cursor(550, 310), 'move')
        await drag(page, [550, 310], [570, 330])
        const [moved] = (await boardPanel(page)).layers
        assert.deepEqual([moved.x, moved.y], [450, 230])

        await page.getByRole('button', {name: 'Fill Sky'}).click()
        await page.keyboard.press('Escape')
        assert.equal(await cursor(570, 227), 'move')
        assert.equal(await cursor(570, 330), 'move')
        await drag(page, [570, 330], [580, 350])
        assert.equal((await boardPanel(page)).layers[0].x, 460)
        await page.getByRole('button', {name: 'Fill Clear'}).click()
        await page.keyboard.press('Escape')
        assert.equal(await cursor(580, 350), 'default')
        await canvas.dblclick({position: {x: 580, y: 350}})
        await page.locator('#id-text').fill('Ready?')
        await page.keyboard.press('Escape')
        await page.keyboard.press('Escape')
        assert.equal(await cursor(580, 320), 'move')
        await canvas.click({position: {x: 580, y: 320}})
        assert.deepEqual(await selected.allInnerTexts(), ['Ready?'])
    })
}

test('an arrow behind a hollow ellipse can be picked through its empty interior', async t => {
    const page = await editor(t)
    await tool(page, 'Arrow')
    await drag(page, [310, 300], [650, 300])
    await tool(page, 'Ellipse')
    await drag(page, [430, 200], [710, 400])
    await page.keyboard.press('Escape')
    await page.locator('#id-canvas').click({position: {x: 550, y: 300}})
    assert.deepEqual(await page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts(), ['Arrow'])
})

test('the stroke hit area stays in screen pixels across zoom and fill changes', async t => {
    const page = await editor(t)
    const canvas = page.locator('#id-canvas')
    for (const zoom of [50, 200]) {
        await setZoom(page, zoom)
        await tool(page, 'Rectangle')
        await drag(page, [400, 200], [640, 400])
        const layer = page.locator('.canvas-objects button')
        for (const name of ['Fill Clear', 'Fill Sky']) {
            await page.getByRole('button', {name}).click()
            await page.keyboard.press('Escape')
            for (const [y, expected] of [[190, 'default'], [197, 'move']]) {
                await canvas.hover({position: {x: 520, y}})
                assert.equal(await canvas.evaluate(node => getComputedStyle(node).cursor), expected)
            }

            await layer.press('Space')
        }

        await page.keyboard.press('Delete')
        await layer.waitFor({state: 'detached'})
    }
})
