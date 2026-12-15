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

async function phone(t, query = '') {
    const page = await getBrowser().newPage({hasTouch: true, isMobile: true, viewport: {width: 390, height: 780}})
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

test('locking protects geometry, label and PNG, with one undo and a persistent layer control', async t => {
    const page = await editor(t)
    const canvas = page.locator('#id-canvas')
    const label = page.locator('.canvas-objects button')
    const unlock = page.locator('[aria-description="Locked"]')
    const position = {x: 410, y: 230}
    await draw(page, 'r', [330, 180], [490, 280])
    await page.keyboard.press('Enter')
    await page.locator('#id-text').fill('Plan')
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
    assert.deepEqual(await label.allInnerTexts(), ['Plan'])
    assert.deepEqual(await png(page), original)
    await canvas.click({position, button: 'right'})
    await action(page, 'Unlock').click()
    const {x, y, w, h} = (await boardPanel(page)).layers[0]
    assert.deepEqual([x, y, w, h], [330, 180, 160, 100])
    await drag(page, [410, 230], [450, 250])
    const moved = (await boardPanel(page)).layers[0]
    assert.deepEqual([moved.x, moved.y], [370, 200])
})

test('clicking a locked shape selects it read-only and offers an undoable unlock on the canvas', async t => {
    const page = await editor(t)
    const canvas = page.locator('#id-canvas')
    const selected = page.locator('.canvas-objects button[aria-pressed=true]')
    const unlock = page.getByRole('button', {name: 'Unlock selection'})
    await draw(page, 'r', [330, 180], [490, 280])
    await page.keyboard.press('Control+Shift+l')
    await unlock.waitFor()
    await page.keyboard.press('Escape')
    await unlock.waitFor({state: 'hidden'})
    await drag(page, [360, 230], [600, 320])
    assert.equal(await selected.count(), 0)
    await unlock.waitFor({state: 'hidden'})
    await canvas.click({position: {x: 330, y: 230}})
    assert.deepEqual(await selected.allInnerTexts(), ['Rectangle'])
    await page.keyboard.press('Delete')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Enter')
    assert.equal(await page.locator('#id-text').count(), 0)
    assert.ok(await page.getByRole('button', {name: '4 px'}).isHidden())
    const button = await unlock.boundingBox()
    assert.equal(button.x, 330)
    assert.ok(button.y + button.height < 180)
    await canvas.dispatchEvent('wheel', {deltaX: 30, deltaY: 20})
    await page.waitForFunction(() => document.querySelector('.canvas-unlock')?.getBoundingClientRect().x === 300)
    await canvas.dispatchEvent('wheel', {ctrlKey: true, deltaY: -200 * Math.log(2), clientX: 270, clientY: 160})
    await page.waitForFunction(() => document.querySelector('.canvas-unlock')?.getBoundingClientRect().x === 330)
    assert.equal((await unlock.boundingBox()).width, button.width)
    await unlock.click()
    await unlock.waitFor({state: 'hidden'})
    assert.ok(await page.getByRole('button', {name: '4 px'}).isVisible())
    assert.equal((await boardPanel(page)).layers[0].x, 330)
    await page.keyboard.press('Control+z')
    await page.locator('[aria-description="Locked"]').waitFor()
})

test('a tap on either member offers to unlock and select the whole group without opening mobile panels', async t => {
    const page = await phone(t)
    await draw(page, 'r', [40, 80], [140, 180])
    await draw(page, 'o', [210, 200], [310, 300])
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Control+g')
    await page.keyboard.press('Control+Shift+l')
    const unlock = page.getByRole('button', {name: 'Unlock selection'})
    for (const [x, y] of [[40, 130], [260, 200]]) {
        await page.touchscreen.tap(190, 400)
        await unlock.waitFor({state: 'hidden'})
        await page.touchscreen.tap(x, y)
        await unlock.waitFor()
    }

    const button = await unlock.boundingBox()
    assert.equal(button.x, 40)
    assert.ok(button.y > 300)
    assert.ok(button.width >= 36 && button.height >= 36)
    await unlock.tap()
    await unlock.waitFor({state: 'hidden'})
    assert.equal(await page.locator('[aria-description="Locked"]').count(), 0)
    assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 2)
    await page.getByRole('button', {name: 'Properties'}).tap()
    await page.getByRole('button', {name: 'Ungroup', exact: true}).waitFor()
})

test('locking a group excludes all members from marquee selection and erasing until either member is unlocked', async t => {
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
    await drag(page, [270, 150], [800, 310])
    assert.deepEqual(await selected.allInnerTexts(), ['Diamond'])
    await page.keyboard.press('e')
    await drag(page, [280, 230], [800, 230])
    await rows.nth(2).waitFor({state: 'detached'})
    assert.deepEqual(await rows.allInnerTexts(), ['Ellipse', 'Rectangle'])
    await locked.first().press('Space')
    await page.getByRole('button', {name: 'Unlock selection'}).click()
    assert.equal(await locked.count(), 0)
    assert.equal(await selected.count(), 2)
    await drag(page, [360, 230], [380, 250])
    await page.getByRole('button', {name: 'Ungroup', exact: true}).click()
    const {layers} = await boardPanel(page)
    assert.deepEqual(layers.map(({x, y}) => [x, y]), [[500, 200], [330, 200]])
})

test('locked layers allow click-through but keep their own right-click and keyboard unlock actions', async t => {
    const page = await editor(t)
    const canvas = page.locator('#id-canvas')
    const position = {x: 500, y: 240}
    await draw(page, 'r', [320, 180], [560, 290])
    await page.getByRole('button', {name: 'Fill Sky'}).click()
    await draw(page, 'o', [430, 190], [570, 290])
    await page.getByRole('button', {name: 'Lock', exact: true}).click()
    await canvas.click({position})
    assert.deepEqual(await page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts(), ['Rectangle'])
    await page.getByRole('button', {name: 'Unlock selection'}).waitFor({state: 'hidden'})
    await canvas.click({position, button: 'right'})
    await action(page, 'Unlock').waitFor()
    assert.equal(await action(page, 'Delete').count(), 0)
    await page.keyboard.press('Meta+Shift+l')
    assert.equal(await page.getByRole('menu').count(), 0)
    assert.equal(await page.locator('[aria-description="Locked"]').count(), 0)
    await page.keyboard.press('Meta+Shift+l')
    await page.locator('.canvas-objects button').first().press('Shift+F10')
    assert.equal(await action(page, 'Move down').count(), 0)
    await action(page, 'Unlock').press('Enter')
    await canvas.click({position})
    assert.deepEqual(await page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts(), ['Ellipse'])
})

test('Shift-click through a lock adds only editable layers even with pointer jitter', async t => {
    const page = await editor(t)
    const selected = page.locator('.canvas-objects button[aria-pressed=true]')
    await draw(page, 'r', [320, 180], [560, 290])
    await page.getByRole('button', {name: 'Fill Sky'}).click()
    await draw(page, 'o', [430, 190], [570, 290])
    await page.keyboard.press('Control+Shift+l')
    await page.keyboard.down('Shift')
    await page.mouse.click(500, 240)
    await page.keyboard.up('Shift')
    assert.deepEqual(await selected.allInnerTexts(), ['Rectangle'])
    await draw(page, 'd', [600, 180], [700, 280])
    await page.keyboard.down('Shift')
    await drag(page, [500, 240], [502, 240])
    await page.keyboard.up('Shift')
    assert.deepEqual(await selected.allInnerTexts(), ['Diamond', 'Rectangle'])
    await page.keyboard.press('Delete')
    assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Ellipse'])
})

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

test('Unlock still targets the locked row when a pending paste inserts a layer above it', async t => {
    const page = await editor(t, () => {
        navigator.clipboard.read = () => new Promise(resolve => {
            window.finishPaste = () => resolve([{types: ['text/plain'], getType: () => new Blob(['Late paste'])}])
        })
    })

    await draw(page, 'r', [330, 180], [490, 280])
    await page.keyboard.press('Control+Shift+l')
    await page.mouse.click(350, 430, {button: 'right'})
    await action(page, 'Paste').click()
    const labels = page.locator('.canvas-objects button')
    await labels.press('Shift+F10')
    const unlock = action(page, 'Unlock')
    await unlock.waitFor()
    await page.evaluate(() => window.finishPaste())
    await labels.getByText('Late paste', {exact: true}).waitFor()
    await unlock.click()
    const locked = page.locator('[aria-description="Locked"]')
    assert.deepEqual(await locked.allInnerTexts(), [])
    await page.keyboard.press('Control+z')
    assert.deepEqual(await locked.allInnerTexts(), ['Rectangle'])
    await page.keyboard.press('Control+Shift+z')
    await page.reload()
    await labels.nth(1).waitFor()
    assert.deepEqual(await labels.allInnerTexts(), ['Late paste', 'Rectangle'])
    assert.deepEqual(await locked.allInnerTexts(), [])
})

test('cancelled eraser previews never fade locked group members or add an undo step', async t => {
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
    for (const cancel of ['Escape', 'pointercancel']) {
        await page.mouse.move(290, 240)
        await page.mouse.down()
        await page.mouse.move(640, 240)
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

test('touch users can lock and unlock without hovering over a layer', async t => {
    const page = await phone(t, '?demo=release')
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
