const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, boardPanel, setZoom, mouseInput} = require('../test-support/editor.cjs')

async function editingText(t, options) {
    const page = await editor(t, null, options)
    await page.keyboard.press('r')
    await page.getByRole('button', {name: 'Fill Sky'}).click()
    await drag(page, [350, 180], [550, 300])
    await page.keyboard.press('t')
    await page.mouse.click(430, 450)
    await page.keyboard.type('ABC')
    return page
}

test('the first drag outside text moves the pressed shape as a separate undo step', async t => {
    const page = await editingText(t)
    await drag(page, [450, 240], [550, 340])
    assert.equal(await page.locator('#id-text').count(), 0)
    const [text, rect] = (await boardPanel(page)).layers
    assert.equal(text.text, 'ABC')
    assert.deepEqual([rect.x, rect.y], [450, 280])
    await page.keyboard.press('Control+z')
    assert.deepEqual((await boardPanel(page)).layers, [text, {...rect, x: 350, y: 180}])
    await page.keyboard.press('Control+z')
    assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Rectangle'])
})

test('a click outside only submits text and a fast drag from label editing uses the release', async t => {
    const page = await editingText(t)
    await page.mouse.click(450, 240)
    assert.equal(await page.locator('#id-text').count(), 0)
    assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 0)
    await page.mouse.dblclick(450, 240)
    await page.getByRole('textbox', {name: 'Shape label'}).fill('Label')
    const send = await mouseInput(page)
    await send('mousePressed', 435, 450)
    await send('mouseReleased', 535, 450)
    const [text, rect] = (await boardPanel(page)).layers
    assert.equal(rect.label.text, 'Label')
    assert.equal(text.x, 530)
})

test('a browser double-click needs nearby canvas clicks in screen pixels', async t => {
    const page = await editor(t)
    await setZoom(page, 200)
    const canvas = page.locator('#id-canvas')
    const input = page.locator('#id-text')
    await page.mouse.click(400, 270)
    await page.mouse.click(430, 290)
    await canvas.dispatchEvent('dblclick', {clientX: 430, clientY: 290})
    assert.equal(await input.count(), 0)
    await page.mouse.click(465, 290)
    await canvas.dispatchEvent('dblclick', {clientX: 465, clientY: 290})
    assert.ok(await input.isVisible())
})

test('keyboard submission during a held click cancels the pending text drag', async t => {
    const page = await editingText(t)
    await page.mouse.move(450, 240)
    await page.mouse.down()
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('#id-text').count(), 0)
    await page.mouse.move(550, 340)
    await page.mouse.up()
    assert.deepEqual(await selected(page), ['ABC'])
    const [text, rect] = (await boardPanel(page)).layers
    assert.equal(text.text, 'ABC')
    assert.deepEqual([rect.x, rect.y], [350, 180])
})

function selected(page) {
    return page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts()
}

test('Escape finishes a label during an outside press and keeps the edited shape selected', async t => {
    const page = await editingText(t)
    await page.keyboard.press('Escape')
    await page.mouse.dblclick(450, 240)
    await page.keyboard.type('Label')
    await page.mouse.move(700, 240)
    await page.mouse.down()
    await page.keyboard.press('Escape')
    await page.mouse.up()
    assert.equal(await page.locator('#id-text').count(), 0)
    assert.deepEqual(await selected(page), ['Label'])
    assert.equal((await boardPanel(page)).layers[1].label.text, 'Label')
})

test('Escape during an outside press with Text locked does not reopen the editor on release', async t => {
    const page = await editor(t)
    await page.keyboard.press('q')
    await page.keyboard.press('t')
    await page.mouse.click(430, 300)
    await page.keyboard.type('Locked')
    await page.mouse.move(700, 300)
    await page.mouse.down()
    await page.keyboard.press('Escape')
    await page.mouse.up()
    assert.equal(await page.locator('#id-text').count(), 0)
    assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Locked'])
    assert.equal(await page.locator('.tools button[aria-label=Text]').getAttribute('aria-pressed'), 'true')
})

test('slight movement when clicking outside the editor only submits text', async t => {
    const page = await editingText(t)
    await drag(page, [450, 240], [451, 240], 1)
    assert.equal(await page.locator('#id-text').count(), 0)
    assert.deepEqual(await selected(page), [])
    assert.equal((await boardPanel(page)).layers[1].x, 350)
})

test('Escape after dragging from text editing rolls back the drag and its selection', async t => {
    const page = await editingText(t)
    await page.mouse.move(450, 240)
    await page.mouse.down()
    await page.mouse.move(550, 340)
    assert.deepEqual(await selected(page), ['Rectangle'])
    await page.keyboard.press('Escape')
    await page.mouse.up()
    assert.deepEqual(await selected(page), [])
    const [text, rect] = (await boardPanel(page)).layers
    assert.equal(text.text, 'ABC')
    assert.deepEqual([rect.x, rect.y], [350, 180])
    await page.keyboard.press('Control+z')
    assert.deepEqual((await boardPanel(page)).layers, [rect])
})

async function editingGroupLabel(t, options) {
    const page = await editor(t, null, options)
    await page.keyboard.press('r')
    await page.getByRole('button', {name: 'Fill Sky'}).click()
    await drag(page, [300, 180], [420, 300])
    await page.keyboard.press('o')
    await drag(page, [500, 180], [620, 300])
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Control+g')
    await page.mouse.dblclick(360, 240)
    await page.mouse.dblclick(360, 240)
    await page.getByRole('textbox', {name: 'Shape label'}).fill('Label')
    return page
}

test('dragging from a group label to its sibling moves only the sibling', async t => {
    const page = await editingGroupLabel(t)
    await drag(page, [560, 240], [560, 340])
    assert.deepEqual(await selected(page), ['Ellipse'])
    const [ellipse, rect] = (await boardPanel(page)).layers
    assert.deepEqual([ellipse.y, rect.y, rect.label.text], [280, 180, 'Label'])
})

async function touchInput(page) {
    const client = await page.context().newCDPSession(page)
    return (action, ...points) => client.send('Input.dispatchTouchEvent', {
        type: 'touch' + action,
        touchPoints: points.map(([x, y], index) => ({id: index + 1, x, y})),
    })
}

test('cancelling a touch or pinching during a slight movement preserves the text caret', async t => {
    const page = await editingText(t, {hasTouch: true})
    const touch = await touchInput(page)
    await page.keyboard.press('ArrowLeft')
    await touch('Start', [450, 240])
    await touch('Cancel')
    assert.ok(await page.locator('#id-text:focus').isVisible())
    await touch('Start', [450, 240])
    await touch('Move', [451, 240])
    await touch('Start', [451, 240], [651, 240])
    await touch('Move', [400, 240], [700, 240])
    await touch('End')
    assert.deepEqual(await selected(page), [])
    assert.ok(await page.locator('#id-text:focus').isVisible())
    await page.keyboard.type('e')
    assert.equal(await page.locator('#id-text').innerText(), 'ABeC')
})

test('pinching after a drag commits text and cancels the move and selection', async t => {
    const page = await editingText(t, {hasTouch: true})
    const touch = await touchInput(page)
    await touch('Start', [450, 240])
    await touch('Move', [500, 240])
    assert.deepEqual(await selected(page), ['Rectangle'])
    await touch('Start', [500, 240], [700, 240])
    await touch('End')
    assert.deepEqual(await selected(page), [])
    const [text, rect] = (await boardPanel(page)).layers
    assert.equal(text.text, 'ABC')
    assert.equal(rect.x, 350)
})

test('a tiny move before a fast release from label editing preserves the full drag distance', async t => {
    const page = await editingText(t)
    await page.keyboard.press('Escape')
    await page.mouse.dblclick(450, 240)
    await page.getByRole('textbox', {name: 'Shape label'}).fill('Label')
    const send = await mouseInput(page)
    await send('mousePressed', 435, 450)
    await send('mouseMoved', 437, 452)
    await send('mouseReleased', 535, 550)
    const [text, rect] = (await boardPanel(page)).layers
    await page.keyboard.press('Control+z')
    const [previous, previousRect] = (await boardPanel(page)).layers
    assert.deepEqual([text.x - previous.x, text.y - previous.y], [100, 100])
    assert.equal(rect.label.text, 'Label')
    assert.deepEqual(rect, previousRect)
})

test('undoing a sibling drag preserves typing during the held press as part of the label edit', async t => {
    const page = await editingGroupLabel(t)
    await page.mouse.move(560, 240)
    await page.mouse.down()
    await page.keyboard.type('XYZ')
    await page.mouse.move(640, 240)
    await page.mouse.up()
    const [ellipse, rect] = (await boardPanel(page)).layers
    assert.deepEqual([ellipse.x, rect.label.text], [580, 'LabelXYZ'])
    await page.keyboard.press('Control+z')
    assert.deepEqual((await boardPanel(page)).layers, [{...ellipse, x: 500}, rect])
    await page.keyboard.press('Control+z')
    assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Ellipse', 'Rectangle'])
})

for (const {key, interruption} of cartesian({
    key: ['Escape', 'Control+Enter'],
    interruption: ['touchCancel', 'pinch', 'blur', 'touchEnd'],
})) {
    test(`${interruption} keeps the label selected after ${key} submits it during a held touch`, async t => {
        const page = await editingGroupLabel(t, {hasTouch: true})
        const touch = await touchInput(page)
        await touch('Start', [560, 240])
        await page.keyboard.press(key)
        assert.deepEqual(await selected(page), ['Label'])
        if (interruption === 'touchCancel') {
            await touch('Cancel')
        } else {
            if (interruption === 'pinch') {
                await touch('Start', [560, 240], [760, 240])
            } else if (interruption === 'blur') {
                await page.evaluate(() => window.dispatchEvent(new Event('blur')))
            }

            await touch('End')
        }

        assert.deepEqual(await selected(page), ['Label'])
        await page.keyboard.press('Delete')
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Ellipse'])
    })
}
