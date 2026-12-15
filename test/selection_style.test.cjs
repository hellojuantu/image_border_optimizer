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

async function pair(page, first = 'r', second = 'o') {
    await page.keyboard.press(first)
    await drag(page, [340, 150], [460, 230])
    await page.keyboard.press(second)
    await drag(page, [550, 150], [670, 230])
}

for (const {stroke, fill} of cartesian({
    stroke: [
        {
            name: 'duplicate red',
            pins: ['#E03131', '#e03131', null, '#1971C2', 'transparent'],
            expected: ['#e03131', '#1e1e1e', '#2f9e44', '#1971c2', 'transparent'],
        },
        {
            name: 'duplicate green',
            pins: ['#2F9E44', 'none', '#2f9e44', '#1971C2', 'invalid'],
            expected: ['#2f9e44', '#e03131', '#1e1e1e', '#1971c2', '#f08c00'],
        },
    ],
    fill: [
        {
            name: 'clear at sky',
            pins: [123, 'transparent', '#AbCdEf', 'none', 'bad'],
            expected: ['#a5d8ff', '#ffc9c9', '#abcdef', 'none', '#ffec99'],
        },
        {
            name: 'duplicate rose',
            pins: ['#FFC9C9', '#ffc9c9', 'transparent', null, '#00BCD4'],
            expected: ['#ffc9c9', 'none', '#b2f2bb', '#a5d8ff', '#00bcd4'],
        },
    ],
})) {
    test(`saved palettes keep distinct valid colors when pins repeat or are invalid [${stroke.name}, ${fill.name}]`, async t => {
        const page = await editor(t, {
            content: `
                localStorage.setItem('inktack.picks.false', JSON.stringify(${JSON.stringify(stroke.pins)}))
                localStorage.setItem('inktack.picks.true', JSON.stringify(${JSON.stringify(fill.pins)}))
            `,
        })

        await page.keyboard.press('r')
        const palettes = page.locator('.ink-palette')
        const colors = palette => palette.locator('button').evaluateAll(nodes => nodes.map(node => node.value))
        assert.deepEqual(await colors(palettes.first()), stroke.expected)
        assert.deepEqual(await colors(palettes.last()), fill.expected)
        await button(page, 'Blue').click()
        await drag(page, [340, 150], [460, 230])
        assert.equal((await layers(page))[0].color, '#1971c2')
    })
}

for (const {pin, target} of cartesian({
    pin: [{color: '#1971C2', index: 3}, {color: '#E03131', index: 1}],
    target: [{name: 'Graphite', index: 0}, {name: 'Yellow', index: 4}],
})) {
    test(`dropping an uppercase pin swaps it with the matching preset [${pin.color}, ${target.name}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        const dataTransfer = await page.evaluateHandle(color => {
            const data = new DataTransfer()
            data.setData('application/x-inktack-color', color)
            return data
        }, pin.color)

        await button(page, target.name).dispatchEvent('drop', {dataTransfer})
        const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('inktack.picks.false')))
        const expected = ['#1e1e1e', '#e03131', '#2f9e44', '#1971c2', '#f08c00']
        expected[pin.index] = expected[target.index]
        expected[target.index] = pin.color.toLowerCase()
        assert.deepEqual(saved, expected)
    })
}

for (const {width, custom} of cartesian({
    width: [4, 1],
    custom: ['#365172', '#ff00aa'],
})) {
    test(`mixed selection styles show differences and apply each change in one undo step [${width}px, ${custom}]`, async t => {
        const page = await editor(t)
        await pair(page)
        const opacity = page.getByLabel('Opacity')
        await button(page, 'Red').click()
        await button(page, 'Fill Mint').click()
        await setWidth(page, width)
        await button(page, 'Dashed').click()
        await opacity.fill('50')
        await page.locator('.canvas-objects button').last().press('Shift+Space')
        const original = await layers(page)
        const color = button(page, 'Stroke color')
        assert.equal(await color.getAttribute('aria-description'), 'Mixed')
        assert.equal(await button(page, 'Fill').getAttribute('aria-description'), 'Mixed')
        assert.equal(await button(page, `${width} px`).getAttribute('aria-pressed'), 'mixed')
        assert.equal(await button(page, '2 px').getAttribute('aria-pressed'), 'mixed')
        assert.equal(await opacity.getAttribute('aria-valuetext'), 'Mixed')
        assert.equal(await button(page, 'Solid').getAttribute('aria-pressed'), 'mixed')
        assert.equal(await button(page, 'Dashed').getAttribute('aria-pressed'), 'mixed')
        await color.click()
        const hex = page.getByLabel('Hex color')
        await hex.fill(custom)
        await hex.press('Escape')
        assert.deepEqual(await layers(page), original)
        await color.click()
        await hex.fill(custom)
        await hex.press('Enter')
        assert.equal(await color.getAttribute('aria-description'), custom.toUpperCase())
        assert.deepEqual((await layers(page)).map(layer => layer.color), [custom, custom])
        await button(page, 'Undo').click()
        assert.deepEqual(await layers(page), original)
        await button(page, 'Redo').click()
        assert.deepEqual((await layers(page)).map(layer => layer.color), [custom, custom])
    })
}

for (const {fill, width} of cartesian({
    fill: [{name: 'Fill Sky', color: '#a5d8ff'}, {name: 'Fill Mint', color: '#b2f2bb'}],
    width: [4, 1],
})) {
    test(`group styles preserve free text and affect only supported shape and line fields [${fill.name}, ${width}px]`, async t => {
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
        await button(page, fill.name).click()
        await setWidth(page, width)
        await button(page, 'Dotted').click()
        await page.getByLabel('Opacity').fill('61')
        const changed = await layers(page)
        const color = '#1971c2'
        assert.deepEqual(changed, original.map(layer => {
            if (layer.type === 'text') {
                return {...layer, color}
            }

            const style = {...layer, color, border: width, pattern: 'Dotted', opacity: 61}
            return layer.type === 'line' ? style : {...style, fill: fill.color}
        }))

        await page.reload()
        await page.locator('.canvas-objects button').first().press('Space')
        assert.equal(await button(page, fill.name).getAttribute('aria-pressed'), 'true')
        assert.equal(await button(page, `${width} px`).getAttribute('aria-pressed'), 'true')
        assert.equal(await page.getByLabel('Opacity').getAttribute('aria-valuetext'), '61%')
        await button(page, 'Lock').click()
        assert.equal(await page.locator('.gen-attribute .property-row').count(), 0)
        await button(page, 'Unlock').click()
        assert.deepEqual(await layers(page), changed)
    })
}

for (const {initial, afterUndo} of cartesian({
    initial: [4, 1],
    afterUndo: [1, 4],
})) {
    test(`stroke presets follow exact widths, mixed selections and undo [${initial}px, then ${afterUndo}px]`, async t => {
        const page = await editor(t)
        await pair(page)
        const preset = button(page, `${initial} px`)
        const medium = button(page, '2 px')
        assert.equal(await medium.getAttribute('aria-pressed'), 'true')
        await preset.click()
        assert.equal(await preset.getAttribute('aria-pressed'), 'true')
        await page.keyboard.press('Control+a')
        assert.equal(await preset.getAttribute('aria-pressed'), 'mixed')
        assert.equal(await medium.getAttribute('aria-pressed'), 'mixed')
        const original = await layers(page)
        await medium.click()
        assert.deepEqual((await layers(page)).map(layer => layer.border), [2, 2])
        await button(page, 'Undo').click()
        assert.deepEqual(await layers(page), original)
        await page.keyboard.press('Control+a')
        await setWidth(page, afterUndo)
        assert.deepEqual((await layers(page)).map(layer => layer.border), [afterUndo, afterUndo])
        assert.equal(await medium.getAttribute('aria-pressed'), 'false')
        await setWidth(page, 2)
        assert.equal(await medium.getAttribute('aria-pressed'), 'true')
    })
}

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

for (const {order, width} of cartesian({
    order: [['r', 'd', 'o', 'a', 'l', 'p'], ['p', 'l', 'a', 'o', 'd', 'r']],
    width: [2, 1, 4],
})) {
    test(`shape, line and pen widths only offer three presets [${order.join('→')}, ${width}px]`, async t => {
        const page = await editor(t)
        const widths = page.getByRole('group', {name: 'Line widths'})
        for (const tool of order) {
            await page.keyboard.press(tool)
            if (tool === order[0] && width !== 2) {
                await setWidth(page, width)
            }

            assert.deepEqual(await widths.locator('button').evaluateAll(nodes => nodes.map(node => node.value)), ['1', '2', '4'])
            assert.equal(await widths.locator('input').count(), 0)
            assert.equal(await button(page, `${width} px`).getAttribute('aria-pressed'), 'true')
        }
    })
}

for (const {first, second} of cartesian({
    first: [{key: 'r', name: 'Rectangle'}, {key: 'd', name: 'Diamond'}],
    second: [{key: 'o', name: 'Ellipse'}, {key: 'l', name: 'Line'}],
})) {
    test(`inspector layer and action icons operate on the selected shapes as a unit [${first.name}, ${second.name}]`, async t => {
        const page = await editor(t)
        await pair(page, first.key, second.key)
        const press = name => page.locator('.selection-bar').getByRole('button', {name, exact: true}).click()
        const order = () => page.locator('.canvas-objects button').allInnerTexts()
        await press('Send to back')
        assert.deepEqual(await order(), [first.name, second.name])
        await press('Bring forward')
        assert.deepEqual(await order(), [second.name, first.name])
        await page.keyboard.press('Control+a')
        await press('Group')
        await press('Duplicate')
        assert.deepEqual(await order(), [second.name, first.name, second.name, first.name])
        await press('Lock')
        assert.equal(await page.locator('.selection-bar button').count(), 1)
        await press('Unlock')
        await press('Ungroup')
        await press('Delete')
        assert.deepEqual(await order(), [second.name, first.name])
        await page.keyboard.press('Control+z')
        assert.equal((await order()).length, 4)
    })
}
