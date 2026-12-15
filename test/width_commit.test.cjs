const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, confirmOpenBoard, drag, setWidth, boardPanel} = require('../test-support/editor.cjs')

async function drawShape(t, key = 'r') {
    const page = await editor(t)
    await page.keyboard.press(key)
    await drag(page, [340, 140], [540, 240])
    return page
}

async function ellipse(page) {
    await page.getByTitle('Ellipse', {exact: true}).click()
    await drag(page, [600, 140], [740, 240])
}

for (const {ellipseWidth, width} of cartesian({
    ellipseWidth: [4, 1],
    width: [1, 4],
})) {
    test(`opacity and width presets have separate undo steps for mixed selections [ellipse=${ellipseWidth}, width=${width}]`, async t => {
        const page = await drawShape(t)
        await ellipse(page)
        await setWidth(page, ellipseWidth)
        await page.keyboard.press('Control+a')
        await setWidth(page, width)
        await page.getByLabel('Opacity').click()
        const styles = async () => (await boardPanel(page)).layers.map(({border, opacity}) => [border, opacity])
        assert.deepEqual(await styles(), [[width, 50], [width, 50]])
        await page.getByTitle('Undo').click()
        assert.deepEqual(await styles(), [[width, 100], [width, 100]])
        await page.getByTitle('Undo').click()
        assert.deepEqual(await styles(), [[ellipseWidth, 100], [2, 100]])
    })
}

for (const {width, offset} of cartesian({
    width: [4, 1],
    offset: [[40, 40], [-40, -20]],
})) {
    test(`undo after a drag restores the position before undoing the width [width=${width}, offset=${offset}]`, async t => {
        const page = await drawShape(t)
        await setWidth(page, width)
        const [dx, dy] = offset
        await drag(page, [440, 140], [440 + dx, 140 + dy])
        const geometry = async () => (await boardPanel(page)).layers.map(({x, y, border}) => [x, y, border])
        assert.deepEqual(await geometry(), [[340 + dx, 140 + dy, width]])
        await page.keyboard.press('Control+z')
        assert.deepEqual(await geometry(), [[340, 140, width]])
        await page.keyboard.press('Control+z')
        assert.deepEqual(await geometry(), [[340, 140, 2]])
    })
}

for (const {shape, width} of cartesian({
    shape: [{key: 'r', name: 'Rectangle'}, {key: 'o', name: 'Ellipse'}],
    width: [1, 4],
})) {
    test(`undoing open board retains the width entered before the file picker [${shape.name}, width=${width}]`, async t => {
        const page = await drawShape(t, shape.key)
        const [file] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')])
        await setWidth(page, width)
        await page.keyboard.press('Control+o')
        const chooser = await confirmOpenBoard(page)
        await chooser.setFiles(await file.path())
        await page.locator('.canvas-objects button[aria-pressed=false]').waitFor()
        assert.equal((await boardPanel(page)).layers[0].border, 2)
        await page.keyboard.press('Control+z')
        assert.equal((await boardPanel(page)).layers[0].border, width)
    })

    test(`an immediate reload keeps the selected preset [${shape.name}, width=${width}]`, async t => {
        const page = await drawShape(t, shape.key)
        await setWidth(page, width)
        await page.reload()
        await page.locator('.canvas-objects button').press('Space')
        assert.equal((await boardPanel(page)).layers[0].border, width)
    })

    test(`duplicating from a width preset copies the selected width as a separate undo step [${shape.name}, width=${width}]`, async t => {
        const page = await drawShape(t, shape.key)
        await setWidth(page, width)
        assert.ok(await page.getByRole('button', {name: width + ' px', exact: true}).evaluate(button => button === document.activeElement))
        await page.keyboard.press('Control+d')

        const positions = async () => (await boardPanel(page)).layers.map(({x, border}) => [x, border])
        assert.deepEqual(await positions(), [[356, width], [340, width]])
        await page.keyboard.press('Control+z')
        assert.deepEqual(await positions(), [[340, width]])
        await page.keyboard.press('Control+z')
        assert.deepEqual(await positions(), [[340, 2]])
    })
}

for (const {preset, matchingLayer} of cartesian({
    preset: [['Home', 0], ['End', 100], ['click', 50]],
    matchingLayer: ['first', 'last'],
})) {
    const [action, value] = preset
    test(`${action} resolves mixed opacity when the ${matchingLayer} layer already has the requested value`, async t => {
        const page = await drawShape(t)
        const opacity = page.getByLabel('Opacity')
        const firstMatches = matchingLayer === 'first'
        const original = firstMatches ? [value, 45] : [45, value]
        await opacity.fill(String(original[1]))
        await ellipse(page)
        await opacity.fill(String(original[0]))
        await page.locator('.canvas-objects button').last().press('Shift+Space')
        assert.equal(await opacity.getAttribute('aria-valuetext'), 'Mixed')
        if (action === 'click') {
            await opacity.click()
        } else {
            await opacity.press(action)
        }

        assert.equal(await opacity.getAttribute('aria-valuetext'), value + '%')
        const values = async () => (await boardPanel(page)).layers.map(layer => layer.opacity)
        assert.deepEqual(await values(), [value, value])
        const {width, height} = await opacity.boundingBox()
        await opacity.click({position: {x: width / 4, y: height / 2}})
        const next = Number(await opacity.inputValue())
        assert.notEqual(next, value)
        await page.keyboard.press('Control+z')
        assert.deepEqual(await values(), [value, value])
        await page.getByTitle('Undo').click()
        assert.deepEqual(await values(), original)
        await page.keyboard.press('Control+Shift+z')
        assert.deepEqual(await values(), [value, value])
        await page.keyboard.press('Control+Shift+z')
        assert.deepEqual(await values(), [next, next])
    })
}

for (const {width, nudge} of cartesian({
    width: [1, 4],
    nudge: [{key: 'ArrowRight', x: 341}, {key: 'Shift+ArrowLeft', x: 330}],
})) {
    test(`nudging from a focused width preset preserves the width [width=${width}, ${nudge.key}]`, async t => {
        const page = await drawShape(t)
        await setWidth(page, width)
        await page.keyboard.press(nudge.key)
        const {x, border} = (await boardPanel(page)).layers[0]
        assert.deepEqual([x, border], [nudge.x, width])
        await page.keyboard.press('Control+z')
        assert.equal((await boardPanel(page)).layers[0].border, width)
    })
}
