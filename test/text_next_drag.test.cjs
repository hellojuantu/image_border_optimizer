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

for (const {dx, dy} of cartesian({
    dx: [100, -10],
    dy: [100, 0],
})) {
    test(`the first drag outside text moves the pressed shape as a separate undo step [dx=${dx}, dy=${dy}]`, async t => {
        const page = await editingText(t)
        await drag(page, [450, 240], [450 + dx, 240 + dy])
        assert.equal(await page.locator('#id-text').count(), 0)
        const [text, rect] = (await boardPanel(page)).layers
        assert.equal(text.text, 'ABC')
        assert.deepEqual([rect.x, rect.y], [350 + dx, 180 + dy])
        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers, [text, {...rect, x: 350, y: 180}])
        await page.keyboard.press('Control+z')
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Rectangle'])
    })

    test(`Escape after dragging from text editing rolls back the drag and its selection [dx=${dx}, dy=${dy}]`, async t => {
        const page = await editingText(t)
        await page.mouse.move(450, 240)
        await page.mouse.down()
        await page.mouse.move(450 + dx, 240 + dy)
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
}

for (const {clickX, dx} of cartesian({
    clickX: [450, 700],
    dx: [100, -10],
})) {
    test(`a click outside only submits text and a fast drag from label editing uses the release [clickX=${clickX}, dx=${dx}]`, async t => {
        const page = await editingText(t)
        await page.mouse.click(clickX, 240)
        assert.equal(await page.locator('#id-text').count(), 0)
        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 0)
        await page.mouse.dblclick(450, 240)
        await page.getByRole('textbox', {name: 'Shape label'}).fill('Label')
        const send = await mouseInput(page)
        await send('mousePressed', 435, 450)
        await send('mouseReleased', 435 + dx, 450)
        const [text, rect] = (await boardPanel(page)).layers
        assert.equal(rect.label.text, 'Label')
        assert.equal(text.x, 430 + dx)
    })
}

for (const {zoom, clicks} of cartesian({
    zoom: [200, 75],
    clicks: [
        {far: [430, 290], near: [465, 290]},
        {far: [400, 306], near: [421, 334]},
    ],
})) {
    test(`a browser double-click needs nearby canvas clicks in screen pixels [${zoom}%, ${clicks.far} to ${clicks.near}]`, async t => {
        const page = await editor(t)
        await setZoom(page, zoom)
        const canvas = page.locator('#id-canvas')
        const input = page.locator('#id-text')
        async function doubleClick([clientX, clientY]) {
            await page.mouse.click(clientX, clientY)
            await canvas.dispatchEvent('dblclick', {clientX, clientY})
        }

        await page.mouse.click(400, 270)
        await doubleClick(clicks.far)
        assert.equal(await input.count(), 0)
        await doubleClick(clicks.near)
        assert.ok(await input.isVisible())
    })
}

for (const {key, release} of cartesian({
    key: ['Escape', 'Control+Enter'],
    release: [[550, 340], [440, 240]],
})) {
    test(`keyboard submission during a held click cancels the pending text drag [${key}, release=${release}]`, async t => {
        const page = await editingText(t)
        await page.mouse.move(450, 240)
        await page.mouse.down()
        await page.keyboard.press(key)
        assert.equal(await page.locator('#id-text').count(), 0)
        await page.mouse.move(...release)
        await page.mouse.up()
        assert.deepEqual(await selected(page), ['ABC'])
        const [text, rect] = (await boardPanel(page)).layers
        assert.equal(text.text, 'ABC')
        assert.deepEqual([rect.x, rect.y], [350, 180])
    })
}

function selected(page) {
    return page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts()
}

for (const {label, press} of cartesian({
    label: ['Label', 'L'],
    press: [[700, 240], [435, 450]],
})) {
    test(`Escape finishes a label during an outside press and keeps the edited shape selected [${label}, press=${press}]`, async t => {
        const page = await editingText(t)
        await page.keyboard.press('Escape')
        await page.mouse.dblclick(450, 240)
        await page.keyboard.type(label)
        await page.mouse.move(...press)
        await page.mouse.down()
        await page.keyboard.press('Escape')
        await page.mouse.up()
        assert.equal(await page.locator('#id-text').count(), 0)
        assert.deepEqual(await selected(page), [label])
        assert.equal((await boardPanel(page)).layers[1].label.text, label)
    })
}

for (const {text, dy} of cartesian({
    text: ['Locked', 'q'],
    dy: [0, 40],
})) {
    test(`Escape during an outside press with Text locked does not reopen the editor on release [text=${text}, dy=${dy}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('q')
        await page.keyboard.press('t')
        await page.mouse.click(430, 300)
        await page.keyboard.type(text)
        await page.mouse.move(700, 300)
        await page.mouse.down()
        if (dy) {
            await page.mouse.move(700, 300 + dy)
        }

        await page.keyboard.press('Escape')
        await page.mouse.up()
        assert.equal(await page.locator('#id-text').count(), 0)
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), [text])
        assert.equal(await page.locator('.tools button[aria-label=Text]').getAttribute('aria-pressed'), 'true')
    })
}

for (const {dx, dy} of cartesian({
    dx: [1, 9],
    dy: [0, -4],
})) {
    test(`slight movement when clicking outside the editor only submits text [dx=${dx}, dy=${dy}]`, async t => {
        const page = await editingText(t)
        await drag(page, [450, 240], [450 + dx, 240 + dy], 1)
        assert.equal(await page.locator('#id-text').count(), 0)
        assert.deepEqual(await selected(page), [])
        const rect = (await boardPanel(page)).layers[1]
        assert.deepEqual([rect.x, rect.y], [350, 180])
    })
}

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

for (const {pressX, dy} of cartesian({
    pressX: [560, 605],
    dy: [100, -80],
})) {
    test(`dragging from a group label to its sibling moves only the sibling [pressX=${pressX}, dy=${dy}]`, async t => {
        const page = await editingGroupLabel(t)
        await drag(page, [pressX, 240], [pressX, 240 + dy])
        assert.deepEqual(await selected(page), ['Ellipse'])
        const [ellipse, rect] = (await boardPanel(page)).layers
        assert.deepEqual([ellipse.y, rect.y, rect.label.text], [180 + dy, 180, 'Label'])
    })
}

async function touchInput(page) {
    const client = await page.context().newCDPSession(page)
    return (action, ...points) => client.send('Input.dispatchTouchEvent', {
        type: 'touch' + action,
        touchPoints: points.map(([x, y], index) => ({id: index + 1, x, y})),
    })
}

for (const {caret, dx} of cartesian({
    caret: [
        {left: 1, expected: 'ABeC'},
        {left: 2, expected: 'AeBC'},
    ],
    dx: [1, -9],
})) {
    test(`cancelling a touch or pinching during a slight movement preserves the text caret [left=${caret.left}, dx=${dx}]`, async t => {
        const page = await editingText(t, {hasTouch: true})
        const touch = await touchInput(page)
        for (let i = 0; i < caret.left; i++) {
            await page.keyboard.press('ArrowLeft')
        }

        await touch('Start', [450, 240])
        await touch('Cancel')
        assert.ok(await page.locator('#id-text:focus').isVisible())
        await touch('Start', [450, 240])
        await touch('Move', [450 + dx, 240])
        await touch('Start', [450 + dx, 240], [650 + dx, 240])
        await touch('Move', [400, 240], [700, 240])
        await touch('End')
        assert.deepEqual(await selected(page), [])
        assert.ok(await page.locator('#id-text:focus').isVisible())
        await page.keyboard.type('e')
        assert.equal(await page.locator('#id-text').innerText(), caret.expected)
    })
}

for (const {dx, second} of cartesian({
    dx: [50, -50],
    second: [[700, 240], [435, 450]],
})) {
    test(`pinching after a drag commits text and cancels the move and selection [dx=${dx}, second=${second}]`, async t => {
        const page = await editingText(t, {hasTouch: true})
        const touch = await touchInput(page)
        await touch('Start', [450, 240])
        await touch('Move', [450 + dx, 240])
        assert.deepEqual(await selected(page), ['Rectangle'])
        await touch('Start', [450 + dx, 240], second)
        await touch('End')
        assert.deepEqual(await selected(page), [])
        const [text, rect] = (await boardPanel(page)).layers
        assert.equal(text.text, 'ABC')
        assert.equal(rect.x, 350)
    })
}

for (const {jitter, delta} of cartesian({
    jitter: [[2, 2], [-9, 0]],
    delta: [[100, 100], [-60, -50]],
})) {
    test(`a tiny move before a fast release from label editing preserves the full drag distance [jitter=${jitter}, delta=${delta}]`, async t => {
        const page = await editingText(t)
        await page.keyboard.press('Escape')
        await page.mouse.dblclick(450, 240)
        await page.getByRole('textbox', {name: 'Shape label'}).fill('Label')
        const send = await mouseInput(page)
        await send('mousePressed', 435, 450)
        await send('mouseMoved', 435 + jitter[0], 450 + jitter[1])
        await send('mouseReleased', 435 + delta[0], 450 + delta[1])
        const [text, rect] = (await boardPanel(page)).layers
        await page.keyboard.press('Control+z')
        const [previous, previousRect] = (await boardPanel(page)).layers
        assert.deepEqual([text.x - previous.x, text.y - previous.y], delta)
        assert.equal(rect.label.text, 'Label')
        assert.deepEqual(rect, previousRect)
    })
}

for (const {typed, dx} of cartesian({
    typed: ['XYZ', 'k'],
    dx: [80, -40],
})) {
    test(`undoing a sibling drag preserves typing during the held press as part of the label edit [typed=${typed}, dx=${dx}]`, async t => {
        const page = await editingGroupLabel(t)
        await page.mouse.move(560, 240)
        await page.mouse.down()
        await page.keyboard.type(typed)
        await page.mouse.move(560 + dx, 240)
        await page.mouse.up()
        const [ellipse, rect] = (await boardPanel(page)).layers
        assert.deepEqual([ellipse.x, rect.label.text], [500 + dx, 'Label' + typed])
        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers, [{...ellipse, x: 500}, rect])
        await page.keyboard.press('Control+z')
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Ellipse', 'Rectangle'])
    })
}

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
