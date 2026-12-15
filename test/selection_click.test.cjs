const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, boardPanel, setZoom, mouseInput} = require('../test-support/editor.cjs')

function selected(page) {
    return page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts()
}

async function overlapping(t, zoom = 100) {
    const page = await editor(t)
    if (zoom !== 100) {
        await setZoom(page, zoom)
    }

    await page.keyboard.press('r')
    await page.getByRole('button', {name: 'Fill Sky'}).click()
    await drag(page, [320, 180], [460, 300])
    await page.keyboard.press('o')
    await drag(page, [390, 210], [530, 330])
    return page
}

for (const {shape, offset} of cartesian({
    shape: [{key: 'r', name: 'Rectangle'}, {key: 'o', name: 'Ellipse'}],
    offset: [[20, 30], [-20, -30]],
})) {
    test(`clicking empty space in a selected outline clears it but a drag moves it [${shape.name}, delta=${offset}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press(shape.key)
        await drag(page, [320, 180], [520, 380])
        const [dx, dy] = offset
        const end = [420 + dx, 280 + dy]
        await drag(page, [420, 280], end)
        assert.deepEqual(await selected(page), [shape.name])
        await page.mouse.click(...end)
        assert.deepEqual(await selected(page), [])
        const [layer] = (await boardPanel(page)).layers
        assert.deepEqual([layer.x, layer.y], [320 + dx, 180 + dy])
    })
}

const overlapPoints = [[430, 250], [400, 270]]

for (const {hit, wobble} of cartesian({hit: overlapPoints, wobble: [[5, 5], [0, 9]]})) {
    test(`Alt cycles overlapping objects without creating text or resizing on a slight handle drag [hit=${hit}, delta=${wobble}]`, async t => {
        const page = await overlapping(t)
        await page.keyboard.press('Escape')
        await page.keyboard.down('Alt')
        await page.mouse.click(...hit)
        assert.deepEqual(await selected(page), ['Ellipse'])
        await page.mouse.click(...hit)
        assert.deepEqual(await selected(page), ['Rectangle'])
        await drag(page, [460, 300], [460 + wobble[0], 300 + wobble[1]])
        assert.deepEqual(await selected(page), ['Ellipse'])
        await page.mouse.dblclick(...hit)
        await page.keyboard.up('Alt')
        assert.deepEqual(await selected(page), ['Ellipse'])
        assert.equal(await page.locator('#id-text').count(), 0)
        const layers = (await boardPanel(page)).layers
        assert.deepEqual(layers.map(shape => [shape.w, shape.h]), [[140, 120], [140, 120]])
    })
}

for (const {zoom, x} of cartesian({zoom: [150, 200], x: [410, 411, 412]})) {
    test(`Alt duplication starts at ten screen pixels from x=${x} at ${zoom}% zoom`, async t => {
        const page = await editor(t)
        await setZoom(page, zoom)
        await page.keyboard.press('r')
        await drag(page, [320, 180], [560, 300])
        await page.keyboard.down('Alt')
        await drag(page, [x, 180], [x + 9, 180])
        assert.equal(await page.locator('.canvas-objects button').count(), 1)
        await drag(page, [x, 180], [x + 10, 180])
        await page.keyboard.up('Alt')
        const layers = (await boardPanel(page)).layers
        assert.equal(layers.length, 2)
        const [copy, source] = layers
        const screenOffset = (copy.x - source.x) * zoom / 100
        assert.ok(Math.abs(screenOffset - 10) < 1e-9)
    })
}

for (const {zoom, dx} of cartesian({zoom: [150, 125], dx: [10, -10]})) {
    test(`at fractional zoom a ten-pixel Alt drag duplicates the selected overlap instead of cycling [${zoom}%, dx=${dx}]`, async t => {
        const page = await editor(t)
        await setZoom(page, zoom)
        await page.keyboard.press('r')
        await page.getByRole('button', {name: 'Fill Sky'}).click()
        await drag(page, [320, 180], [560, 300])
        await page.keyboard.press('o')
        await drag(page, [360, 180], [500, 300])
        await page.keyboard.down('Alt')
        await drag(page, [412, 240], [412 + dx, 240])
        await page.keyboard.up('Alt')
        assert.deepEqual(await selected(page), ['Ellipse'])
        const {layers} = await boardPanel(page)
        assert.equal(layers.length, 3)
        const [copy, source] = layers
        assert.ok(Math.abs((copy.x - source.x) * zoom / 100 - dx) < 1e-9)
    })
}

for (const {zoom, axis} of cartesian({zoom: [150, 125], axis: ['x', 'y']})) {
    test(`Alt uses the locked axis and keeps the last pointer position when Ctrl toggles [${zoom}%, axis=${axis}]`, async t => {
        const page = await editor(t)
        await setZoom(page, zoom)
        await page.keyboard.press('r')
        await drag(page, [320, 180], [560, 300])
        await page.keyboard.down('Alt')
        await page.keyboard.down('Shift')
        await page.mouse.move(412, 180)
        await page.mouse.down()
        const move = distance => {
            const delta = {x: 8, y: 8, [axis]: distance}
            return page.mouse.move(412 + delta.x, 180 + delta.y)
        }

        await move(9)
        await page.keyboard.press('Control')
        assert.equal(await page.locator('.canvas-objects button').count(), 1)
        await move(10)
        await page.mouse.up()
        await page.keyboard.up('Shift')
        await page.keyboard.up('Alt')
        const [copy, source] = (await boardPanel(page)).layers
        const fixed = axis === 'x' ? 'y' : 'x'
        assert.equal(copy[fixed], source[fixed])
        assert.ok(Math.abs((copy[axis] - source[axis]) * zoom / 100 - 10) < 1e-9)
    })
}

async function altDrag(page, start, move, release) {
    const alt = 1
    const send = await mouseInput(page, alt)
    await send('mousePressed', ...start)
    await send('mouseMoved', ...move)
    await send('mouseReleased', ...release)
}

for (const {dx, release} of cartesian({dx: [5, -9], release: [[620, 320], [340, 190]]})) {
    test(`a short Alt move followed by a distant release duplicates instead of cycling [dx=${dx}, release=${release}]`, async t => {
        const page = await overlapping(t)
        await altDrag(page, [430, 250], [430 + dx, 250], release)
        const layers = (await boardPanel(page)).layers
        assert.deepEqual(layers.map(shape => [shape.x, shape.y]), [[release[0] - 40, release[1] - 40], [390, 210], [320, 180]])
    })
}

for (const {move, release} of cartesian({move: [366, 390], release: [366, 450]})) {
    test(`Alt drags a bound arrow tip over its target via x=${move} to x=${release}`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await page.getByRole('button', {name: 'Fill Sky'}).click()
        await drag(page, [300, 160], [500, 320])
        await page.keyboard.press('a')
        await page.keyboard.down('Alt')
        await drag(page, [180, 240], [360, 240])
        await page.keyboard.up('Alt')
        await altDrag(page, [360, 240], [move, 240], [release, 240])
        assert.deepEqual(await selected(page), ['Arrow'])
        const [arrow, box] = (await boardPanel(page)).layers
        assert.deepEqual([arrow.toX, arrow.toY], [release, 240])
        assert.equal(arrow.toBinding.nodeId, box.nodeId)
        assert.equal(arrow.toBinding.mode, 'inside')
    })
}

for (const {dx, dy} of cartesian({dx: [40, 14], dy: [10, 30]})) {
    test(`pressing Shift while paused at an overlapping Alt resize handle preserves the aspect ratio [dx=${dx}, dy=${dy}]`, async t => {
        const page = await overlapping(t)
        await page.mouse.click(350, 250)
        await page.keyboard.down('Alt')
        await page.mouse.move(460, 300)
        await page.mouse.down()
        await page.mouse.move(460 + dx, 300 + dy, {steps: 5})
        await page.keyboard.down('Shift')
        await page.mouse.up()
        await page.keyboard.up('Shift')
        await page.keyboard.up('Alt')
        const [, box] = (await boardPanel(page)).layers
        const width = Math.max(140 + 2 * dx, (120 + 2 * dy) * 140 / 120)
        assert.equal(box.w, width)
        assert.ok(Math.abs(box.h - width * 120 / 140) < 1e-9)
    })
}

for (const {zoom, shift, dx, dy, sample} of cartesian({
    zoom: [100, 150, 200],
    shift: [false, true],
    dx: [9, 10],
    dy: [0, 8],
    sample: ['none', 'early', 'full'],
})) {
    test(`Alt overlap at ${zoom}% Shift=${shift} delta=(${dx},${dy}) move=${sample}`, async t => {
        const page = await overlapping(t, zoom)
        const alt = 1
        const altShift = 9
        const keys = shift ? altShift : alt
        const send = await mouseInput(page, alt)
        await send('mousePressed', 430, 250)
        if (sample === 'early') {
            await send('mouseMoved', 431, 250, keys)
        } else if (sample === 'full') {
            await send('mouseMoved', 430 + dx, 250 + dy, keys)
        }

        await send('mouseReleased', 430 + dx, 250 + dy, keys)
        const {layers} = await boardPanel(page)
        const cycle = dx === 9 && (dy === 0 || shift)
        if (cycle) {
            assert.deepEqual(await selected(page), ['Rectangle'])
            assert.equal(layers.length, 2)
            return
        }

        assert.deepEqual(await selected(page), ['Ellipse'])
        assert.equal(layers.length, 3)
        const [copy, source] = layers
        const expectedY = shift ? 0 : dy
        assert.ok(Math.abs((copy.x - source.x) * zoom / 100 - dx) < 1e-9)
        assert.ok(Math.abs((copy.y - source.y) * zoom / 100 - expectedY) < 1e-9)
    })
}

for (const {hit, offset} of cartesian({hit: overlapPoints, offset: [[60, 40], [-60, -40]]})) {
    test(`dragging through a lock requires selecting the lower shape first [hit=${hit}, delta=${offset}]`, async t => {
        const page = await overlapping(t)
        await page.keyboard.press('Control+Shift+l')
        await page.keyboard.press('Escape')
        const [dx, dy] = offset
        const end = [hit[0] + dx, hit[1] + dy]
        await drag(page, hit, end)
        const positions = async () => (await boardPanel(page)).layers.map(shape => [shape.x, shape.y])
        assert.deepEqual(await positions(), [[390, 210], [320, 180]])
        await page.mouse.click(...hit)
        assert.deepEqual(await selected(page), ['Rectangle'])
        await drag(page, hit, end)
        assert.deepEqual(await positions(), [[390, 210], [320 + dx, 180 + dy]])
    })
}

const groupMembers = [
    {name: 'Rectangle', hit: [350, 240], next: 'Ellipse'},
    {name: 'Ellipse', hit: [490, 270], next: 'Rectangle'},
]

for (const {toggle, member} of cartesian({toggle: groupMembers, member: groupMembers})) {
    test(`Ctrl selects a group member but Ctrl+Shift toggles the entire group [toggle=${toggle.name}, member=${member.name}]`, async t => {
        const page = await overlapping(t)
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        await page.keyboard.press('d')
        await drag(page, [600, 210], [740, 330])
        await page.keyboard.press('Control+a')
        await page.keyboard.down('Control')
        await page.keyboard.down('Shift')
        await page.mouse.click(...toggle.hit)
        await page.keyboard.up('Shift')
        assert.deepEqual(await selected(page), ['Diamond'])
        await page.mouse.click(...member.hit)
        await page.keyboard.up('Control')
        assert.deepEqual(await selected(page), [member.name])
        await page.keyboard.down('Alt')
        await page.mouse.click(430, 250)
        await page.keyboard.up('Alt')
        assert.deepEqual(await selected(page), [member.next])
        await page.keyboard.press('Escape')
        await page.mouse.click(430, 250)
        assert.deepEqual(await selected(page), ['Ellipse', 'Rectangle'])
    })
}

for (const {hit, wobble} of cartesian({hit: overlapPoints, wobble: [[2, 0], [0, -2]]})) {
    test(`Shift adds an overlapping layer without moving the selection on a two-pixel wobble [hit=${hit}, delta=${wobble}]`, async t => {
        const page = await overlapping(t)
        await page.mouse.click(340, 240)
        await page.keyboard.down('Shift')
        await drag(page, hit, [hit[0] + wobble[0], hit[1] + wobble[1]], 1)
        await page.keyboard.up('Shift')
        assert.deepEqual(await selected(page), ['Ellipse', 'Rectangle'])
        const {layers} = await boardPanel(page)
        assert.deepEqual(layers.map(shape => shape.x), [390, 320])
        assert.deepEqual(layers.map(shape => shape.y), [210, 180])
    })
}

for (const {key, dx} of cartesian({key: ['Alt', 'Shift'], dx: [1, -2]})) {
    test(`releasing ${key} before the mouse preserves a bound arrow after ${dx}px of jitter`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [300, 160], [400, 240])
        await page.keyboard.press('r')
        await drag(page, [700, 160], [800, 240])
        await page.keyboard.press('d')
        await drag(page, [480, 320], [620, 420])
        await page.keyboard.press('a')
        await drag(page, [350, 200], [750, 200])
        const before = (await boardPanel(page)).layers
        assert.ok(before[0].fromBinding && before[0].toBinding)
        await page.keyboard.down(key)
        if (key === 'Shift') {
            await page.mouse.click(550, 320)
            assert.deepEqual(await selected(page), ['Arrow', 'Diamond'])
        }

        await page.mouse.move(550, 200)
        await page.mouse.down()
        await page.mouse.move(550 + dx, 200)
        await page.keyboard.up(key)
        await page.mouse.up()
        assert.deepEqual(await selected(page), key === 'Alt' ? ['Arrow'] : ['Diamond'])
        assert.deepEqual((await boardPanel(page)).layers, before)
    })
}

for (const {hit, delta} of cartesian({hit: [[679, 299], [678, 298]], delta: [3, 7]})) {
    test(`Alt cycles at a group corner without resizing the group [hit=${hit}, delta=${delta}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await page.getByRole('button', {name: 'Fill Sky'}).click()
        await drag(page, [300, 160], [500, 300])
        await page.keyboard.press('r')
        await drag(page, [540, 160], [680, 300])
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        await page.keyboard.press('o')
        await drag(page, [570, 210], [790, 390])
        await page.mouse.click(400, 200)
        const before = (await boardPanel(page)).layers
        await page.keyboard.down('Alt')
        await drag(page, hit, [hit[0] + delta, hit[1] + delta], 1)
        await page.keyboard.up('Alt')
        assert.deepEqual(await selected(page), ['Ellipse'])
        assert.deepEqual((await boardPanel(page)).layers, before)
    })
}

for (const {key, hit} of cartesian({
    key: ['Control', 'Meta'],
    hit: [{x: 430, name: 'Rectangle'}, {x: 500, name: 'Ellipse'}],
})) {
    test(`jitter on a locked layer keeps click selection with and without ${key} [${hit.name}]`, async t => {
        const page = await overlapping(t)
        await page.keyboard.press('Control+Shift+l')
        await page.keyboard.press('Escape')
        await drag(page, [hit.x, 250], [hit.x + 1, 250], 1)
        assert.deepEqual(await selected(page), [hit.name])
        await page.keyboard.press('Escape')
        await page.keyboard.down(key)
        await drag(page, [hit.x, 250], [hit.x + 9, 250], 1)
        await page.keyboard.up(key)
        assert.deepEqual(await selected(page), [hit.name])
        await page.keyboard.press('Escape')
        await drag(page, [hit.x, 250], [hit.x + 10, 250], 1)
        assert.deepEqual(await selected(page), [])
    })
}

async function drawBoundArrow(page, start, end) {
    await page.keyboard.press('r')
    await drag(page, [300, 160], [400, 240])
    await page.keyboard.press('r')
    await drag(page, [700, 160], [800, 240])
    await page.keyboard.press('a')
    await drag(page, [start, 200], [end, 200])
    const {layers} = await boardPanel(page)
    assert.ok(layers[0].fromBinding && layers[0].toBinding)
    return layers
}

for (const {key, sample} of cartesian({
    key: ['Alt', 'Shift'],
    sample: ['move', 'release'],
})) {
    test(`a slight ${sample} after releasing ${key} preserves the click and arrow bindings`, async t => {
        const page = await editor(t)
        const before = await drawBoundArrow(page, 350, 750)
        const shift = key === 'Shift'
        const send = await mouseInput(page, shift ? 8 : 1)
        await send('mousePressed', 550, 200)
        await send('mouseMoved', shift ? 552.5 : 551, shift ? 202.5 : 200)
        const end = shift ? [552.25, 202.25] : [552, 200]
        if (sample === 'move') {
            await send('mouseMoved', ...end, 0)
        }

        await send('mouseReleased', ...end, 0)
        assert.deepEqual(await selected(page), shift ? [] : ['Arrow'])
        assert.deepEqual((await boardPanel(page)).layers, before)
    })
}

for (const {key, shiftFirst} of cartesian({key: ['Control', 'Meta'], shiftFirst: [false, true]})) {
    test(`paused arrow drag combines ${key} snapping and axis lock [Shift first=${shiftFirst}]`, async t => {
        const page = await editor(t)
        const before = await drawBoundArrow(page, 405, 695)
        await page.mouse.move(550, 200)
        await page.mouse.down()
        await page.mouse.move(552, 204)
        await page.keyboard.down(shiftFirst ? 'Shift' : key)
        await page.keyboard.down(shiftFirst ? key : 'Shift')
        await page.mouse.up()
        await page.keyboard.up('Shift')
        await page.keyboard.up(key)
        assert.deepEqual((await boardPanel(page)).layers, before)
    })
}

for (const {key, copy} of cartesian({key: ['Control', 'Meta'], copy: [false, true]})) {
    test(`toggling ${key} after releasing Shift keeps the last drag axis [copy=${copy}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [300, 160], [500, 300])
        if (copy) {
            await page.keyboard.down('Alt')
        }

        await page.keyboard.down('Shift')
        await page.mouse.move(360, 160)
        await page.mouse.down()
        await page.mouse.move(440, 195)
        await page.keyboard.up('Shift')
        await page.keyboard.press(key)
        await page.mouse.up()
        if (copy) {
            await page.keyboard.up('Alt')
        }

        const {layers} = await boardPanel(page)
        assert.deepEqual(layers.map(({x, y}) => [x, y]), copy ? [[380, 160], [300, 160]] : [[380, 160]])
    })
}

for (const {copy, dx} of cartesian({copy: [false, true], dx: [1, 30]})) {
    test(`a ${dx}px mouse release after Shift distinguishes jitter from a final drag [copy=${copy}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [300, 160], [500, 300])
        const alt = copy ? 1 : 0
        const shift = 8
        const send = await mouseInput(page, alt | shift)
        await send('mousePressed', 360, 160)
        await send('mouseMoved', 440, 195)
        await send('mouseReleased', 440 + dx, 195, alt)
        const {layers} = await boardPanel(page)
        const expected = dx === 1 ? [380, 160] : [410, 195]
        assert.deepEqual(layers.map(({x, y}) => [x, y]), copy ? [expected, [300, 160]] : [expected])
    })
}

for (const {edge, distance} of cartesian({
    edge: ['Round', 'Sharp'],
    distance: [2, 4],
})) {
    test(`overlap picks the ${edge} outline only within half the normal tolerance at ${distance}px`, async t => {
        const page = await editor(t)
        await page.keyboard.press('o')
        await page.getByRole('button', {name: 'Fill Sky'}).click()
        await drag(page, [400, 160], [600, 360])
        await page.keyboard.press('r')
        await page.getByRole('button', {name: edge, exact: true}).click()
        await drag(page, [400, 250], [600, 390])
        await page.keyboard.press('Escape')
        await page.mouse.click(500, 250 - distance)
        const expected = distance === 2 ? 'Rectangle' : 'Ellipse'
        assert.deepEqual(await selected(page), [expected])
    })
}

for (const {edge, distance} of cartesian({
    edge: ['Round', 'Sharp'],
    distance: [2, 4],
})) {
    test(`an already selected ${edge} outline drags over a locked layer at ${distance}px`, async t => {
        const page = await editor(t)
        const action = name => page.getByRole('button', {name, exact: true}).click()
        await page.keyboard.press('o')
        await action('Fill Sky')
        await drag(page, [400, 160], [600, 360])
        await action('Lock')
        await page.keyboard.press('r')
        await action('Fill Clear')
        await action(edge)
        await drag(page, [400, 250], [600, 390])
        await page.keyboard.press('Escape')
        const y = 250 - distance
        await page.mouse.click(500, y)
        assert.deepEqual(await selected(page), ['Rectangle'])
        const [rectangle, ellipse] = (await boardPanel(page)).layers
        await drag(page, [500, y], [530, y])
        assert.deepEqual(await selected(page), ['Rectangle'])
        assert.deepEqual((await boardPanel(page)).layers, [{...rectangle, x: 430}, ellipse])
        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers, [rectangle, ellipse])
    })
}
