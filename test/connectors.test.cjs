const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, choose} = require('../test-support/editor.cjs')

async function draw(page, key, from, to) {
    await page.keyboard.press(key)
    await drag(page, from, to)
}

async function connect(page, from = [405, 200], to = [695, 200], route) {
    await draw(page, 'r', [300, 160], [400, 240])
    await draw(page, 'r', [700, 160], [800, 240])
    await page.keyboard.press('a')
    if (route) {
        await choose(page, 'Route', route)
    }

    await drag(page, from, to)
    assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Arrow', 'Rectangle', 'Rectangle'])
}

async function verifyInk(page, ink, blank) {
    await page.keyboard.press('Escape')
    const points = [...ink, ...blank]
    const alpha = await page.locator('#id-canvas').evaluate(async (canvas, points) => {
        await new Promise(requestAnimationFrame)
        const context = canvas.getContext('2d')
        return points.map(([x, y]) => context.getImageData(x, y, 1, 1).data[3])
    }, points)

    points.forEach(([x, y], i) => assert.equal(alpha[i] > 0, i < ink.length, 'connector pixel at ' + x + ', ' + y))
}

async function pickArrow(page, x, y) {
    await page.locator('#id-canvas').click({position: {x, y}})
    assert.deepEqual(await page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts(), ['Arrow'])
}

test('arrows meet the outlines and track moves, resizes, undo and reload', async t => {
    const page = await editor(t)
    await connect(page)
    await verifyInk(page, [[407, 200], [692, 200]], [[380, 200], [403, 200], [697, 200], [720, 200]])
    await pickArrow(page, 550, 200)
    await drag(page, [350, 160], [430, 160])
    await verifyInk(page, [[490, 200]], [[440, 200]])
    await page.locator('#id-canvas').click({position: {x: 750, y: 160}})
    await drag(page, [700, 160], [640, 160])
    await verifyInk(page, [[630, 200]], [[665, 200]])
    await page.keyboard.press('Control+z')
    await verifyInk(page, [[665, 200]], [[440, 200]])
    await page.reload()
    await page.locator('.canvas-objects button').nth(2).waitFor()
    await drag(page, [750, 160], [850, 160])
    await verifyInk(page, [[740, 200]], [[440, 200], [820, 200]])
    await pickArrow(page, 740, 200)
})

test('a dragged endpoint detaches, rebinds, and stays fixed when its target is deleted', async t => {
    const page = await editor(t)
    await connect(page, [405, 200], [695, 200])
    await drag(page, [694, 200], [590, 200])
    await drag(page, [750, 160], [850, 160])
    await verifyInk(page, [[575, 200]], [[630, 200]])
    await pickArrow(page, 550, 200)
    await drag(page, [590, 200], [795, 200])
    await drag(page, [850, 160], [750, 160])
    await verifyInk(page, [[680, 200]], [[735, 200]])
    await page.locator('#id-canvas').click({position: {x: 750, y: 160}})
    await page.keyboard.press('Delete')
    await page.locator('.canvas-objects button').nth(2).waitFor({state: 'detached'})
    await verifyInk(page, [[690, 200]], [[710, 200]])
    await page.keyboard.press('Control+z')
    assert.equal(await page.locator('.canvas-objects button').count(), 3)
    await drag(page, [750, 160], [850, 160])
    await verifyInk(page, [[730, 200]], [[820, 200]])
    await drag(page, [550, 200], [550, 330])
    await drag(page, [850, 160], [750, 160])
    await verifyInk(page, [[440, 330], [730, 330]], [[555, 200]])
})

test('moving a copied diagram remaps both arrow ends independently of the original', async t => {
    const page = await editor(t)
    await connect(page)
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Control+d')
    await drag(page, [566, 216], [550, 410])
    await verifyInk(page, [[550, 410], [550, 200]], [[550, 216]])
    await drag(page, [750, 370], [850, 370])
    await drag(page, [350, 160], [430, 160])
    await verifyInk(page, [[740, 410], [440, 410], [550, 200]], [[740, 200], [440, 200]])
    await page.reload()
    await page.locator('.canvas-objects button').nth(5).waitFor()
    await drag(page, [350, 370], [440, 370])
    await verifyInk(page, [[510, 410], [490, 200]], [[490, 410]])
})

test('diagonal connectors attach to ellipses and diamonds along the actual outlines', async t => {
    const page = await editor(t)
    await draw(page, 'o', [300, 150], [400, 250])
    await draw(page, 'd', [600, 450], [700, 550])
    await draw(page, 'a', [390, 240], [620, 470])
    await verifyInk(page, [[395, 245], [612, 462]], [[375, 225], [635, 485]])
    await pickArrow(page, 395, 245)
    await drag(page, [675, 525], [775, 425])
    await verifyInk(page, [[550, 300]], [[550, 400]])
    await pickArrow(page, 550, 300)
})

test('an arrow drawn inside one shape keeps both endpoints inside that shape', async t => {
    const page = await editor(t)
    await draw(page, 'r', [300, 160], [520, 300])
    await draw(page, 'a', [360, 200], [460, 250])
    await verifyInk(page, [[370, 205], [410, 225], [450, 245]], [[480, 258], [515, 272]])
    await pickArrow(page, 410, 225)
    await page.reload()
    await page.locator('.canvas-objects button').nth(1).waitFor()
    await pickArrow(page, 410, 225)
    await drag(page, [300, 260], [400, 320])
    await verifyInk(page, [[510, 285]], [[410, 225]])
})

test('a grouped nudge is one edit and preserves bindings after ungrouping', async t => {
    const page = await editor(t)
    await connect(page)
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Control+g')
    await page.keyboard.press('Shift+ArrowDown')
    await verifyInk(page, [[550, 210]], [[550, 200]])
    await page.keyboard.press('Control+z')
    await verifyInk(page, [[550, 200]], [[550, 210]])
    await page.keyboard.press('Control+y')
    await page.locator('#id-canvas').click({position: {x: 550, y: 210}})
    assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 3)
    await page.keyboard.press('Control+Shift+g')
    await page.keyboard.press('Escape')
    await drag(page, [750, 170], [850, 170])
    await verifyInk(page, [[745, 210]], [[745, 200]])
})

test('elbow and loopback shafts stay selectable and follow the nodes after a reload', async t => {
    const page = await editor(t)
    await connect(page, [350, 200], [750, 200], 'Loopback')
    await verifyInk(page, [[350, 265], [550, 336], [750, 270]], [[550, 200]])
    await drag(page, [750, 160], [850, 240])
    await verifyInk(page, [[850, 350], [550, 416]], [[550, 336]])
    await page.reload()
    await page.locator('.canvas-objects button').nth(2).waitFor()
    await pickArrow(page, 550, 416)
    await choose(page, 'Route', 'Elbow')
    await verifyInk(page, [[500, 200], [600, 242], [720, 280]], [[550, 416]])
    await pickArrow(page, 600, 242)
    await choose(page, 'Route', 'Straight')
    await verifyInk(page, [[600, 240]], [[500, 200]])
})

for (const {pattern, arrow} of cartesian({
    pattern: ['Solid', 'Dashed', 'Dotted'],
    arrow: [
        {
            length: 400,
            from: [350, 200],
            to: [750, 200],
            ink: [[722, 187], [722, 212], [735, 193], [735, 206]],
            blank: [[716, 185], [716, 215]],
        },
        {
            length: 30,
            from: [450, 210],
            to: [480, 210],
            ink: [[467, 203], [467, 217]],
            blank: [[461, 201], [461, 219]],
        },
    ],
})) {
    test(`${pattern} arrows of length ${arrow.length} retain two solid wings at a normal stroke width`, async t => {
        const page = await editor(t)
        await draw(page, 'a', arrow.from, arrow.to)
        await page.locator('.canvas-objects button').press('Space')
        await page.getByTitle(pattern, {exact: true}).click()
        await verifyInk(page, arrow.ink, arrow.blank)
    })
}

test('short and elbow connectors keep distinct wings without crossing the bend', async t => {
    const page = await editor(t)
    await draw(page, 'a', [450, 210], [480, 210])
    await verifyInk(page, [[467, 203], [467, 217]], [[461, 201], [461, 219]])
    await draw(page, 'a', [550, 250], [636, 320])
    await choose(page, 'Route', 'Elbow')
    await verifyInk(page, [[616, 310], [616, 329]], [[590, 301], [590, 339]])
})
