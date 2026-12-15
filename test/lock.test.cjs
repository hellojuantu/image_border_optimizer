const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const path = require('node:path')
const {cartesian} = require('../test-support/cartesian.cjs')
const {boardPanel, saveCanvasPng, editor, drag, getBrowser} = require('../test-support/editor.cjs')

async function draw(page, key, from, to) {
    await page.keyboard.press(key)
    await drag(page, from, to)
}

function action(page, name) {
    return page.getByRole('menuitem', {name, exact: true})
}

async function phone(t, query = '', width = 390) {
    const page = await getBrowser().newPage({hasTouch: true, isMobile: true, viewport: {width, height: 780}})
    t.after(() => page.close())
    page.setDefaultTimeout(5000)
    await page.route('https://**/*', route => route.abort())
    await page.goto('file://' + path.resolve('dist/index.html') + query)
    await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
    return page
}

async function png(page) {
    const download = await saveCanvasPng(page)

    return readFile(await download.path())
}

const lockShapes = [{key: 'r', name: 'Rectangle'}, {key: 'o', name: 'Ellipse'}]

for (const {shape, text} of cartesian({
    shape: lockShapes,
    text: ['Plan', 'Milestone review'],
})) {
    test(`locking protects geometry, label and PNG, with one undo and a persistent layer control [${shape.name}, ${text}]`, async t => {
        const page = await editor(t)
        const canvas = page.locator('#id-canvas')
        const label = page.locator('.canvas-objects button')
        const unlock = page.locator('[aria-description="Locked"]')
        const position = {x: 410, y: 230}
        await draw(page, shape.key, [330, 180], [490, 280])
        await page.keyboard.press('Enter')
        await page.locator('#id-text').fill(text)
        await page.keyboard.press('Escape')
        const original = await png(page)
        await canvas.click({position, button: 'right'})
        await action(page, 'Lock').click()
        assert.ok(await unlock.isVisible())
        assert.ok(await page.getByRole('button', {name: '4 px'}).isHidden())
        await page.keyboard.press('Control+z')
        assert.equal(await label.getAttribute('aria-description'), null)
        await page.keyboard.press('Control+Shift+z')
        await unlock.waitFor()
        await page.reload()
        await unlock.waitFor()
        await label.press('Space')
        for (const key of ['ArrowLeft', 'Shift+ArrowDown', 'Delete', 'Backspace', 'Control+d', 'Enter']) {
            await page.keyboard.press(key)
        }

        assert.equal(await page.locator('#id-text').count(), 0)
        await drag(page, [490, 280], [650, 360])
        await drag(page, [410, 230], [610, 350])
        await canvas.dblclick({position})
        assert.equal(await page.locator('#id-text').count(), 0)
        await page.keyboard.press('e')
        await drag(page, [300, 230], [600, 230])
        assert.deepEqual(await label.allInnerTexts(), [text])
        assert.deepEqual(await png(page), original)
        await canvas.click({position, button: 'right'})
        await action(page, 'Unlock').click()
        const {x, y, w, h} = (await boardPanel(page)).layers[0]
        assert.deepEqual([x, y, w, h], [330, 180, 160, 100])
        await drag(page, [410, 230], [450, 250])
        const moved = (await boardPanel(page)).layers[0]
        assert.deepEqual([moved.x, moved.y], [370, 200])
    })
}

for (const {shape, pan} of cartesian({
    shape: lockShapes,
    pan: [{deltaX: 30, afterPan: 300, afterZoom: 330}, {deltaX: -30, afterPan: 360, afterZoom: 450}],
})) {
    test(`clicking a locked shape selects it read-only and offers an undoable unlock on the canvas [${shape.name}, pan ${pan.deltaX}]`, async t => {
        const page = await editor(t)
        const canvas = page.locator('#id-canvas')
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        const unlock = page.getByRole('button', {name: 'Unlock selection'})
        await draw(page, shape.key, [330, 180], [490, 280])
        await page.keyboard.press('Control+Shift+l')
        await unlock.waitFor()
        await page.keyboard.press('Escape')
        await unlock.waitFor({state: 'hidden'})
        await drag(page, [360, 230], [600, 320])
        assert.equal(await selected.count(), 0)
        await unlock.waitFor({state: 'hidden'})
        await canvas.click({position: {x: 330, y: 230}})
        assert.deepEqual(await selected.allInnerTexts(), [shape.name])
        await page.keyboard.press('Delete')
        await page.keyboard.press('ArrowRight')
        await page.keyboard.press('Enter')
        assert.equal(await page.locator('#id-text').count(), 0)
        assert.ok(await page.getByRole('button', {name: '4 px'}).isHidden())
        const button = await unlock.boundingBox()
        assert.equal(button.x, 330)
        assert.ok(button.y + button.height < 180)
        const atX = x => document.querySelector('.canvas-unlock')?.getBoundingClientRect().x === x
        await canvas.dispatchEvent('wheel', {deltaX: pan.deltaX, deltaY: 20})
        await page.waitForFunction(atX, pan.afterPan)
        await canvas.dispatchEvent('wheel', {ctrlKey: true, deltaY: -200 * Math.log(2), clientX: 270, clientY: 160})
        await page.waitForFunction(atX, pan.afterZoom)
        assert.equal((await unlock.boundingBox()).width, button.width)
        await unlock.click()
        await unlock.waitFor({state: 'hidden'})
        assert.ok(await page.getByRole('button', {name: '4 px'}).isVisible())
        assert.equal((await boardPanel(page)).layers[0].x, 330)
        await page.keyboard.press('Control+z')
        await page.locator('[aria-description="Locked"]').waitFor()
    })
}

for (const {order, placement} of cartesian({
    order: [['rectangle', 'ellipse'], ['ellipse', 'rectangle']],
    placement: [{top: 80, side: 'below'}, {top: 160, side: 'above'}],
})) {
    test(`a tap on either member offers to unlock and select the whole group without opening mobile panels [${order.join('→')}, ${placement.side}]`, async t => {
        const page = await phone(t)
        const {top} = placement
        await draw(page, 'r', [40, top], [140, top + 100])
        await draw(page, 'o', [210, 200], [310, 300])
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        await page.keyboard.press('Control+Shift+l')
        const unlock = page.getByRole('button', {name: 'Unlock selection'})
        const points = {rectangle: [40, top + 50], ellipse: [260, 200]}
        for (const member of order) {
            await page.touchscreen.tap(190, 400)
            await unlock.waitFor({state: 'hidden'})
            await page.touchscreen.tap(...points[member])
            await unlock.waitFor()
        }

        const button = await unlock.boundingBox()
        assert.equal(button.x, 40)
        if (placement.side === 'below') {
            assert.ok(button.y > 300)
        } else {
            assert.ok(button.y + button.height < top)
        }

        assert.ok(button.width >= 36 && button.height >= 36)
        await unlock.tap()
        await unlock.waitFor({state: 'hidden'})
        assert.equal(await page.locator('[aria-description="Locked"]').count(), 0)
        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 2)
        await page.getByRole('button', {name: 'Properties'}).tap()
        await page.getByRole('button', {name: 'Ungroup', exact: true}).waitFor()
    })
}

for (const {member, marquee} of cartesian({
    member: ['Ellipse', 'Rectangle'],
    marquee: [[[270, 150], [800, 310]], [[800, 310], [270, 150]]],
})) {
    test(`locking a group excludes all members from marquee selection and erasing until either member is unlocked [${member}, from ${marquee[0]}]`, async t => {
        const page = await editor(t)
        const rows = page.locator('.canvas-objects button')
        const locked = page.locator('[aria-description="Locked"]')
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        await draw(page, 'r', [310, 180], [410, 280])
        await draw(page, 'o', [480, 180], [580, 280])
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        await page.keyboard.press('Control+Shift+l')
        assert.equal(await locked.count(), 2)
        await page.keyboard.press('Control+Shift+g')
        await page.keyboard.press('Delete')
        assert.equal(await locked.count(), 2)
        await draw(page, 'd', [660, 180], [760, 280])
        await page.keyboard.press('Control+a')
        assert.deepEqual(await selected.allInnerTexts(), ['Diamond'])
        await drag(page, ...marquee)
        assert.deepEqual(await selected.allInnerTexts(), ['Diamond'])
        await page.keyboard.press('e')
        await drag(page, [280, 230], [800, 230])
        await rows.nth(2).waitFor({state: 'detached'})
        assert.deepEqual(await rows.allInnerTexts(), ['Ellipse', 'Rectangle'])
        await locked.filter({hasText: member}).press('Space')
        await page.getByRole('button', {name: 'Unlock selection'}).click()
        assert.equal(await locked.count(), 0)
        assert.equal(await selected.count(), 2)
        await drag(page, [360, 230], [380, 250])
        await page.getByRole('button', {name: 'Ungroup', exact: true}).click()
        const {layers} = await boardPanel(page)
        assert.deepEqual(layers.map(({x, y}) => [x, y]), [[500, 200], [330, 200]])
    })
}

for (const {overlay, modifier} of cartesian({
    overlay: [{key: 'o', name: 'Ellipse'}, {key: 'd', name: 'Diamond'}],
    modifier: ['Meta', 'Control'],
})) {
    test(`locked layers allow click-through but keep their own right-click and keyboard unlock actions [${overlay.name}, ${modifier}]`, async t => {
        const page = await editor(t)
        const canvas = page.locator('#id-canvas')
        const position = {x: 500, y: 240}
        await draw(page, 'r', [320, 180], [560, 290])
        await page.getByRole('button', {name: 'Fill Sky'}).click()
        await draw(page, overlay.key, [430, 190], [570, 290])
        await page.getByRole('button', {name: 'Lock', exact: true}).click()
        await canvas.click({position})
        assert.deepEqual(await page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts(), ['Rectangle'])
        await page.getByRole('button', {name: 'Unlock selection'}).waitFor({state: 'hidden'})
        await canvas.click({position, button: 'right'})
        await action(page, 'Unlock').waitFor()
        assert.equal(await action(page, 'Delete').count(), 0)
        await page.keyboard.press(modifier + '+Shift+l')
        assert.equal(await page.getByRole('menu').count(), 0)
        assert.equal(await page.locator('[aria-description="Locked"]').count(), 0)
        await page.keyboard.press(modifier + '+Shift+l')
        await page.locator('.canvas-objects button').first().press('Shift+F10')
        assert.equal(await action(page, 'Send backward').count(), 0)
        await action(page, 'Unlock').press('Enter')
        await canvas.click({position})
        assert.deepEqual(await page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts(), [overlay.name])
    })
}

for (const {gap, jitter, covered} of cartesian({
    gap: ['hollow rectangle', 'multiple selection'],
    jitter: [0, 2],
    covered: [false, true],
})) {
    test(`a lock inside a ${gap} bypasses empty selection bounds [jitter ${jitter}, covered=${covered}]`, async t => {
        const page = await editor(t)
        if (gap === 'hollow rectangle') {
            await draw(page, 'r', [320, 160], [680, 440])
        } else {
            await draw(page, 'r', [320, 160], [400, 280])
            await draw(page, 'd', [600, 320], [680, 440])
        }

        if (covered) {
            await draw(page, 'l', [460, 300], [540, 300])
        }

        await draw(page, 'o', [420, 220], [580, 380])
        await page.getByRole('button', {name: 'Fill Sky'}).click()
        await page.keyboard.press('Control+Shift+l')
        await page.keyboard.press('Control+a')
        if (covered) {
            await page.locator('.canvas-objects button').filter({hasText: 'Line'}).press('Shift+Space')
        }

        const before = (await boardPanel(page)).layers
        await drag(page, [500, 300], [500 + jitter, 300], 1)
        assert.deepEqual((await boardPanel(page)).layers, before)
        assert.deepEqual(await page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts(), [covered ? 'Line' : 'Ellipse'])
    })
}

for (const {jitter, nested} of cartesian({
    jitter: [0, 9],
    nested: [false, true],
})) {
    test(`clicking a sibling through a lock preserves group editing [jitter ${jitter}, nested=${nested}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await page.getByRole('button', {name: 'Fill Sky'}).click()
        await drag(page, [320, 180], [420, 290])
        await draw(page, 'd', [520, 180], [630, 290])
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        if (nested) {
            await draw(page, 'r', [750, 180], [850, 290])
            await page.keyboard.press('Control+a')
            await page.keyboard.press('Control+g')
        }

        await draw(page, 'o', [510, 150], [670, 320])
        await page.keyboard.press('Control+Shift+l')
        await page.keyboard.press('Escape')
        await page.mouse.dblclick(360, 230)
        if (nested) {
            await page.mouse.dblclick(360, 230)
        }

        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        assert.deepEqual(await selected.allInnerTexts(), ['Rectangle'])
        await drag(page, [570, 235], [570 + jitter, 235], 1)
        assert.deepEqual(await selected.allInnerTexts(), ['Diamond'])
        await page.keyboard.press('Delete')
        const remaining = (await boardPanel(page)).layers
        assert.deepEqual(remaining.map(layer => layer.x), nested ? [510, 750, 320] : [510, 320])
    })
}

for (const {x, jitter} of cartesian({
    x: [500, 430],
    jitter: [2, 9],
})) {
    test(`Shift-click through a lock adds only editable layers even with pointer jitter [x=${x}, jitter ${jitter}]`, async t => {
        const page = await editor(t)
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        await draw(page, 'r', [320, 180], [560, 290])
        await page.getByRole('button', {name: 'Fill Sky'}).click()
        await draw(page, 'o', [430, 190], [570, 290])
        await page.keyboard.press('Control+Shift+l')
        await page.keyboard.down('Shift')
        await page.mouse.click(x, 240)
        await page.keyboard.up('Shift')
        assert.deepEqual(await selected.allInnerTexts(), ['Rectangle'])
        await draw(page, 'd', [600, 180], [700, 280])
        await page.keyboard.down('Shift')
        await drag(page, [x, 240], [x + jitter, 240])
        await page.keyboard.up('Shift')
        assert.deepEqual(await selected.allInnerTexts(), ['Diamond', 'Rectangle'])
        await page.keyboard.press('Delete')
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Ellipse'])
    })
}

for (const {startX, marquee} of cartesian({
    startX: [480, 430],
    marquee: [
        {endY: 400, selected: ['Ellipse', 'Diamond']},
        {endY: 340, selected: ['Diamond']},
    ],
})) {
    test(`Shift-drag from a locked layer at x=${startX} to y=${marquee.endY} adds only enclosed shapes`, async t => {
        const page = await editor(t)
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        await draw(page, 'r', [320, 180], [460, 300])
        await page.getByRole('button', {name: 'Fill Sky'}).click()
        await draw(page, 'o', [390, 210], [530, 330])
        await page.keyboard.press('Control+Shift+l')
        await draw(page, 'd', [600, 180], [700, 280])
        await draw(page, 'o', [590, 310], [710, 370])
        async function extendSelection(x, y) {
            await page.mouse.click(650, 230)
            assert.deepEqual(await selected.allInnerTexts(), ['Diamond'])
            await page.keyboard.down('Shift')
            await drag(page, [x, 250], [800, y])
            await page.keyboard.up('Shift')
        }

        await extendSelection(480, 400)
        assert.deepEqual(await selected.allInnerTexts(), ['Ellipse', 'Diamond'])
        await extendSelection(startX, marquee.endY)
        assert.deepEqual(await selected.allInnerTexts(), marquee.selected)
    })
}

for (const {shape, menuKey} of cartesian({
    shape: lockShapes,
    menuKey: ['Shift+F10', 'ContextMenu'],
})) {
    test(`Unlock still targets the locked row when a pending paste inserts a layer above it [${shape.name}, ${menuKey}]`, async t => {
        const page = await editor(t, () => {
            navigator.clipboard.read = () => new Promise(resolve => {
                window.finishPaste = () => resolve([{types: ['text/plain'], getType: () => new Blob(['Late paste'])}])
            })
        })

        await draw(page, shape.key, [330, 180], [490, 280])
        await page.keyboard.press('Control+Shift+l')
        await page.mouse.click(350, 430, {button: 'right'})
        await action(page, 'Paste').click()
        const labels = page.locator('.canvas-objects button')
        await labels.press(menuKey)
        const unlock = action(page, 'Unlock')
        await unlock.waitFor()
        await page.evaluate(() => window.finishPaste())
        await labels.getByText('Late paste', {exact: true}).waitFor()
        await unlock.click()
        const locked = page.locator('[aria-description="Locked"]')
        assert.deepEqual(await locked.allInnerTexts(), [])
        await page.keyboard.press('Control+z')
        assert.deepEqual(await locked.allInnerTexts(), [shape.name])
        await page.keyboard.press('Control+Shift+z')
        await page.reload()
        await labels.nth(1).waitFor()
        assert.deepEqual(await labels.allInnerTexts(), ['Late paste', shape.name])
        assert.deepEqual(await locked.allInnerTexts(), [])
    })
}

for (const {cancelOrder, sweep} of cartesian({
    cancelOrder: [['Escape', 'pointercancel'], ['pointercancel', 'Escape']],
    sweep: [[290, 640], [640, 290]],
})) {
    test(`cancelled eraser previews never fade locked group members or add an undo step [${cancelOrder.join('→')}, ${sweep.join('→')}]`, async t => {
        const page = await editor(t)
        const canvas = page.locator('#id-canvas')
        const samples = () => canvas.evaluate(async element => {
            await new Promise(requestAnimationFrame)
            const ctx = element.getContext('2d')
            return [330, 450, 590].map(x => ctx.getImageData(x, 200, 1, 1).data[3])
        })

        await page.keyboard.press('p')
        for (const x of [330, 450, 590]) {
            await drag(page, [x, 160], [x, 300])
        }

        await page.keyboard.press('v')
        await drag(page, [300, 130], [490, 330])
        await page.keyboard.press('Control+g')
        await page.keyboard.press('Control+Shift+l')
        await page.keyboard.press('e')
        for (const cancel of cancelOrder) {
            await page.mouse.move(sweep[0], 240)
            await page.mouse.down()
            await page.mouse.move(sweep[1], 240)
            const preview = await samples()
            assert.deepEqual(preview.slice(0, 2), [255, 255])
            assert.ok(preview[2] > 0 && preview[2] < 128)
            if (cancel === 'Escape') {
                await page.keyboard.press(cancel)
            } else {
                await canvas.dispatchEvent(cancel, {pointerId: 1, isPrimary: true, pointerType: 'mouse'})
            }

            await page.mouse.up()
            assert.deepEqual(await samples(), [255, 255, 255])
        }

        await page.keyboard.press('Control+z')
        assert.equal(await page.locator('[aria-description="Locked"]').count(), 0)
        assert.equal(await page.locator('.canvas-objects button').count(), 3)
    })
}

for (const {width, zoom} of cartesian({
    width: [390, 320],
    zoom: ['initial', 'Zoom out'],
})) {
    test(`touch users can lock and unlock without hovering over a layer [${width}px, ${zoom}]`, async t => {
        const page = await phone(t, '?demo=release', width)
        if (zoom !== 'initial') {
            await page.getByRole('button', {name: zoom, exact: true}).tap()
        }

        await page.getByRole('button', {name: 'Properties'}).tap()
        const lock = page.getByRole('button', {name: 'Lock', exact: true})
        assert.ok((await lock.boundingBox()).width >= 36)
        await lock.tap()
        const properties = page.getByRole('button', {name: 'Properties'})
        if (await properties.getAttribute('aria-expanded') === 'true') {
            await properties.tap()
        }

        await page.getByRole('button', {name: 'Unlock selection'}).tap()
        assert.equal(await page.locator('[aria-description="Locked"]').count(), 0)
    })
}

for (const {multi, locked, gesture} of cartesian({
    multi: [false, true],
    locked: [false, true],
    gesture: ['click', 'drag'],
})) {
    test(`overlapping editable layers resolve ${gesture} through the stack [multi=${multi}, locked=${locked}]`, async t => {
        const page = await editor(t)
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        await page.keyboard.press('r')
        await page.getByRole('button', {name: 'Fill Sky'}).click()
        await drag(page, [290, 180], [580, 340])
        if (multi) {
            await draw(page, 'r', [650, 200], [750, 300])
        }

        await draw(page, 'd', [390, 180], [570, 340])
        if (locked) {
            await draw(page, 'o', [400, 190], [560, 330])
            await page.keyboard.press('Control+Shift+l')
        }

        await page.keyboard.press('Escape')
        await page.mouse.click(320, 250)
        if (multi) {
            await page.keyboard.down('Shift')
            await page.mouse.click(700, 250)
            await page.keyboard.up('Shift')
        }

        const rectangles = multi ? ['Rectangle', 'Rectangle'] : ['Rectangle']
        assert.deepEqual(await selected.allInnerTexts(), rectangles)
        const before = (await boardPanel(page)).layers
        if (gesture === 'click') {
            await page.mouse.click(480, 255)
            assert.deepEqual(await selected.allInnerTexts(), ['Diamond'])
        } else {
            await drag(page, [480, 255], [515, 285])
            assert.deepEqual(await selected.allInnerTexts(), rectangles)
            const moved = before.map(layer => {
                if (layer.type === 'rect') {
                    return {...layer, x: layer.x + 35, y: layer.y + 30}
                }

                return layer
            })

            assert.deepEqual((await boardPanel(page)).layers, moved)
            await page.keyboard.press('Control+z')
        }

        assert.deepEqual((await boardPanel(page)).layers, before)
    })
}
