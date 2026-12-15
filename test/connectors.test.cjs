const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, choose, boardPanel} = require('../test-support/editor.cjs')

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

for (const {move, resize} of cartesian({move: [80, 110], resize: [60, 100]})) {
    test(`arrows meet the outlines and track moves, resizes, undo and reload [move=${move}, resize=${resize}]`, async t => {
        const page = await editor(t)
        const movedEdge = 400 + move
        const resizedEdge = 700 - resize
        await connect(page)
        await verifyInk(page, [[407, 200], [692, 200]], [[380, 200], [403, 200], [697, 200], [720, 200]])
        await pickArrow(page, 550, 200)
        await drag(page, [350, 160], [350 + move, 160])
        await verifyInk(page, [[movedEdge + 10, 200]], [[movedEdge - 40, 200]])
        await page.locator('#id-canvas').click({position: {x: 750, y: 160}})
        await drag(page, [700, 160], [resizedEdge, 160])
        await verifyInk(page, [[resizedEdge - 10, 200]], [[resizedEdge + 25, 200]])
        await page.keyboard.press('Control+z')
        await verifyInk(page, [[resizedEdge + 25, 200]], [[movedEdge - 40, 200]])
        await page.reload()
        await page.locator('.canvas-objects button').nth(2).waitFor()
        await drag(page, [750, 160], [850, 160])
        await verifyInk(page, [[740, 200]], [[movedEdge - 40, 200], [820, 200]])
        await pickArrow(page, 740, 200)
    })
}

for (const {freeX, move} of cartesian({freeX: [590, 650], move: [100, 130]})) {
    test(`a dragged endpoint detaches, rebinds, and stays fixed when its target is deleted [freeX=${freeX}, move=${move}]`, async t => {
        const page = await editor(t)
        const movedEdge = 700 + move
        await connect(page, [405, 200], [695, 200])
        await drag(page, [694, 200], [freeX, 200])
        await drag(page, [750, 160], [750 + move, 160])
        await verifyInk(page, [[freeX - 15, 200]], [[freeX + 40, 200]])
        await pickArrow(page, 550, 200)
        await drag(page, [freeX, 200], [movedEdge - 5, 200])
        await drag(page, [750 + move, 160], [750, 160])
        await verifyInk(page, [[680, 200]], [[735, 200]])
        await page.locator('#id-canvas').click({position: {x: 750, y: 160}})
        await page.keyboard.press('Delete')
        await page.locator('.canvas-objects button').nth(2).waitFor({state: 'detached'})
        await verifyInk(page, [[690, 200]], [[710, 200]])
        await page.keyboard.press('Control+z')
        assert.equal(await page.locator('.canvas-objects button').count(), 3)
        await drag(page, [750, 160], [750 + move, 160])
        await verifyInk(page, [[movedEdge - 70, 200]], [[movedEdge + 20, 200]])
        await drag(page, [550, 200], [550, 330])
        await drag(page, [750 + move, 160], [750, 160])
        await verifyInk(page, [[440, 330], [movedEdge - 70, 330]], [[555, 200]])
    })
}

for (const {copyY, shift} of cartesian({copyY: [410, 350], shift: [90, 130]})) {
    test(`moving a copied diagram remaps both arrow ends independently of the original [copyY=${copyY}, shift=${shift}]`, async t => {
        const page = await editor(t)
        await connect(page)
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+d')
        await drag(page, [566, 216], [550, copyY])
        await verifyInk(page, [[550, copyY], [550, 200]], [[550, 216]])
        await drag(page, [750, copyY - 40], [850, copyY - 40])
        await drag(page, [350, 160], [430, 160])
        await verifyInk(page, [[740, copyY], [440, copyY], [550, 200]], [[740, 200], [440, 200]])
        await page.reload()
        await page.locator('.canvas-objects button').nth(5).waitFor()
        await drag(page, [350, copyY - 40], [350 + shift, copyY - 40])
        await verifyInk(page, [[420 + shift, copyY], [490, 200]], [[400 + shift, copyY]])
    })
}

for (const {ellipse, diamond} of cartesian({
    ellipse: [{radius: 50, ink: [395, 245]}, {radius: 44, ink: [390, 240]}],
    diamond: [{radius: 50, ink: [612, 462]}, {radius: 44, ink: [615, 465]}],
})) {
    test(`diagonal connectors attach to ellipses and diamonds along the actual outlines [ellipse=${ellipse.radius}, diamond=${diamond.radius}]`, async t => {
        const page = await editor(t)
        const r = ellipse.radius
        const d = diamond.radius
        await draw(page, 'o', [350 - r, 200 - r], [350 + r, 200 + r])
        await draw(page, 'd', [650 - d, 500 - d], [650 + d, 500 + d])
        await draw(page, 'a', [390, 240], [620, 470])
        await verifyInk(page, [ellipse.ink, diamond.ink], [[375, 225], [635, 485]])
        await pickArrow(page, ...ellipse.ink)
        await drag(page, [650 + d / 2, 500 + d / 2], [750 + d / 2, 400 + d / 2])
        await verifyInk(page, [[550, 300]], [[550, 400]])
        await pickArrow(page, 550, 300)
    })
}

for (const {direction, move} of cartesian({direction: ['down', 'up'], move: [100, 70]})) {
    test(`an arrow drawn inside one shape keeps both endpoints inside that shape [${direction}, move=${move}]`, async t => {
        const page = await editor(t)
        const point = (x, y) => [x, direction === 'down' ? y : 450 - y]
        await draw(page, 'r', [300, 160], [520, 300])
        await draw(page, 'a', point(360, 200), point(460, 250))
        await verifyInk(page, [point(370, 205), [410, 225], point(450, 245)], [point(480, 258), point(515, 272)])
        await pickArrow(page, 410, 225)
        await page.reload()
        await page.locator('.canvas-objects button').nth(1).waitFor()
        await pickArrow(page, 410, 225)
        await drag(page, [300, 260], [300 + move, 320])
        await verifyInk(page, [[410 + move, 285]], [[410, 225]])
    })
}

for (const {nudge, move} of cartesian({
    nudge: [{key: 'Shift+ArrowDown', y: 210}, {key: 'Shift+ArrowUp', y: 190}],
    move: [100, 60],
})) {
    test(`a grouped nudge is one edit and preserves bindings after ungrouping [${nudge.key}, move=${move}]`, async t => {
        const page = await editor(t)
        await connect(page)
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        await page.keyboard.press(nudge.key)
        await verifyInk(page, [[550, nudge.y]], [[550, 200]])
        await page.keyboard.press('Control+z')
        await verifyInk(page, [[550, 200]], [[550, nudge.y]])
        await page.keyboard.press('Control+y')
        await page.locator('#id-canvas').click({position: {x: 550, y: nudge.y}})
        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 3)
        await page.keyboard.press('Control+Shift+g')
        await page.keyboard.press('Escape')
        await drag(page, [750, nudge.y - 40], [750 + move, nudge.y - 40])
        await verifyInk(page, [[645 + move, nudge.y]], [[645 + move, 200]])
    })
}

for (const {dx, dy} of cartesian({dx: [100, 60], dy: [80, 120]})) {
    test(`elbow and loopback shafts stay selectable and follow the nodes after a reload [dx=${dx}, dy=${dy}]`, async t => {
        const page = await editor(t)
        const bendX = 550 + dx / 2
        const middleY = 200 + dy / 2
        const loopY = 336 + dy
        await connect(page, [350, 200], [750, 200], 'Loopback')
        await verifyInk(page, [[350, 265], [550, 336], [750, 270]], [[550, 200]])
        await drag(page, [750, 160], [750 + dx, 160 + dy])
        await verifyInk(page, [[750 + dx, 270 + dy], [550, loopY]], [[550, 336]])
        await page.reload()
        await page.locator('.canvas-objects button').nth(2).waitFor()
        await pickArrow(page, 550, loopY)
        await choose(page, 'Route', 'Elbow')
        await verifyInk(page, [[500, 200], [bendX, middleY + 2], [720, 200 + dy]], [[550, loopY]])
        await pickArrow(page, bendX, middleY + 2)
        await choose(page, 'Route', 'Straight')
        await verifyInk(page, [[bendX, middleY]], [[500, 200]])
    })
}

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

for (const {short, elbow} of cartesian({
    short: [
        {length: 30, ink: [[467, 203], [467, 217]], blank: [[461, 201], [461, 219]]},
        {length: 40, ink: [[472, 201], [472, 219]], blank: [[464, 198], [464, 222]]},
    ],
    elbow: [
        {width: 86, ink: [[616, 310], [616, 329]], blank: [[590, 301], [590, 339]]},
        {width: 110, ink: [[635, 309], [635, 331]], blank: [[610, 297], [610, 343]]},
    ],
})) {
    test(`short and elbow connectors keep distinct wings without crossing the bend [short=${short.length}, elbow=${elbow.width}]`, async t => {
        const page = await editor(t)
        await draw(page, 'a', [450, 210], [450 + short.length, 210])
        await verifyInk(page, short.ink, short.blank)
        await draw(page, 'a', [550, 250], [550 + elbow.width, 320])
        await choose(page, 'Route', 'Elbow')
        await verifyInk(page, [...short.ink, ...elbow.ink], [...short.blank, ...elbow.blank])
        const {layers} = await boardPanel(page)
        assert.deepEqual(layers.map(({route, toX}) => [route, toX]), [
            ['Elbow', 550 + elbow.width],
            ['Straight', 450 + short.length],
        ])
    })
}

for (const {snap, direction} of cartesian({
    snap: [true, false],
    direction: ['left', 'right'],
})) {
    test(`returning an arrow to its drag origin keeps both bindings [snap=${snap}, ${direction}]`, async t => {
        const page = await editor(t)
        const [from, to] = direction === 'right' ? [350, 750] : [750, 350]
        await connect(page, [from, 200], [to, 200])
        const [original] = (await boardPanel(page)).layers
        assert.ok(original.fromBinding && original.toBinding)
        await page.mouse.move(550, 200)
        await page.mouse.down()
        await page.mouse.move(580, 310)
        if (snap) {
            await page.keyboard.down('Control')
            await page.mouse.move(553, 205)
        } else {
            await page.mouse.move(550, 200)
        }

        await page.mouse.up()
        if (snap) {
            await page.keyboard.up('Control')
        }

        assert.deepEqual((await boardPanel(page)).layers[0], original)
        await drag(page, [550, 200], [550, 300])
        const [moved] = (await boardPanel(page)).layers
        assert.deepEqual([moved.fromY, moved.toY], [300, 300])
        assert.equal(moved.fromBinding, undefined)
        assert.equal(moved.toBinding, undefined)
    })
}

for (const {bound, delta: [dx, dy]} of cartesian({
    bound: ['from', 'to'],
    delta: [[100, 0], [0, 100]],
})) {
    test(`group drag translates a free endpoint once when move and release share a frame [${bound}, ${dx}, ${dy}]`, async t => {
        const page = await editor(t)
        await draw(page, 'r', [300, 160], [400, 240])
        const [from, to] = bound === 'from' ? [405, 695] : [695, 405]
        await draw(page, 'a', [from, 200], [to, 200])
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        await page.mouse.move(550, 200)
        await page.mouse.down()
        await page.locator('#id-canvas').evaluate((canvas, {dx, dy}) => {
            for (const [type, fraction] of [['pointermove', 0.7], ['pointerup', 1]]) {
                canvas.dispatchEvent(new PointerEvent(type, {
                    pointerId: 1,
                    pointerType: 'mouse',
                    isPrimary: true,
                    bubbles: true,
                    buttons: type === 'pointerup' ? 0 : 1,
                    clientX: 550 + dx * fraction,
                    clientY: 200 + dy * fraction,
                }))
            }
        }, {dx, dy})

        await page.mouse.up()
        const [arrow, rect] = (await boardPanel(page)).layers
        assert.equal(arrow[bound + 'Binding'].nodeId, rect.nodeId)
        const free = bound === 'from' ? 'to' : 'from'
        assert.deepEqual([rect.x, rect.y], [300 + dx, 160 + dy])
        assert.deepEqual([arrow[bound + 'X'], arrow[bound + 'Y']], [406 + dx, 200 + dy])
        assert.deepEqual([arrow[free + 'X'], arrow[free + 'Y']], [695 + dx, 200 + dy])
    })
}

for (const {route, gap} of cartesian({route: ['Elbow', 'Loopback'], gap: [6, 12]})) {
    test(`${route} stays between close facing edges and recovers on separation [gap=${gap}]`, async t => {
        const page = await editor(t)
        await connect(page, [405, 200], [695, 200], route)
        const [original] = (await boardPanel(page)).layers
        await drag(page, [750, 160], [450 + gap, 160])
        const [near] = (await boardPanel(page)).layers
        assert.ok(400 < near.fromX && near.fromX < near.toX && near.toX < 400 + gap)
        assert.deepEqual(near.fromBinding, original.fromBinding)
        assert.deepEqual(near.toBinding, original.toBinding)
        await page.reload()
        await page.locator('.canvas-objects button').nth(2).waitFor()
        assert.deepEqual((await boardPanel(page)).layers[0], near)
        await verifyInk(page, [[Math.floor(near.fromX), 200]], [[350, 200], [420, 200]])
        await drag(page, [450 + gap, 160], [750, 160])
        assert.deepEqual((await boardPanel(page)).layers[0], original)
    })
}

for (const {route, offset} of cartesian({route: ['Elbow', 'Loopback'], offset: [1, 41]})) {
    test(`${route} keeps its bend in a narrow gap after an offset move and reload [dy=${offset}]`, async t => {
        const page = await editor(t)
        await connect(page, [405, 200], [695, 200], route)
        await drag(page, [750, 160], [474, 160 + offset])
        const loop = route === 'Loopback'
        const elbowBend = [412, 200 + Math.floor(offset / 2)]
        const returnBend = [412, 330 + offset]
        const bend = loop ? returnBend : elbowBend
        const blank = loop ? elbowBend : returnBend
        await verifyInk(page, [bend], [blank, [276, 200]])
        await page.reload()
        await page.locator('.canvas-objects button').nth(2).waitFor()
        await verifyInk(page, [bend], [blank, [276, 200]])
        await pickArrow(page, ...bend)
    })
}

for (const {route, offset} of cartesian({route: ['Elbow', 'Loopback'], offset: [-1, 1]})) {
    test(`${route} keeps both arrow wings visible near vertical alignment [dx=${offset}]`, async t => {
        const page = await editor(t)
        await connect(page, [405, 200], [695, 200], route)
        await drag(page, [750, 160], [462 + offset, 360])
        const tip = 406 + offset
        await verifyInk(page, [[tip - 10, 394], [tip - 10, 405]], [[tip - 10, 390], [tip - 10, 410]])
    })
}
