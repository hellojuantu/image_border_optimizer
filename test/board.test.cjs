const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {saveCanvasPng, zoomPercent, boardPanel, editor, zoomAction, drag, setGrid, mouseInput} = require('../test-support/editor.cjs')

async function png(page) {
    const file = await saveCanvasPng(page)

    return readFile(await file.path())
}

async function pixel(page, bytes, x, y) {
    return page.evaluate(async ({data, x, y}) => {
        const bitmap = await createImageBitmap(new Blob([Uint8Array.from(data)]))
        const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')
        ctx.drawImage(bitmap, 0, 0)
        return Array.from(ctx.getImageData(x, y, 1, 1).data)
    }, {data: Array.from(bytes), x, y})
}

for (const {pan, zoom} of cartesian({
    pan: [
        {endX: 1010, layerX: -330},
        {endX: 620, layerX: 60},
    ],
    zoom: [
        {action: 'Zoom in', percent: '125'},
        {action: 'Zoom out', percent: '80'},
    ],
})) {
    test(`pan and zoom affect the viewport without cropping exports or displacing hits [${pan.endX}, ${zoom.action}]`, async t => {
        const page = await editor(t)
        const canvas = page.locator('#id-canvas')
        await setGrid(page, 'Dots')
        await page.getByTitle('Rectangle', {exact: true}).click()
        await page.keyboard.down('Space')
        await drag(page, [340, 120], [pan.endX, 420])
        await page.keyboard.up('Space')
        await drag(page, [340, 160], [480, 240])
        assert.equal(await page.locator('.canvas-objects button').count(), 1)
        assert.equal((await boardPanel(page)).layers[0].x, pan.layerX)
        const first = await png(page)
        assert.equal(first.readUInt32BE(16), 180)
        assert.equal(first.readUInt32BE(20), 120)
        assert.deepEqual(await pixel(page, first, 30, 21), [30, 30, 30, 255])
        await zoomAction(page, zoom.action)
        assert.equal(await zoomPercent(page), zoom.percent)
        await page.keyboard.press('h')
        await drag(page, [310, 130], [950, 390])
        assert.deepEqual(await png(page), first)
        await zoomAction(page, 'Zoom to fit')
        await page.keyboard.press('v')
        const {width, height} = await canvas.boundingBox()
        await canvas.click({position: {x: width / 2, y: height / 2 - 40}})
        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').innerText(), 'Rectangle')
        assert.equal((await boardPanel(page)).layers[0].x, pan.layerX)
        assert.equal(await page.locator('[data-board-mode]').count(), 0)
        assert.deepEqual(await png(page), first)
    })
}

for (const {control, dx} of cartesian({
    control: ['Red', '4 px', 'Minimap'],
    dx: [90, -90],
})) {
    test(`Space pans after clicking ${control} without editing the arrow [dx=${dx}]`, async t => {
        const page = await editor(t)
        await setGrid(page, 'Dots')
        await page.keyboard.press('a')
        await drag(page, [340, 180], [510, 280])
        if (control === 'Minimap') {
            await page.keyboard.press('e')
        }

        await page.getByTitle(control, {exact: true}).click()
        await page.keyboard.down('Space')
        await drag(page, [510, 280], [510 + dx, 380])
        await page.keyboard.up('Space')
        const {layers} = await boardPanel(page)
        assert.equal(layers.length, 1)
        assert.deepEqual([layers[0].toX, layers[0].toY], [510, 280])
        assert.equal(await page.locator('#id-canvas-wrapper').evaluate(node => node.style.backgroundPosition), dx + 'px 100px')
        const map = page.getByTitle('Minimap', {exact: true})
        const previous = await map.getAttribute('aria-pressed')
        await map.press('Space')
        assert.notEqual(await map.getAttribute('aria-pressed'), previous)
    })
}

for (const {gesture, key} of cartesian({
    gesture: ['click', 'drag'],
    key: ['ArrowLeft', 'ArrowRight'],
})) {
    test(`Space pans after an opacity ${gesture} while Tab restores slider keys [${key}]`, async t => {
        const page = await editor(t)
        await setGrid(page, 'Dots')
        await page.keyboard.press('a')
        await drag(page, [340, 180], [510, 280])
        const slider = page.getByLabel('Opacity')
        if (gesture === 'click') {
            await slider.click()
        } else {
            const {x, y, width, height} = await slider.boundingBox()
            await page.mouse.move(x + width - 8, y + height / 2)
            await page.mouse.down()
            await page.mouse.move(x + width / 2, y + height / 2, {steps: 5})
            await page.mouse.up()
        }

        assert.ok(await slider.evaluate(node => node === document.activeElement))
        const value = Number(await slider.inputValue())
        await page.keyboard.down('Space')
        await drag(page, [510, 280], [600, 380])
        await page.keyboard.up('Space')
        const [arrow] = (await boardPanel(page)).layers
        assert.deepEqual([arrow.toX, arrow.toY, arrow.opacity], [510, 280, value])
        assert.equal(await page.locator('#id-canvas-wrapper').evaluate(node => node.style.backgroundPosition), '90px 100px')
        await slider.press('Tab')
        await page.keyboard.press('Shift+Tab')
        await page.keyboard.press('Space')
        assert.ok(await slider.evaluate(node => node === document.activeElement))
        await page.keyboard.press(key)
        assert.equal(Number(await slider.inputValue()), value + (key === 'ArrowLeft' ? -1 : 1))
    })
}

for (const {action, dx} of cartesian({
    action: ['Send backward', 'Duplicate'],
    dx: [90, -90],
})) {
    test(`Space pans after clicking ${action} without moving the selected arrow [dx=${dx}]`, async t => {
        const page = await editor(t)
        await setGrid(page, 'Dots')
        await page.keyboard.press('r')
        await drag(page, [280, 420], [430, 530])
        await page.keyboard.press('a')
        await drag(page, [340, 180], [510, 280])
        const button = page.getByRole('button', {name: action, exact: true})
        await button.click()
        assert.ok(await button.evaluate(node => node === document.activeElement))
        const [x, y] = action === 'Duplicate' ? [526, 296] : [510, 280]
        await page.keyboard.down('Space')
        await drag(page, [x, y], [x + dx, y + 100])
        await page.keyboard.up('Space')
        const {layers} = await boardPanel(page)
        const tips = layers.filter(layer => layer.toX != null).map(layer => [layer.toX, layer.toY])
        assert.deepEqual(tips, action === 'Duplicate' ? [[526, 296], [510, 280]] : [[510, 280]])
        assert.equal(await page.locator('#id-canvas-wrapper').evaluate(node => node.style.backgroundPosition), dx + 'px 100px')
    })
}

for (const {action, key} of cartesian({
    action: ['Zoom in', 'Reset zoom'],
    key: ['Space', 'Enter'],
})) {
    test(`Space pans with Eraser after clicking ${action} and ${key} reopens Zoom after Tab`, async t => {
        const page = await editor(t)
        await setGrid(page, 'Dots')
        await page.keyboard.press('a')
        await drag(page, [340, 180], [510, 280])
        await page.keyboard.press('e')
        await zoomAction(page, action)
        const zoom = page.locator('[data-zoom-menu]')
        assert.ok(await zoom.evaluate(node => node === document.activeElement))
        const gridY = () => page.locator('#id-canvas-wrapper').evaluate(node => parseFloat(node.style.backgroundPositionY))
        await page.evaluate(() => new Promise(requestAnimationFrame))
        const before = await gridY()
        await page.keyboard.down('Space')
        await drag(page, [410, 80], [410, 400], 20)
        await page.keyboard.up('Space')
        assert.equal((await boardPanel(page)).layers.length, 1)
        assert.equal(await gridY(), before + 320)
        await page.locator('[data-minimap]').press('Shift+Tab')
        await page.keyboard.press(key)
        assert.equal(await zoom.getAttribute('aria-expanded'), 'true')
    })
}

for (const {pan, end} of cartesian({
    pan: ['h', 'Space'],
    end: [[480, 280], [360, 200]],
})) {
    test(`${pan} pan uses the release position beyond the last move [${end}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await page.keyboard.down(pan)
        const send = await mouseInput(page)
        await send('mousePressed', 400, 220)
        await send('mouseMoved', 420, 240)
        await send('mouseReleased', ...end)
        await page.keyboard.up(pan)
        await page.keyboard.press('r')
        await drag(page, [420, 300], [540, 390])
        const {layers} = await boardPanel(page)
        assert.equal(layers.length, 1)
        assert.deepEqual([layers[0].x, layers[0].y], [420 + 400 - end[0], 300 + 220 - end[1]])
    })
}

const drawingTools = ['r', 'd', 'o', 'a', 'l', 't', 'p']
for (const {source, ink} of cartesian({
    source: drawingTools,
    ink: [
        {name: 'Red', hex: '#e03131', pixel: [224, 49, 49, 255]},
        {name: 'Blue', hex: '#1971c2', pixel: [25, 113, 194, 255]},
    ],
})) {
    test(`ink choices follow drawing tools and pen width starts at 2 px [${source}, ${ink.name}]`, async t => {
        const page = await editor(t)
        for (const key of drawingTools) {
            await page.keyboard.press(key)
            assert.equal(await page.locator('.gen-attribute .color-trigger').first().getAttribute('value'), '#1e1e1e')
        }

        assert.equal(await page.getByRole('button', {name: '2 px'}).getAttribute('aria-pressed'), 'true')
        if (source !== 'p') {
            await page.keyboard.press(source)
        }

        await page.getByTitle(ink.name, {exact: true}).click()
        await page.keyboard.press('r')
        await drag(page, [320, 140], [480, 270])
        await drag(page, [480, 270], [551, 270])
        const file = await png(page)
        assert.equal(file.readUInt32BE(16), 231 + 40)
        assert.deepEqual(await pixel(page, file, 24, 21), ink.pixel)
        await page.keyboard.press('t')
        assert.equal(await page.getByLabel('Text color').getAttribute('value'), ink.hex)
        await page.reload()
        await page.locator('.canvas-objects button').press('Space')
        assert.equal(await page.getByLabel('Stroke color').getAttribute('value'), ink.hex)
    })
}

for (const {paper, move} of cartesian({
    paper: [
        {hex: '#004265', pixel: [0, 66, 101, 255]},
        {hex: '#343a40', pixel: [52, 58, 64, 255]},
    ],
    move: [
        {endX: 450, layerX: 430},
        {endX: 300, layerX: 280},
    ],
})) {
    test(`an edited text position and dark paper survive reload in both the minimap and PNG [${paper.hex}, ${move.endX}]`, async t => {
        const page = await editor(t)
        await page.getByRole('button', {name: 'Main menu'}).click()
        await page.getByRole('button', {name: 'Background', exact: true}).click()
        const code = page.getByRole('textbox', {name: 'Hex color'})
        await code.fill(paper.hex)
        await code.press('Enter')
        await page.getByTitle('Text', {exact: true}).click()
        const canvas = page.locator('#id-canvas')
        await canvas.click({position: {x: 300, y: 100}})
        await page.locator('#id-text').fill('A label')
        await page.keyboard.press('Escape')
        await drag(page, [320, 100], [move.endX, 100])
        await canvas.dblclick({position: {x: move.endX, y: 100}})
        const input = await page.locator('#id-text').boundingBox()
        const box = await canvas.boundingBox()
        assert.ok(Math.abs(input.x - box.x - move.layerX) <= 1)
        await page.reload()
        await page.locator('.canvas-objects button').press('Space')
        assert.equal((await boardPanel(page)).layers[0].x, move.layerX)
        await page.getByRole('button', {name: 'Minimap', exact: true}).click()
        const background = await page.locator('.minimap canvas').evaluate(canvas => {
            return Array.from(canvas.getContext('2d').getImageData(94, 6, 1, 1).data)
        })

        assert.deepEqual(background, paper.pixel)
        assert.deepEqual(await pixel(page, await png(page), 0, 0), background)
    })
}

for (const {line, wheel} of cartesian({
    line: [
        {axis: 'horizontal', from: [330, 160], to: [480, 160]},
        {axis: 'vertical', from: [380, 110], to: [380, 260]},
    ],
    wheel: [
        {deltaY: -80, percent: '149'},
        {deltaY: 80, percent: '67'},
    ],
})) {
    test(`Ctrl-wheel zoom holds the object under the pointer and a line still hits after reload [${line.axis}, ${wheel.deltaY}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('l')
        await drag(page, line.from, line.to)
        const canvas = page.locator('#id-canvas')
        const box = await canvas.boundingBox()
        await canvas.dispatchEvent('wheel', {ctrlKey: true, deltaY: wheel.deltaY, clientX: box.x + 380, clientY: box.y + 160})
        assert.equal(await zoomPercent(page), wheel.percent)
        await page.keyboard.press('v')
        await page.reload()
        await page.locator('.canvas-objects button').waitFor()
        await canvas.click({position: {x: 380, y: 160}})
        assert.deepEqual(await page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts(), ['Line'])
    })
}

for (const {stroke, pattern} of cartesian({
    stroke: ['#112233', '#ff0080'],
    pattern: ['Dashed', 'Dotted'],
})) {
    test(`custom colors, independent fill, line style and opacity survive a draft round trip [${stroke}, ${pattern}]`, async t => {
        const page = await editor(t)
        const button = name => page.getByRole('button', {name, exact: true})
        const code = page.getByRole('textbox', {name: 'Hex color'})
        await page.keyboard.press('r')
        assert.equal(await page.locator('select,input[type=color]').count(), 0)
        await button('Fill').click()
        await code.press('Enter')
        assert.equal(await button('Fill').getAttribute('value'), 'none')
        await button('Stroke color').click()
        await code.fill('abcdef')
        await code.press('Escape')
        assert.equal(await button('Stroke color').getAttribute('value'), '#1e1e1e')
        await button('Stroke color').click()
        await code.fill(stroke)
        await code.press('Enter')
        await button('Fill Sky').click()
        await button(pattern).click()
        await page.getByLabel('Opacity').fill('50')
        await drag(page, [340, 200], [540, 310])
        const file = await png(page)
        const [red, green, blue, alpha] = await pixel(page, file, 70, 55)
        assert.ok(red >= 209 && red <= 211 && green >= 234 && green <= 236 && blue === 255 && alpha === 255)
        await page.reload()
        await page.locator('.canvas-objects button').press('Space')
        assert.equal(await button('Stroke color').getAttribute('value'), stroke)
        assert.equal(await button('Fill Sky').getAttribute('aria-pressed'), 'true')
        assert.equal(await button(pattern).getAttribute('aria-pressed'), 'true')
        assert.equal(await page.getByLabel('Opacity').inputValue(), '50')
        assert.deepEqual(await png(page), file)
    })
}

for (const {incomplete, shade} of cartesian({
    incomplete: ['#1234', '12345'],
    shade: [
        {key: 'Shift+1', hex: '#fff9db'},
        {key: 'Shift+4', hex: '#fab005'},
    ],
})) {
    test(`picker accepts pointer and keyboard adjustments and rejects incomplete hex input [${incomplete}, ${shade.key}]`, async t => {
        const page = await editor(t)
        await page.getByRole('button', {name: 'Main menu'}).click()
        const trigger = page.getByRole('button', {name: 'Background', exact: true})
        await trigger.click()
        const code = page.getByLabel('Hex color')
        await code.fill(incomplete)
        await code.press('Enter')
        assert.equal(await code.getAttribute('aria-invalid'), 'true')
        await page.getByRole('button', {name: 'Yellow color'}).click()
        await page.keyboard.press(shade.key)
        await code.press('Enter')
        assert.equal(await trigger.getAttribute('value'), shade.hex)
    })
}

for (const {swatch, width} of cartesian({
    swatch: [
        {name: 'Yellow color', hex: 'f08c00'},
        {name: 'Blue color', hex: '1971c2'},
    ],
    width: [390, 700],
})) {
    test(`picker preview follows a single click and closes on toggle, focus change or mobile layout [${swatch.name}, ${width}]`, async t => {
        const page = await editor(t)
        await page.getByRole('button', {name: 'Main menu'}).click()
        const trigger = page.getByRole('button', {name: 'Background', exact: true})
        const dialog = page.getByRole('dialog', {name: 'Custom color'})
        await trigger.click()
        await page.getByRole('button', {name: swatch.name}).click()
        assert.equal(await page.getByLabel('Hex color').inputValue(), swatch.hex)
        await trigger.click()
        assert.ok(await dialog.isHidden())
        assert.equal(await trigger.getAttribute('value'), '#' + swatch.hex)
        await trigger.click()
        await page.locator('.color-picker button').last().press('Tab')
        await dialog.waitFor({state: 'hidden'})
        assert.ok(await page.locator('#board-grid:focus').isVisible())
        await trigger.click()
        await page.setViewportSize({width, height: 780})
        await dialog.waitFor({state: 'hidden'})
    })
}

for (const {primary, removed} of cartesian({
    primary: [
        {key: 'o', name: 'Ellipse'},
        {key: 'r', name: 'Rectangle'},
    ],
    removed: ['Prototype', 'Publish'],
})) {
    test(`the editable example saves separately from the primary board [${primary.name}, ${removed}]`, async t => {
        const page = await editor(t)
        const rows = page.locator('.canvas-objects button')
        await page.keyboard.press(primary.key)
        await drag(page, [340, 160], [540, 260])
        await page.goto('https://editor.test/?demo=release')
        await rows.nth(7).waitFor()
        assert.equal(await rows.count(), 8)
        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').innerText(), 'Prototype')
        assert.equal(await page.getByRole('button', {name: 'Fill', exact: true}).getAttribute('value'), '#dceaff')
        if (removed !== 'Prototype') {
            await rows.filter({hasText: removed}).press('Space')
        }

        await page.keyboard.press('Delete')
        await rows.nth(7).waitFor({state: 'detached'})
        assert.equal(await rows.count(), 7)
        assert.equal(await rows.filter({hasText: removed}).count(), 0)
        await page.goto('https://editor.test/')
        await rows.first().waitFor()
        assert.deepEqual(await rows.allInnerTexts(), [primary.name])
        await page.goto('https://editor.test/?demo=release')
        await rows.first().waitFor()
        assert.equal(await rows.count(), 7)
        assert.equal(await rows.filter({hasText: removed}).count(), 0)
    })
}

for (const {prefix, hex} of cartesian({
    prefix: ['#', ''],
    hex: [
        {digits: '2a3b4c', expected: '#2a3b4c'},
        {digits: '2a3b4', expected: '#ffffff'},
    ],
})) {
    test(`clicking the board closes the menu and persists background ${hex.expected} for input ${prefix}${hex.digits}`, async t => {
        const page = await editor(t)
        await page.getByRole('button', {name: 'Main menu'}).click()
        const trigger = page.getByRole('button', {name: 'Background', exact: true})
        await trigger.click()
        await page.getByLabel('Hex color').fill(prefix + hex.digits)
        await page.mouse.click(600, 280)
        assert.ok(await page.locator('#file-menu').isHidden())
        await page.getByRole('button', {name: 'Main menu'}).click()
        assert.equal(await trigger.getAttribute('value'), hex.expected)
        await page.reload()
        await page.getByRole('button', {name: 'Main menu'}).click()
        await trigger.waitFor()
        assert.equal(await trigger.getAttribute('value'), hex.expected)
    })
}

for (const {shape, paper} of cartesian({
    shape: [
        {key: 'r', name: 'Rectangle'},
        {key: 'o', name: 'Ellipse'},
    ],
    paper: ['#123456', '#000000'],
})) {
    test(`board settings preserve selection, and support keyboard undo [${shape.name}, ${paper}]`, async t => {
        const page = await editor(t)
        const menu = page.getByRole('button', {name: 'Main menu'})
        const background = page.getByRole('button', {name: 'Background', exact: true})
        const grid = page.getByRole('switch', {name: 'Grid'})
        const inspector = page.locator('#properties')
        await page.keyboard.press(shape.key)
        await drag(page, [310, 150], [490, 240])
        await menu.press('ArrowUp')
        await page.keyboard.press('Shift+Tab')
        assert.ok(await grid.evaluate(element => element === document.activeElement))
        await page.keyboard.press('Shift+Tab')
        assert.ok(await background.evaluate(element => element === document.activeElement))
        await page.keyboard.press('Enter')
        await page.getByLabel('Hex color').fill('#fdab23')
        await page.keyboard.press('Escape')
        assert.ok(await background.evaluate(element => element === document.activeElement))
        assert.equal(await background.getAttribute('value'), '#ffffff')
        await page.keyboard.press('Space')
        await page.getByLabel('Hex color').fill(paper)
        await page.keyboard.press('Enter')
        assert.equal(await background.getAttribute('value'), paper)
        await page.keyboard.press('Tab')
        await page.keyboard.press('Space')
        assert.equal(await grid.getAttribute('aria-checked'), 'true')
        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').innerText(), shape.name)
        assert.equal(await inspector.getByLabel('Stroke color').getAttribute('value'), '#1e1e1e')
        await page.keyboard.press('Control+z')
        assert.ok(await page.locator('#file-menu').isHidden())
        assert.ok(await inspector.isHidden())
        await menu.click()
        assert.equal(await grid.getAttribute('aria-checked'), 'false')
        assert.equal(await background.getAttribute('value'), paper)
        await page.keyboard.press('Control+z')
        await menu.click()
        assert.equal(await background.getAttribute('value'), '#ffffff')
        await page.keyboard.press('Control+Shift+z')
        await page.keyboard.press('Control+Shift+z')
        await page.locator('#id-canvas-wrapper.grid').waitFor()
        await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
        await inspector.getByRole('button', {name: 'Crop image', exact: true}).waitFor()
        await menu.click()
        assert.equal(await grid.getAttribute('aria-checked'), 'true')
        assert.equal(await background.getAttribute('value'), paper)
    })
}

for (const {hex, padding} of cartesian({
    hex: ['#abcdef', '000000'],
    padding: ['top', 'bottom'],
})) {
    test(`Escape still cancels after clicking the padding inside the color picker [${hex}, ${padding}]`, async t => {
        const page = await editor(t)
        await page.getByRole('button', {name: 'Main menu'}).click()
        const trigger = page.getByRole('button', {name: 'Background', exact: true})
        await trigger.click()
        await page.getByLabel('Hex color').fill(hex)
        const popup = page.getByRole('dialog', {name: 'Custom color'})
        const bottom = padding === 'bottom'
        const y = bottom ? (await popup.boundingBox()).height - 5 : 5
        await popup.click({position: {x: 5, y}})
        await page.keyboard.press('Escape')
        assert.equal(await popup.count(), 0)
        assert.equal(await trigger.getAttribute('value'), '#ffffff')
        assert.ok(await trigger.evaluate(node => document.activeElement === node))
    })
}

for (const {colorScheme, checked} of cartesian({
    colorScheme: ['light', 'dark'],
    checked: [false, true],
})) {
    test(`the grid thumb stays visible on both ends of the track in light and dark themes [${colorScheme}, checked=${checked}]`, async t => {
        const page = await editor(t)
        await page.getByRole('button', {name: 'Main menu'}).click()
        const grid = page.getByRole('switch', {name: 'Grid'})
        await page.emulateMedia({colorScheme})
        await page.locator('html[data-theme=' + colorScheme + ']').waitFor({state: 'attached'})
        if (checked) {
            await grid.click()
        }

        assert.equal(await grid.getAttribute('aria-checked'), String(checked))
        const {width, height} = await grid.boundingBox()
        const image = await grid.screenshot({scale: 'css'})
        const left = await pixel(page, image, width - 26, height / 2)
        const right = await pixel(page, image, width - 10, height / 2)
        assert.deepEqual(checked ? right : left, [255, 255, 255, 255])
        assert.notDeepEqual(checked ? left : right, [255, 255, 255, 255])
        await grid.click()
        assert.equal(await grid.getAttribute('aria-checked'), String(!checked))
    })
}

for (const {modifier, axis, shiftKey} of cartesian({
    modifier: ['metaKey', 'ctrlKey'],
    axis: ['x', 'y'],
    shiftKey: [true, false],
})) {
    test(`wheel mappings preserve the scroll axis [${modifier}, ${axis}, shift=${shiftKey}]`, async t => {
        const page = await editor(t)
        const deltaX = axis === 'x' ? 48 : 0
        const deltaY = axis === 'y' ? 48 : 0
        const options = {deltaX, deltaY, shiftKey, [modifier]: true, clientX: 440, clientY: 200}
        await page.locator('#id-canvas').dispatchEvent('wheel', options)
        if (!shiftKey && deltaY) {
            assert.ok(Number(await zoomPercent(page)) < 100)
            return
        }

        assert.equal(await zoomPercent(page), '100')
        await page.keyboard.press('r')
        await drag(page, [400, 200], [500, 280])
        const [box] = (await boardPanel(page)).layers
        assert.deepEqual([box.x, box.y], shiftKey ? [400, 248] : [448, 200])
    })
}
