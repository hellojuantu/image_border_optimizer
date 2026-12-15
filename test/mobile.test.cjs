const {test} = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const {cartesian} = require('../test-support/cartesian.cjs')
const {boardPanel, getBrowser, drag} = require('../test-support/editor.cjs')

async function phone(t) {
    const page = await getBrowser().newPage({isMobile: true, hasTouch: true, viewport: {width: 390, height: 844}})
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    t.after(async () => {
        await page.close()
        assert.deepEqual(errors, [])
    })

    page.setDefaultTimeout(5000)
    await page.route('https://**/*', route => route.abort())
    await page.goto('file://' + path.resolve(__dirname, '../dist/index.html'))
    await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
    return page
}

const tap = (page, name) => page.getByRole('button', {name, exact: true}).tap()

for (const {width, shapes} of cartesian({
    width: [320, 390, 549],
    shapes: [['Ellipse', 'Diamond'], ['Diamond', 'Ellipse']],
})) {
    test(`a chosen overflow tool stays visible in the matching drawing slot [${width}, ${shapes.join('→')}]`, async t => {
        const page = await phone(t)
        const tools = page.getByRole('group', {name: 'Drawing tools'})
        const button = name => tools.getByRole('button', {name, exact: true})
        await page.setViewportSize({width, height: 568})
        const box = await button('Rectangle').boundingBox()
        const arrow = await button('Arrow').boundingBox()
        for (const name of [...shapes, 'Line']) {
            await tap(page, 'More tools')
            await tap(page, name)
            assert.equal(await button('More tools').getAttribute('aria-expanded'), 'false')
            assert.equal(await button(name).getAttribute('aria-pressed'), 'true')
            const isLine = name === 'Line'
            assert.deepEqual(await button(name).boundingBox(), isLine ? arrow : box)
            assert.equal(await tools.getByRole('button').count(), 8)
        }

        await tap(page, 'More tools')
        await tap(page, 'Arrow')
        assert.deepEqual(await button('Arrow').boundingBox(), arrow)
    })
}

async function placeText(page, x, y) {
    await page.touchscreen.tap(x - 30, y - 100)
    await page.keyboard.type('Sample')
    await page.touchscreen.tap(120, 245)
    await drag(page, [x, y - 100], [x, y])
}

const fills = [{name: 'Sky', value: '#a5d8ff'}, {name: 'Mint', value: '#b2f2bb'}]

for (const {width, fill} of cartesian({
    width: [320, 390, 500, 549, 550, 700],
    fill: fills,
})) {
    test(`phone colors are only in Properties and the area above the footer stays drawable [${width}, ${fill.name}]`, async t => {
        const page = await phone(t)
        await tap(page, 'Rectangle')
        await page.setViewportSize({width, height: 844})
        const tools = await page.getByRole('group', {name: 'Drawing tools'}).boundingBox()
        const zoom = await page.getByRole('group', {name: 'Zoom', exact: true}).boundingBox()
        const narrow = width < 550
        const y = (narrow ? zoom.y : tools.y) - 30
        assert.equal(await page.evaluate(y => document.elementFromPoint(innerWidth / 2, y).id, y), 'id-canvas')
        assert.ok(await page.getByRole('button', {name: 'Red', exact: true}).isHidden())

        await drag(page, [110, 700], [310, 580])
        await tap(page, 'Properties')
        await tap(page, 'Red')
        await tap(page, 'Fill ' + fill.name)
        await tap(page, 'Properties')
        const [shape] = (await boardPanel(page)).layers
        assert.equal(shape.color, '#e03131')
        assert.equal(shape.fill, fill.value)
        await tap(page, 'Undo')
        await page.touchscreen.tap(110, 650)
        await tap(page, 'Properties')
        assert.equal(await page.getByLabel('Fill', {exact: true}).getAttribute('value'), 'none')
        assert.equal(await page.getByLabel('Stroke color').getAttribute('value'), '#e03131')
    })
}

async function assertTextVisible(page, name = 'Text') {
    const input = page.getByRole('textbox', {name, exact: true})
    assert.ok(await input.evaluate(node => {
        const rect = node.getBoundingClientRect()
        return node.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
    }))
}

for (const {x, y} of cartesian({
    x: [165, 285],
    y: [702, 678],
})) {
    test(`double-tapping a rectangle just above the footer opens its label [${x}, ${y}]`, async t => {
        const page = await phone(t)
        await tap(page, 'Rectangle')
        await drag(page, [x - 60, 535], [x + 60, 595])
        await drag(page, [x, 565], [x, y])
        await page.touchscreen.tap(120, 300)
        await page.touchscreen.tap(x, y)
        await page.touchscreen.tap(x, y)
        const input = page.getByRole('textbox', {name: 'Shape label'})
        assert.ok(await input.isVisible())
        await page.keyboard.type('Label')
        assert.equal(await input.innerText(), 'Label')
        await assertTextVisible(page, 'Shape label')
    })
}

for (const {horizontal, vertical} of cartesian({
    horizontal: [0, 45],
    vertical: [100, 160],
})) {
    test(`selected text stays editable after zooming and panning [${horizontal}, ${vertical}]`, async t => {
        const page = await phone(t)
        await tap(page, 'Text')
        await page.touchscreen.tap(140, 646)
        await page.keyboard.type('Sample')
        await page.touchscreen.tap(120, 245)
        await page.touchscreen.tap(155, 646)
        await tap(page, 'Zoom in')
        const client = await page.context().newCDPSession(page)
        const pan = async (dx, dy) => {
            const points = (x, y) => [{id: 1, x, y}, {id: 2, x: x + 200, y}]
            await client.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: points(90, 350)})
            await client.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: points(90 + dx, 350 + dy)})
            await client.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []})
        }

        await pan(-horizontal, -vertical)
        await pan(horizontal, vertical)
        await page.touchscreen.tap(155, 702)
        await page.touchscreen.tap(155, 702)
        assert.equal(await page.locator('#id-text').innerText(), 'Sample')
        await assertTextVisible(page)
    })
}

for (const {x, y} of cartesian({
    x: [193, 285],
    y: [702, 678],
})) {
    test(`double-tapping existing text just above the footer opens that text for editing [${x}, ${y}]`, async t => {
        const page = await phone(t)
        await tap(page, 'Text')
        await placeText(page, x, y)
        await page.touchscreen.tap(120, 300)
        await page.touchscreen.tap(x, y)
        await page.touchscreen.tap(x, y)
        const input = page.getByRole('textbox', {name: 'Text', exact: true})
        assert.ok(await input.isVisible())
        assert.equal(await input.innerText(), 'Sample')
        await assertTextVisible(page)
    })

    test(`double-tapping the canvas in Select keeps new text visible above the phone controls [${x}, ${y}]`, async t => {
        const page = await phone(t)
        await page.touchscreen.tap(x, y)
        await page.touchscreen.tap(x, y)
        await assertTextVisible(page)
        await page.keyboard.type('Demo')
        assert.equal(await page.locator('#id-text').innerText(), 'Demo')
        await assertTextVisible(page)
    })
}

for (const {color, caret} of cartesian({
    color: [
        {name: 'Blue', rgb: 'rgb(25, 113, 194)', hex: '#1971c2'},
        {name: 'Red', rgb: 'rgb(224, 49, 49)', hex: '#e03131'},
    ],
    caret: [{left: 1, expected: 'Dem!o'}, {left: 2, expected: 'De!mo'}],
})) {
    test(`changing text color in Properties preserves the active edit and caret [${color.name}, ${caret.left}]`, async t => {
        const page = await phone(t)
        await tap(page, 'Text')
        await page.touchscreen.tap(195, 245)
        const input = page.getByRole('textbox', {name: 'Text', exact: true})
        await input.fill('Demo')
        for (let i = 0; i < caret.left; i++) {
            await input.press('ArrowLeft')
        }

        await tap(page, 'Properties')
        await tap(page, color.name)
        await tap(page, 'Properties')
        assert.deepEqual(await input.evaluate(node => {
            const box = node.getBoundingClientRect()
            return [
                node === document.activeElement,
                node === document.elementFromPoint(box.x + 8, box.y + 8),
                getComputedStyle(node).color,
            ]
        }), [true, true, color.rgb])

        await page.keyboard.type('!')
        assert.equal(await input.innerText(), caret.expected)
        await tap(page, 'Properties')
        assert.equal(await page.getByLabel('Text color').getAttribute('value'), color.hex)
    })
}

const resizeKeyboard = (page, height, offsetTop) => page.evaluate(([height, offsetTop]) => {
    const view = window.visualViewport
    Object.defineProperty(view, 'height', {value: height, configurable: true})
    Object.defineProperty(view, 'offsetTop', {value: offsetTop, configurable: true})
    view.dispatchEvent(new Event('resize'))
}, [height, offsetTop])

for (const {screen, x} of cartesian({
    screen: ['landscape', 'keyboard', 'portrait', 'tablet'],
    x: [260, 310],
})) {
    test(`typing at the bottom keeps the caret visible and the canvas tappable [${screen}, ${x}]`, async t => {
        const page = await phone(t)
        if (screen === 'tablet') {
            await page.setViewportSize({width: 633, height: 1024})
        }

        await tap(page, 'Text')
        await page.touchscreen.tap(x, 702)
        await page.keyboard.type('Draft')
        if (screen === 'landscape' || screen === 'tablet') {
            const size = screen === 'tablet' ? {width: 1024, height: 633} : {width: 844, height: 390}
            await page.setViewportSize(size)
            await page.waitForFunction(width => document.getElementById('id-canvas').clientWidth === width, size.width)
        } else if (screen === 'keyboard') {
            await resizeKeyboard(page, 420, 75)
        }

        const checkCaret = async () => {
            assert.ok(await page.locator('#id-text').evaluate(input => {
                const caret = getSelection().getRangeAt(0).getBoundingClientRect()
                const {height, offsetTop} = visualViewport
                return input === document.activeElement && caret.top >= offsetTop && caret.bottom <= offsetTop + height
                    && input.contains(document.elementFromPoint(caret.x - 2, caret.y + caret.height / 2))
            }))
        }

        await checkCaret()
        for (let i = 0; i < 8; i++) {
            await page.keyboard.press('Enter')
            await page.keyboard.type('abc')
        }

        await checkCaret()
        const canvas = await page.locator('#id-canvas').boundingBox()
        assert.deepEqual([canvas.x, canvas.y], [0, 0])
        if (screen === 'tablet') {
            await page.touchscreen.tap(540, 490)
        } else {
            await page.touchscreen.tap(130, 180)
        }

        await page.locator('#id-text').waitFor({state: 'detached'})
        const [layer] = (await boardPanel(page)).layers
        assert.equal(layer.text, 'Draft' + '\nabc'.repeat(8))
        assert.equal(layer.x, x)
    })
}

for (const {height, key} of cartesian({
    height: [320, 420],
    key: ['Home', 'Shift+Home'],
})) {
    test(`moving the caret keeps the active end and empty lines visible [${height}, ${key}]`, async t => {
        const page = await phone(t)
        await tap(page, 'Text')
        await page.touchscreen.tap(160, 280)
        await resizeKeyboard(page, height, 0)
        const line = 'ABCDEFGHIJ'.repeat(7)
        await page.keyboard.insertText(line)
        const input = page.locator('#id-text')
        await page.keyboard.press(key)
        await page.waitForFunction(() => document.getElementById('id-text').getBoundingClientRect().left >= 0)
        assert.equal(await page.evaluate(() => getSelection().toString()), key === 'Home' ? '' : line)
        await page.keyboard.press('End')
        await page.waitForFunction(() => document.getElementById('id-text').getBoundingClientRect().right <= innerWidth)
        for (let i = 0; i < 20; i++) {
            await page.keyboard.press('Enter')
        }

        const box = await input.boundingBox()
        assert.ok(box.x >= 0 && box.y + box.height <= height)
        await page.keyboard.type('Z')
        for (let i = 0; i < 20; i++) {
            await page.keyboard.press('ArrowUp')
        }

        await page.waitForFunction(() => {
            const caret = getSelection().getRangeAt(0).getBoundingClientRect()
            return caret.top >= document.querySelector('.center').getBoundingClientRect().top
                && caret.bottom <= visualViewport.height
        })

        await page.keyboard.press('Escape')
        const [layer] = (await boardPanel(page)).layers
        assert.equal(layer.text, line + '\n'.repeat(20) + 'Z')
    })
}

for (const {height, offset} of cartesian({
    height: [190, 230],
    offset: [110, 75],
})) {
    test(`text properties stay scrollable above a landscape keyboard as the viewport pans [${height}, ${offset}]`, async t => {
        const page = await phone(t)
        await page.setViewportSize({width: 844, height: 390})
        await tap(page, 'Text')
        await page.touchscreen.tap(400, 180)
        await page.keyboard.type('Sample')
        await tap(page, 'Properties')
        const form = page.locator('.gen-attribute')
        const full = await form.boundingBox()
        const blue = page.getByRole('button', {name: 'Blue', exact: true})
        await resizeKeyboard(page, height, 0)
        await form.evaluate(node => node.scrollTop = node.scrollHeight)
        const swatch = await blue.boundingBox()
        assert.ok(swatch.y + swatch.height <= height, 'Blue ends at ' + (swatch.y + swatch.height))
        await blue.tap()
        assert.equal(await page.getByLabel('Text color').getAttribute('value'), '#1971c2')

        await page.evaluate(offset => {
            Object.defineProperty(visualViewport, 'offsetTop', {value: offset, configurable: true})
            visualViewport.dispatchEvent(new Event('scroll'))
        }, offset)

        const moved = await form.boundingBox()
        assert.ok(moved.y >= offset && moved.y + moved.height <= offset + height)
        await resizeKeyboard(page, 390, 0)
        assert.deepEqual(await form.boundingBox(), full)
        await page.evaluate(() => {
            delete visualViewport.height
            delete visualViewport.offsetTop
        })

        await page.setViewportSize({width: 390, height: 844})
        await form.waitFor({state: 'hidden'})
        await tap(page, 'Properties')
        assert.ok((await form.boundingBox()).height > full.height)
    })
}

for (const {field, height} of cartesian({
    field: ['Stroke color', 'Fill'],
    height: [190, 230],
})) {
    test(`opening the keyboard keeps the focused hex value visible [${field}, ${height}]`, async t => {
        const page = await phone(t)
        await page.setViewportSize({width: 844, height: 390})
        await tap(page, 'Rectangle')
        await tap(page, 'Properties')
        await tap(page, field)
        const code = page.getByLabel('Hex color')
        await code.tap()
        await resizeKeyboard(page, height, 0)
        assert.ok(await code.evaluate(input => {
            const rect = input.getBoundingClientRect()
            return input === document.activeElement && rect.bottom <= visualViewport.height &&
                input === document.elementFromPoint(rect.x + 8, rect.y + 8)
        }))
    })
}

for (const {width, side} of cartesian({
    width: [550, 568, 700],
    side: [59, 10],
})) {
    test(`landscape controls clear the safe area and leave the hidden inspector drawable [${width}, ${side}]`, async t => {
        const page = await phone(t)
        await tap(page, 'Rectangle')
        await drag(page, [80, 160], [220, 240])
        await page.locator('.home').evaluate((node, side) => node.style.setProperty('--side', side + 'px'), side)
        await page.setViewportSize({width, height: 320})
        await page.waitForFunction(() => document.getElementById('id-canvas').clientWidth === innerWidth)
        const menu = await page.getByRole('button', {name: 'Main menu'}).boundingBox()
        const zoom = await page.getByRole('group', {name: 'Zoom', exact: true}).boundingBox()
        const history = await page.getByRole('group', {name: 'History'}).boundingBox()
        const exportButton = await page.getByRole('button', {name: 'Export', exact: true}).boundingBox()
        assert.ok(menu.x + menu.width < zoom.x)
        assert.ok(history.x + history.width < exportButton.x)
        const tools = await page.getByRole('group', {name: 'Drawing tools'}).boundingBox()
        assert.equal(await page.evaluate(y => document.elementFromPoint(innerWidth / 2, y).id, tools.y - 30), 'id-canvas')
        assert.equal(await page.evaluate(() => document.elementFromPoint(innerWidth - 75, 160).id), 'id-canvas')
    })
}

for (const {width, tool} of cartesian({
    width: [390, 568],
    tool: ['Rectangle', 'Pen'],
})) {
    test(`a single empty canvas keeps tool properties available without a layers button [${width}, ${tool}]`, async t => {
        const page = await phone(t)
        await page.setViewportSize({width, height: 844})
        assert.equal(await page.getByRole('button', {name: 'Canvases and layers'}).count(), 0)
        await tap(page, tool)
        assert.ok(await page.getByRole('button', {name: 'Properties'}).isVisible())
        await drag(page, [80, 160], [220, 240])
        assert.ok(await page.getByRole('button', {name: 'Properties'}).isVisible())
        await tap(page, 'Main menu')
        await tap(page, 'Clear')
        assert.ok(await page.getByRole('button', {name: 'Properties'}).isHidden())
    })
}

for (const {screen, tool} of cartesian({
    screen: [[390, 844], [320, 568], [568, 320], [844, 390]],
    tool: ['Rectangle', 'Pen'],
})) {
    test(`phone and landscape layouts leave the entire workspace drawable between the controls [${screen.join('×')}, ${tool}]`, async t => {
        const page = await phone(t)
        await tap(page, tool)
        const [width, height] = screen
        await page.setViewportSize({width, height})
        await page.waitForFunction(() => document.getElementById('id-canvas').clientWidth === innerWidth)
        const layout = await page.evaluate(() => {
            const controls = document.querySelectorAll('.toolbar button, .view-controls button')
            const blocked = Array.from(controls).filter(button => {
                const {x, y, width, height} = button.getBoundingClientRect()
                return width && !button.contains(document.elementFromPoint(x + width / 2, y + height / 2))
            })

            return {
                center: document.querySelector('.center').clientWidth,
                canvas: document.elementFromPoint(innerWidth / 2, innerHeight / 2).id,
                blocked: blocked.map(button => button.title),
            }
        })

        assert.deepEqual(layout, {center: width, canvas: 'id-canvas', blocked: []})
        const trigger = await page.locator('[data-panel=properties]').boundingBox()
        const action = await page.locator('.commands .primary').boundingBox()
        assert.equal(action.x - trigger.x - trigger.width, 8)
        await tap(page, 'Properties')
        const panel = await page.locator('.attr-container').boundingBox()
        assert.equal(panel.x + panel.width, action.x + action.width)
        await tap(page, 'Properties')
        assert.ok(await page.locator('[data-minimap]').isHidden())
        assert.ok(await page.locator('[data-zoom-menu]').isHidden())
        assert.ok(await page.getByLabel('Zoom percentage').isVisible())
        assert.equal(await page.locator('[data-panel=canvases]').count(), 0)
        await tap(page, 'Main menu')
        const link = page.locator('#file-menu').getByRole('link', {name: 'GitHub', exact: true})
        await link.scrollIntoViewIfNeeded()
        const box = await link.boundingBox()
        assert.ok(box.y >= 0 && box.y + box.height <= height)
        await tap(page, 'Main menu')
    })
}

for (const {width, height} of cartesian({
    width: [390, 568],
    height: [844, 390],
})) {
    test(`touch menu and rectangle properties share a compact control height [${width}, ${height}]`, async t => {
        const page = await phone(t)
        await page.setViewportSize({width, height})
        const checkHeight = async selector => {
            const box = await page.locator(selector).boundingBox()
            assert.equal(box.height, 32, selector)
        }

        await tap(page, 'Main menu')
        await checkHeight('#file-menu [data-open-board]')
        await checkHeight('.theme-options')
        await checkHeight('#board-color')
        await checkHeight('#board-grid')
        await tap(page, 'Main menu')

        await tap(page, 'Rectangle')
        await tap(page, 'Properties')
        await checkHeight('#config-shapeColor')
        await checkHeight('#config-shapeFill')
        await checkHeight('[aria-label="4 px"]')
        await checkHeight('[aria-label="Round"]')
        await checkHeight('.stroke-options button[value=Solid]')
        await checkHeight('.opacity-slider input')
    })
}

for (const {screen, name} of cartesian({
    screen: [{width: 390, height: 844}, {width: 568, height: 320}],
    name: ['Cancel', 'Save'],
})) {
    test(`touch settings actions match the height of the fields [${screen.width}×${screen.height}, ${name}]`, async t => {
        const page = await phone(t)
        await page.setViewportSize(screen)
        await tap(page, 'Main menu')
        await tap(page, 'Settings')
        const dialog = page.getByRole('dialog', {name: 'Settings'})
        const field = await dialog.getByRole('combobox', {name: 'Resolution'}).boundingBox()
        const button = await dialog.getByRole('button', {name}).boundingBox()
        assert.equal(button.height, field.height)
    })
}

for (const {tool, color} of cartesian({
    tool: ['Ellipse', 'Diamond'],
    color: [{name: 'Red', value: '#e03131'}, {name: 'Blue', value: '#1971c2'}],
})) {
    test(`the compact toolbar draws, edits and navigates layers without using the keyboard [${tool}, ${color.name}]`, async t => {
        const page = await phone(t)
        await tap(page, 'More tools')
        await tap(page, tool)
        await drag(page, [60, 240], [240, 340])
        await tap(page, 'Properties')
        await tap(page, color.name)
        await tap(page, 'Properties')
        assert.ok(await page.locator('.attr-container').isHidden())
        assert.equal(await page.locator('.canvas-objects button').innerText(), tool)
        await page.touchscreen.tap(150, 240)
        await tap(page, 'Properties')
        assert.equal(await page.getByLabel('Stroke color').getAttribute('value'), color.value)
        await tap(page, 'Undo')
        assert.ok(await page.locator('.attr-container').isHidden())
        await tap(page, 'Undo')
        assert.equal(await page.locator('.canvas-objects button').count(), 0)
        await tap(page, 'Redo')
        assert.equal(await page.locator('.canvas-objects button').count(), 1)
        await tap(page, 'Zoom in')
        assert.equal(await page.getByLabel('Zoom percentage').inputValue(), '125')
        await tap(page, 'Fit')
        assert.equal(await page.getByLabel('Zoom percentage').inputValue(), '100')
        assert.ok(await page.getByRole('button', {name: 'Undo'}).isVisible())
        assert.ok(await page.getByRole('button', {name: 'Zoom in'}).isVisible())
    })
}

for (const {first, second} of cartesian({
    first: [{dx: 100, dy: 60}, {dx: 35, dy: 85}],
    second: [{dx: 40, dy: 30}, {dx: 65, dy: 15}],
})) {
    test(`an image can be resized on the canvas before and after rotating the phone [${first.dx}×${first.dy}, ${second.dx}×${second.dy}]`, async t => {
        const page = await phone(t)
        await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
        await page.locator('.canvas-objects button').waitFor({state: 'attached'})
        const [{x, y, w, h}] = (await boardPanel(page)).layers
        await drag(page, [x, y], [x - first.dx, y - first.dy])
        const [portrait] = (await boardPanel(page)).layers
        assert.deepEqual([portrait.w, portrait.h], [w + first.dx, h + first.dy])

        await page.setViewportSize({width: 844, height: 390})
        await page.waitForFunction(() => document.getElementById('id-canvas').clientWidth === innerWidth)
        const offset = (844 - 390) / 2
        const right = x + w + offset, bottom = y + h - offset
        await drag(page, [right, bottom], [right + second.dx, bottom + second.dy])
        await page.setViewportSize({width: 1024, height: 768})
        const [landscape] = (await boardPanel(page)).layers
        assert.deepEqual([landscape.w, landscape.h], [portrait.w + second.dx, portrait.h + second.dy])
    })
}

for (const {panels, x} of cartesian({
    panels: [
        ['Properties', 'More tools', 'Main menu'],
        ['More tools', 'Main menu', 'Properties'],
        ['Main menu', 'Properties', 'More tools'],
    ],
    x: [40, 385],
})) {
    test(`tapping the canvas dismisses mobile panels before drawing or editing text [${panels.join('→')}, ${x}]`, async t => {
        const page = await phone(t)
        await tap(page, 'Pen')
        for (const name of panels) {
            await tap(page, name)
            await page.touchscreen.tap(x, 650)
            const button = page.getByRole('button', {name, exact: true})
            assert.equal(await button.getAttribute('aria-expanded'), 'false')
            assert.equal(await page.locator('.canvas-objects button').count(), 0)
        }

        await page.touchscreen.tap(90, 470)
        assert.equal(await page.locator('.canvas-objects button').count(), 1)
        await tap(page, 'Text')
        await tap(page, 'Properties')
        await page.touchscreen.tap(31, 370)
        assert.ok(await page.locator('.attr-container').isHidden())
        assert.equal(await page.locator('#id-text').count(), 0)
        await page.touchscreen.tap(120, 400)
        assert.ok(await page.locator('#id-text').isVisible())
    })
}

for (const {width, tool} of cartesian({
    width: [320, 390],
    tool: ['Rectangle', 'Arrow'],
})) {
    test(`touch users can duplicate, lock and delete a single layer from Properties [${width}, ${tool}]`, async t => {
        const page = await phone(t)
        await page.setViewportSize({width, height: 568})
        await tap(page, tool)
        await drag(page, [48, 130], [215, 210])
        const rows = page.locator('.canvas-objects button')
        const properties = page.getByRole('button', {name: 'Properties'})
        const choose = async name => {
            if (await properties.getAttribute('aria-expanded') !== 'true') {
                await properties.tap()
            }

            await tap(page, name)
        }

        await choose('Duplicate')
        assert.equal(await rows.count(), 2)
        await choose('Lock')
        assert.equal(await page.locator('[aria-description="Locked"]').count(), 1)
        await choose('Unlock')
        await choose('Delete')
        await rows.nth(1).waitFor({state: 'detached'})
        assert.ok(await rows.first().isVisible())
    })
}

for (const {width, fontSize} of cartesian({
    width: [320, 390],
    fontSize: ['24', '32'],
})) {
    test(`Escape from font size returns to visible text on a small phone [${width}, ${fontSize}]`, async t => {
        const page = await phone(t)
        await page.setViewportSize({width, height: 568})
        await tap(page, 'Text')
        await page.touchscreen.tap(100, 175)
        const input = page.locator('#id-text')
        await input.fill('Example')
        await tap(page, 'Properties')
        const size = page.getByLabel('Font size', {exact: true})
        await size.fill(fontSize)
        await size.press('Escape')
        assert.ok(await page.locator('.attr-container').isHidden())
        assert.ok(await input.evaluate(element => element === document.activeElement))
        await assertTextVisible(page)
    })
}

for (const {color, tool} of cartesian({
    color: [{name: 'Yellow', value: '#f08c00'}, {name: 'Blue', value: '#1971c2'}],
    tool: ['Rectangle', 'Pen'],
})) {
    test(`touch users edit board settings in the main menu and see Properties only when available [${color.name}, ${tool}]`, async t => {
        const page = await phone(t)
        const properties = page.locator('[data-panel=properties]')
        const menu = page.locator('#file-menu')
        const grid = menu.getByRole('switch', {name: 'Grid'})
        for (const [width, height] of [[320, 568], [568, 320]]) {
            await page.setViewportSize({width, height})
            assert.ok(await properties.isHidden())
            await tap(page, 'Main menu')
            await tap(page, 'Background')
            const box = await page.locator('.color-picker').boundingBox()
            assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height)
            await page.getByRole('button', {name: color.name + ' color'}).tap()
            assert.equal(await menu.locator('#board-color').getAttribute('value'), color.value)
            await grid.tap()
            const enabled = width === 320
            assert.equal(await grid.getAttribute('aria-checked'), String(enabled))
            await page.locator('#id-canvas-wrapper.grid').waitFor({state: enabled ? 'visible' : 'detached'})
            assert.ok(await menu.isVisible())
            assert.ok(await menu.locator('.property-row > :is(label, span)').evaluateAll(labels => labels.every(label => label.scrollWidth <= label.clientWidth)))
            await tap(page, 'Main menu')
            assert.equal(await page.locator(':popover-open').count(), 0)
        }

        await tap(page, tool)
        assert.ok(await properties.isVisible())
        await tap(page, 'Select')
        assert.ok(await properties.isHidden())
    })
}

for (const {width, expanded} of cartesian({
    width: [320, 390, 440, 549],
    expanded: [false, true],
})) {
    test(`phone drawing tools align with zoom and history even with More tools open [${width}, ${expanded}]`, async t => {
        const page = await phone(t)
        await page.setViewportSize({width, height: 844})
        const zoom = await page.locator('.canvas-zoom').boundingBox()
        const history = await page.locator('.history').boundingBox()
        if (expanded) {
            await tap(page, 'More tools')
        }

        const bar = await page.locator('.tools').boundingBox()
        assert.equal(bar.x, zoom.x, `left edge at ${width}px, expanded=${expanded}`)
        assert.equal(bar.x + bar.width, history.x + history.width, `right edge at ${width}px, expanded=${expanded}`)
        await tap(page, 'More tools')
    })
}

for (const {visibleHeight, pan} of cartesian({
    visibleHeight: [220, 190],
    pan: [110, 75],
})) {
    test(`find keeps the current match between the search bar and the on-screen keyboard [${visibleHeight}, ${pan}]`, async t => {
        const page = await phone(t)
        await tap(page, 'Text')
        await page.touchscreen.tap(150, 270)
        await page.keyboard.type('Sample')
        await page.keyboard.press('Escape')
        await tap(page, 'Main menu')
        await tap(page, 'Find on canvas')
        await page.getByRole('searchbox').fill('Sample')
        const checkMatch = async (height, offset) => {
            await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
            const bar = await page.getByRole('search').boundingBox()
            const ink = await page.locator('#id-canvas').evaluate(canvas => {
                const {width, height} = canvas
                const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data
                const rows = []
                for (let i = 0; i < pixels.length; i += 4) {
                    if (pixels[i + 3] && pixels[i] < 100) {
                        rows.push(Math.floor(i / 4 / width))
                    }
                }

                return [rows[0], rows.at(-1)]
            })

            assert.ok(bar.y >= offset)
            assert.ok(ink[0] > bar.y + bar.height && ink[1] < offset + height, 'Ink rows ' + ink)
        }

        for (const [width, height] of [[844, 390], [390, 390], [390, 844]]) {
            await page.setViewportSize({width, height})
            await checkMatch(height, 0)
        }

        for (const [height, offset] of [[390, 0], [visibleHeight, pan]]) {
            await resizeKeyboard(page, height, offset)
            await checkMatch(height, offset)
        }

        await page.setViewportSize({width: 844, height: 390})
        await resizeKeyboard(page, 190, 0)
        await checkMatch(190, 0)
        await tap(page, 'Close search')
        await resizeKeyboard(page, 390, 0)
        assert.ok(await page.getByRole('button', {name: 'Properties'}).isVisible())
    })
}

for (const {radius, distance} of cartesian({
    radius: [90, 70],
    distance: [30, 45],
})) {
    test(`the top resize handle of a rotated ellipse is draggable on a phone [${radius}, ${distance}]`, async t => {
        const page = await phone(t)
        await page.setViewportSize({width: 320, height: 568})
        await tap(page, 'More tools')
        await tap(page, 'Ellipse')
        await drag(page, [160 - radius, 365 - radius], [160 + radius, 365 + radius])
        await drag(page, [160, 365 - radius - 24], [240, 285])
        const top = 365 - radius * Math.sqrt(2)
        await drag(page, [160, top], [160, top - distance])
        const [ellipse] = (await boardPanel(page)).layers
        assert.equal(ellipse.angle, Math.PI / 4)
        assert.ok(Math.abs(ellipse.w - (2 * radius + distance / Math.sqrt(2))) < 1)
        assert.ok(Math.abs(ellipse.w - ellipse.h) < 1e-12)
    })
}

for (const {tool, screen} of cartesian({
    tool: ['Rectangle', 'Pen'],
    screen: [{width: 320, height: 568}, {width: 844, height: 390}],
})) {
    test(`${tool} handles stay clear above the ${screen.width}×${screen.height} phone toolbar`, async t => {
        const page = await phone(t)
        await page.setViewportSize(screen)
        await tap(page, tool)
        const center = screen.width / 2
        const bottom = screen.height - 138
        await drag(page, [center - 90, bottom - 115], [center + 90, bottom])
        if (tool === 'Pen') {
            await tap(page, 'Select')
            await page.touchscreen.tap(center, bottom - 57)
        }

        assert.equal(await page.locator('.canvas-objects button').getAttribute('aria-pressed'), 'true')
        for (const [x, y] of [[center, bottom - 139], [center - 90, bottom], [center + 90, bottom]]) {
            assert.equal(await page.evaluate(([x, y]) => document.elementFromPoint(x, y).id, [x, y]), 'id-canvas')
        }
    })
}

for (const {visible, pan} of cartesian({
    visible: [190, 230],
    pan: [75, 110],
})) {
    test(`the custom text color stays editable above a landscape keyboard [${visible}, ${pan}]`, async t => {
        const page = await phone(t)
        await page.setViewportSize({width: 844, height: 390})
        await tap(page, 'Text')
        await page.touchscreen.tap(400, 180)
        await page.keyboard.type('Sample')
        await tap(page, 'Properties')
        await tap(page, 'Text color')
        const code = page.getByLabel('Hex color')
        await code.tap()
        for (const [height, top] of [[visible, 0], [visible, pan], [110, pan], [390, 0]]) {
            await resizeKeyboard(page, height, top)
            const box = await page.getByRole('dialog', {name: 'Custom color'}).boundingBox()
            assert.ok(box && box.y >= top && box.y + box.height <= top + height)
            assert.ok(await code.evaluate(node => {
                const rect = node.getBoundingClientRect()
                return node === document.activeElement && rect.bottom <= visualViewport.offsetTop + visualViewport.height
                    && node === document.elementFromPoint(rect.x + 8, rect.y + 8)
            }))
        }

        await code.fill('#2468AC')
        await code.press('Enter')
        assert.equal(await page.getByLabel('Text color').getAttribute('value'), '#2468ac')
    })
}

async function chooseShape(page, shape) {
    if (shape === 'Ellipse') {
        await tap(page, 'More tools')
    }

    await tap(page, shape)
}

for (const {shape, fill} of cartesian({
    shape: ['Rectangle', 'Ellipse'],
    fill: fills,
})) {
    test(`touch sampling reveals the covered canvas and restores the picker on cancel and tap [${shape}, ${fill.name}]`, async t => {
        const page = await phone(t)
        await chooseShape(page, shape)
        await tap(page, 'Properties')
        await tap(page, 'Fill ' + fill.name)
        await tap(page, 'Properties')
        await drag(page, [115, 150], [250, 310])
        await tap(page, 'Properties')
        await tap(page, 'Stroke color')
        const code = page.getByLabel('Hex color')
        await tap(page, 'Pick color from canvas')
        assert.ok(await code.isHidden())
        await tap(page, 'Cancel picking')
        assert.equal(await code.inputValue(), '1e1e1e')
        await tap(page, 'Pick color from canvas')
        await page.touchscreen.tap(180, 235)
        assert.ok(await code.isVisible())
        assert.equal(await code.inputValue(), fill.value.slice(1))
        assert.equal(await page.getByLabel('Stroke color').getAttribute('value'), fill.value)
    })
}

for (const {shape, stroke} of cartesian({
    shape: ['Rectangle', 'Ellipse'],
    stroke: [{name: 'Graphite', value: '#1e1e1e'}, {name: 'Blue', value: '#1971c2'}],
})) {
    test(`dragging a sample onto Cancel restores the stroke without adding an undo step [${shape}, ${stroke.name}]`, async t => {
        const page = await phone(t)
        await chooseShape(page, shape)
        if (stroke.name !== 'Graphite') {
            await tap(page, 'Properties')
            await tap(page, stroke.name)
            await tap(page, 'Properties')
        }

        await drag(page, [115, 150], [250, 310])
        await tap(page, 'Properties')
        await tap(page, 'Stroke color')
        await tap(page, 'Pick color from canvas')
        const cancel = await page.getByRole('button', {name: 'Cancel picking'}).boundingBox()
        const client = await page.context().newCDPSession(page)
        const touch = (type, ...touchPoints) => client.send('Input.dispatchTouchEvent', {type, touchPoints})
        await touch('touchStart', {x: 180, y: 235})
        await touch('touchMove', {x: cancel.x + cancel.width / 2, y: cancel.y + cancel.height / 2})
        await touch('touchEnd')
        assert.ok(await page.getByLabel('Hex color').isVisible())
        await page.keyboard.press('Escape')
        assert.equal((await boardPanel(page)).layers[0].color, stroke.value)
        await page.keyboard.press('Control+z')
        assert.equal((await boardPanel(page)).layers.length, 0)
    })
}
