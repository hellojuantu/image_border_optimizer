const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {setWidth, editor, drag} = require('../test-support/editor.cjs')

const button = (page, name) => page.getByRole('button', {name, exact: true})

async function layers(page) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')])
    const file = await readFile(await download.path())
    return JSON.parse(file.subarray(4, 4 + file.readUInt32BE(0))).layers
}

async function pair(page) {
    await page.keyboard.press('r')
    await drag(page, [340, 150], [460, 230])
    await page.keyboard.press('o')
    await drag(page, [550, 150], [670, 230])
}

test('saved palettes keep distinct valid colors when pins repeat or are invalid', async t => {
    const page = await editor(t, () => {
        localStorage.setItem('inktack.picks.false', JSON.stringify(['#E03131', '#e03131', null, '#1971C2', 'transparent']))
        localStorage.setItem('inktack.picks.true', JSON.stringify([123, 'transparent', '#AbCdEf', 'none', 'bad']))
    })

    await page.keyboard.press('r')
    const palettes = page.locator('.ink-palette')
    const colors = palette => palette.locator('button').evaluateAll(nodes => nodes.map(node => node.value))
    assert.deepEqual(await colors(palettes.first()), ['#e03131', '#1e1e1e', '#2f9e44', '#1971c2', 'transparent'])
    assert.deepEqual(await colors(palettes.last()), ['#a5d8ff', '#ffc9c9', '#abcdef', 'none', '#ffec99'])
    await button(page, 'Blue').click()
    await drag(page, [340, 150], [460, 230])
    assert.equal((await layers(page))[0].color, '#1971c2')
})

test('dropping an uppercase pin swaps it with the matching preset', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    const dataTransfer = await page.evaluateHandle(() => {
        const data = new DataTransfer()
        data.setData('application/x-inktack-color', '#1971C2')
        return data
    })

    await button(page, 'Graphite').dispatchEvent('drop', {dataTransfer})
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('inktack.picks.false')))
    assert.deepEqual(saved, ['#1971c2', '#e03131', '#2f9e44', '#1e1e1e', '#f08c00'])
})

test('mixed selection styles show differences and apply each change in one undo step', async t => {
    const page = await editor(t)
    await pair(page)
    const opacity = page.getByLabel('Opacity')
    await button(page, 'Red').click()
    await button(page, 'Fill Mint').click()
    await setWidth(page, 4)
    await button(page, 'Dashed').click()
    await opacity.fill('50')
    await page.locator('.canvas-objects button').last().press('Shift+Space')
    const original = await layers(page)
    const color = button(page, 'Stroke color')
    assert.equal(await color.getAttribute('aria-description'), 'Mixed')
    assert.equal(await button(page, 'Fill').getAttribute('aria-description'), 'Mixed')
    assert.equal(await button(page, '4 px').getAttribute('aria-pressed'), 'mixed')
    assert.equal(await button(page, '2 px').getAttribute('aria-pressed'), 'mixed')
    assert.equal(await opacity.getAttribute('aria-valuetext'), 'Mixed')
    assert.equal(await button(page, 'Solid').getAttribute('aria-pressed'), 'mixed')
    assert.equal(await button(page, 'Dashed').getAttribute('aria-pressed'), 'mixed')
    await color.click()
    const hex = page.getByLabel('Hex color')
    await hex.fill('#365172')
    await hex.press('Escape')
    assert.deepEqual(await layers(page), original)
    await color.click()
    await hex.fill('#365172')
    await hex.press('Enter')
    assert.equal(await color.getAttribute('aria-description'), '#365172')
    assert.deepEqual((await layers(page)).map(layer => layer.color), ['#365172', '#365172'])
    await button(page, 'Undo').click()
    assert.deepEqual(await layers(page), original)
    await button(page, 'Redo').click()
    assert.deepEqual((await layers(page)).map(layer => layer.color), ['#365172', '#365172'])
})

test('group styles preserve free text and affect only supported shape and line fields', async t => {
    const page = await editor(t)
    await pair(page)
    await page.keyboard.press('l')
    await drag(page, [350, 300], [660, 310])
    await page.keyboard.press('t')
    await page.mouse.click(360, 370)
    await page.locator('#id-text').fill('Note')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Control+g')
    const original = await layers(page)
    await button(page, 'Blue').click()
    await button(page, 'Fill Sky').click()
    await setWidth(page, 4)
    await button(page, 'Dotted').click()
    await page.getByLabel('Opacity').fill('61')
    const changed = await layers(page)
    const color = '#1971c2'
    assert.deepEqual(changed, original.map(layer => {
        if (layer.type === 'text') {
            return {...layer, color}
        }

        const style = {...layer, color, border: 4, pattern: 'Dotted', opacity: 61}
        return layer.type === 'line' ? style : {...style, fill: '#a5d8ff'}
    }))

    await page.reload()
    await page.locator('.canvas-objects button').first().press('Space')
    assert.equal(await button(page, 'Fill Sky').getAttribute('aria-pressed'), 'true')
    assert.equal(await page.getByRole('button', {name: '4 px'}).getAttribute('aria-pressed'), 'true')
    assert.equal(await page.getByLabel('Opacity').getAttribute('aria-valuetext'), '61%')
    await button(page, 'Lock').click()
    assert.equal(await page.locator('.gen-attribute .property-row').count(), 0)
    await button(page, 'Unlock').click()
    assert.deepEqual(await layers(page), changed)
})

test('stroke presets follow exact widths, mixed selections and undo', async t => {
    const page = await editor(t)
    await pair(page)
    const thick = button(page, '4 px')
    const medium = button(page, '2 px')
    assert.equal(await medium.getAttribute('aria-pressed'), 'true')
    await thick.click()
    assert.equal(await thick.getAttribute('aria-pressed'), 'true')
    await page.keyboard.press('Control+a')
    assert.equal(await thick.getAttribute('aria-pressed'), 'mixed')
    assert.equal(await medium.getAttribute('aria-pressed'), 'mixed')
    const original = await layers(page)
    await medium.click()
    assert.deepEqual((await layers(page)).map(layer => layer.border), [2, 2])
    await button(page, 'Undo').click()
    assert.deepEqual(await layers(page), original)
    await page.keyboard.press('Control+a')
    await setWidth(page, 1)
    assert.deepEqual((await layers(page)).map(layer => layer.border), [1, 1])
    assert.equal(await medium.getAttribute('aria-pressed'), 'false')
    await setWidth(page, 2)
    assert.equal(await medium.getAttribute('aria-pressed'), 'true')
})

for (const {method, width} of cartesian({
    method: ['click', 'keyboard', 'tap'],
    width: [4, 1],
})) {
    test(`${method} on the ${width} px preset applies to all selected shapes in one undo step`, async t => {
        const page = await editor(t, null, {hasTouch: method === 'tap'})
        await pair(page)
        const preset = button(page, `${width} px`)
        await preset.click()
        await page.keyboard.press('Control+a')
        assert.equal(await preset.getAttribute('aria-pressed'), 'mixed')
        if (method === 'keyboard') {
            await preset.press('Enter')
        } else {
            await preset[method]()
        }

        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 2)
        assert.deepEqual((await layers(page)).map(layer => layer.border), [width, width])
        assert.equal(await preset.getAttribute('aria-pressed'), 'true')
        await button(page, 'Undo').click()
        assert.deepEqual((await layers(page)).map(layer => layer.border), [width, 2])
    })
}

test('shape, line and pen widths only offer three presets', async t => {
    const page = await editor(t)
    for (const tool of ['r', 'd', 'o', 'a', 'l', 'p']) {
        await page.keyboard.press(tool)
        const widths = page.getByRole('group', {name: 'Line widths'})
        assert.deepEqual(await widths.locator('button').evaluateAll(nodes => nodes.map(node => node.value)), ['1', '2', '4'])
        assert.equal(await widths.locator('input').count(), 0)
    }
})

test('inspector layer and action icons operate on the selected shapes as a unit', async t => {
    const page = await editor(t)
    await pair(page)
    const press = name => page.locator('.selection-bar').getByRole('button', {name, exact: true}).click()
    const order = () => page.locator('.canvas-objects button').allInnerTexts()
    await press('Send to back')
    assert.deepEqual(await order(), ['Rectangle', 'Ellipse'])
    await press('Bring forward')
    assert.deepEqual(await order(), ['Ellipse', 'Rectangle'])
    await page.keyboard.press('Control+a')
    await press('Group')
    await press('Duplicate')
    assert.deepEqual(await order(), ['Ellipse', 'Rectangle', 'Ellipse', 'Rectangle'])
    await press('Lock')
    assert.equal(await page.locator('.selection-bar button').count(), 1)
    await press('Unlock')
    await press('Ungroup')
    await press('Delete')
    assert.deepEqual(await order(), ['Ellipse', 'Rectangle'])
    await page.keyboard.press('Control+z')
    assert.equal((await order()).length, 4)
})
