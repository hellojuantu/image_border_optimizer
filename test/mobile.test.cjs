const {test} = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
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

test('a chosen overflow tool stays visible in the matching drawing slot', async t => {
    const page = await phone(t)
    const tools = page.getByRole('group', {name: 'Drawing tools'})
    const button = name => tools.getByRole('button', {name, exact: true})
    for (const width of [320, 390, 549]) {
        await page.setViewportSize({width, height: 568})
        const box = await button('Rectangle').boundingBox()
        const arrow = await button('Arrow').boundingBox()
        for (const name of ['Ellipse', 'Diamond', 'Line']) {
            await tap(page, 'More tools')
            await tap(page, name)
            assert.equal(await button('More tools').getAttribute('aria-expanded'), 'false')
            assert.equal(await button(name).getAttribute('aria-pressed'), 'true')
            assert.deepEqual(await button(name).boundingBox(), name === 'Line' ? arrow : box)
            assert.equal(await tools.getByRole('button').count(), 8)
        }

        await tap(page, 'More tools')
        await tap(page, 'Arrow')
        assert.deepEqual(await button('Arrow').boundingBox(), arrow)
    }
})

async function placeText(page, x, y) {
    await page.touchscreen.tap(x - 30, y - 100)
    await page.keyboard.type('Sample')
    await page.touchscreen.tap(120, 245)
    await drag(page, [x, y - 100], [x, y])
}

for (const tool of ['Rectangle', 'Text', 'Line']) {
    test(`a touch selecting a ${tool} layer cannot activate the swatch that appears under it`, async t => {
        const page = await phone(t)
        const palette = page.getByRole('group', {name: 'Quick colors'})
        if (tool === 'Line') {
            await tap(page, 'More tools')
        }

        await tap(page, tool)
        const red = palette.getByRole('button', {name: 'Red'})
        const box = await red.boundingBox()
        const x = Math.round(box.x + box.width / 2)
        const y = Math.round(box.y + box.height / 2)
        if (tool === 'Rectangle') {
            await drag(page, [x - 60, y - 100], [x + 60, y + 20])
        } else if (tool === 'Line') {
            await drag(page, [x, y - 100], [x, y + 20])
        } else {
            await placeText(page, x, y)
        }

        await page.touchscreen.tap(120, 300)
        assert.ok(await palette.isHidden())
        await page.touchscreen.tap(x, y)
        assert.equal(await palette.getByRole('button', {name: 'Graphite'}).getAttribute('aria-pressed'), 'true')
        await red.tap()
        assert.equal(await red.getAttribute('aria-pressed'), 'true')
        await palette.getByRole('button', {name: 'Blue'}).press('Enter')
        await tap(page, 'Properties')
        const color = tool === 'Text' ? 'Text color' : 'Stroke color'
        assert.equal(await page.getByLabel(color).getAttribute('value'), '#245dd1')
    })
}

async function assertColorsAboveText(page, name = 'Text') {
    const palette = await page.getByRole('group', {name: 'Quick colors'}).boundingBox()
    const text = await page.getByRole('textbox', {name, exact: true}).boundingBox()
    const toolbar = await page.locator('.toolbar').boundingBox()
    assert.ok(palette.y >= toolbar.y + toolbar.height && palette.y + palette.height < text.y)
}

test('double-tapping a rectangle under the usual palette position opens its label', async t => {
    const page = await phone(t)
    await tap(page, 'Rectangle')
    await drag(page, [105, 535], [225, 595])
    await drag(page, [165, 565], [165, 702])
    await page.touchscreen.tap(120, 300)
    await page.touchscreen.tap(165, 702)
    await page.touchscreen.tap(165, 702)
    const input = page.getByRole('textbox', {name: 'Shape label'})
    assert.ok(await input.isVisible())
    await page.keyboard.type('Label')
    assert.equal(await input.innerText(), 'Label')
    await assertColorsAboveText(page, 'Shape label')
})

test('quick colors follow selected text when zooming and panning', async t => {
    const page = await phone(t)
    await tap(page, 'Text')
    await page.touchscreen.tap(140, 646)
    await page.keyboard.type('Sample')
    await page.touchscreen.tap(120, 245)
    await page.touchscreen.tap(155, 646)
    const palette = page.getByRole('group', {name: 'Quick colors'})
    const original = await palette.boundingBox()
    await tap(page, 'Zoom in')
    const above = await palette.boundingBox()
    assert.ok(above.y + above.height < 693)
    const client = await page.context().newCDPSession(page)
    const pan = async dy => {
        const points = y => [{id: 1, x: 90, y}, {id: 2, x: 290, y}]
        await client.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: points(350)})
        await client.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: points(350 + dy)})
        await client.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []})
    }

    await pan(-100)
    assert.deepEqual(await palette.boundingBox(), original)
    await pan(100)
    assert.deepEqual(await palette.boundingBox(), above)
    await page.touchscreen.tap(155, 702)
    await page.touchscreen.tap(155, 702)
    assert.equal(await page.locator('#id-text').innerText(), 'Sample')
    await assertColorsAboveText(page)
})

test('double-tapping existing text under the usual palette position opens that text for editing', async t => {
    const page = await phone(t)
    await tap(page, 'Text')
    await placeText(page, 193, 702)
    await page.touchscreen.tap(120, 300)
    await page.touchscreen.tap(193, 702)
    await page.touchscreen.tap(193, 702)
    const input = page.getByRole('textbox', {name: 'Text', exact: true})
    assert.ok(await input.isVisible())
    assert.equal(await input.innerText(), 'Sample')
    await assertColorsAboveText(page)
})

test('double-tapping the canvas in Select keeps new text visible above the phone controls', async t => {
    const page = await phone(t)
    await page.touchscreen.tap(193, 702)
    await page.touchscreen.tap(193, 702)
    await assertColorsAboveText(page)
    await page.keyboard.type('Demo')
    await tap(page, 'Blue')
    assert.equal(await page.locator('#id-text').innerText(), 'Demo')
    await assertColorsAboveText(page)
})

test('quick colors change text without hiding the edit or moving the caret', async t => {
    const page = await phone(t)
    const palette = page.getByRole('group', {name: 'Quick colors'})
    await tap(page, 'Text')
    await page.touchscreen.tap(195, 245)
    const input = page.getByRole('textbox', {name: 'Text', exact: true})
    await input.fill('Demo')
    await input.press('ArrowLeft')
    await palette.getByRole('button', {name: 'Blue'}).tap()
    assert.deepEqual(await input.evaluate(node => {
        const box = node.getBoundingClientRect()
        return [
            node === document.activeElement,
            node === document.elementFromPoint(box.x + 8, box.y + 8),
            getComputedStyle(node).color,
        ]
    }), [true, true, 'rgb(36, 93, 209)'])

    await page.keyboard.type('!')
    assert.equal(await input.innerText(), 'Dem!o')
    await tap(page, 'Properties')
    assert.ok(await palette.isHidden())
    assert.equal(await page.getByLabel('Text color').getAttribute('value'), '#245dd1')
})

const resizeKeyboard = (page, height, offsetTop) => page.evaluate(([height, offsetTop]) => {
    const view = window.visualViewport
    Object.defineProperty(view, 'height', {value: height, configurable: true})
    Object.defineProperty(view, 'offsetTop', {value: offsetTop, configurable: true})
    view.dispatchEvent(new Event('resize'))
}, [height, offsetTop])

test('quick colors follow multiline edits while the keyboard stays open', async t => {
    const page = await phone(t)
    await tap(page, 'Text')
    await page.touchscreen.tap(165, 345)
    await page.keyboard.type('First')
    await resizeKeyboard(page, 435, 0)
    const palette = page.getByRole('group', {name: 'Quick colors'})
    const original = await palette.boundingBox()
    assert.ok(original.y > 360 && original.y + original.height <= 435)
    await page.keyboard.press('Enter')
    await page.keyboard.type('Second')
    await page.keyboard.press('Enter')
    await page.keyboard.type('Third')
    await assertColorsAboveText(page)
    await page.locator('#id-text').fill('First')
    assert.deepEqual(await palette.boundingBox(), original)
})

test('text colors stay reachable as the on-screen keyboard changes the visual viewport', async t => {
    const page = await phone(t)
    await tap(page, 'Text')
    await page.touchscreen.tap(195, 245)
    await page.keyboard.type('Demo')
    const palette = page.getByRole('group', {name: 'Quick colors'})
    const original = await palette.boundingBox()
    for (const [height, offset] of [[435, 0], [245, 30]]) {
        await resizeKeyboard(page, height, offset)
        const box = await palette.boundingBox()
        assert.ok(box.y >= offset && box.y + box.height <= offset + height)
        assert.ok(box.y > 260 || box.y + box.height < 230)
    }

    await resizeKeyboard(page, 844, 0)
    assert.deepEqual(await palette.boundingBox(), original)
})

test('quick stroke and fill share the inspector values and keep touch targets clear', async t => {
    const page = await phone(t)
    const palette = page.getByRole('group', {name: 'Quick colors'})
    assert.ok(await palette.isHidden())
    await tap(page, 'Rectangle')
    await drag(page, [80, 160], [220, 240])
    for (const [width, height] of [[390, 844], [320, 568], [568, 320], [844, 390]]) {
        await page.setViewportSize({width, height})
        const box = await palette.boundingBox()
        assert.ok(box.y > height / 2 && box.x >= 0 && box.x + box.width <= width)
        assert.deepEqual(await palette.getByRole('button').evaluateAll(buttons => buttons.filter(button => {
            const {x, y, width, height} = button.getBoundingClientRect()
            return width < 32 || height < 32 || !button.contains(document.elementFromPoint(x + width / 2, y + height / 2))
        }).map(button => button.outerHTML)), [])
    }

    await tap(page, 'Red')
    await tap(page, 'Fill')
    await tap(page, 'Fill Sky')
    await tap(page, 'Properties')
    assert.ok(await palette.isHidden())
    assert.equal(await page.getByLabel('Stroke color').getAttribute('value'), '#d73739')
    assert.equal(await page.getByLabel('Fill', {exact: true}).getAttribute('value'), '#dceaff')
    await tap(page, 'Undo')
    assert.ok(await palette.isHidden())
    await tap(page, 'Canvases and layers')
    await page.getByRole('region', {name: 'Layers'}).getByRole('button', {name: 'Rectangle', exact: true}).tap()
    assert.ok(await palette.isHidden())
    await tap(page, 'Properties')
    assert.equal(await page.getByLabel('Fill', {exact: true}).getAttribute('value'), 'none')
    assert.equal(await page.getByLabel('Stroke color').getAttribute('value'), '#d73739')
})

test('landscape controls clear the safe area and leave the hidden inspector drawable', async t => {
    const page = await phone(t)
    await tap(page, 'Rectangle')
    await drag(page, [80, 160], [220, 240])
    await page.locator('.home').evaluate(node => node.style.setProperty('--side', '59px'))
    for (const width of [550, 568, 700]) {
        await page.setViewportSize({width, height: 320})
        await page.waitForFunction(() => document.getElementById('id-canvas').clientWidth === innerWidth)
        const panels = await page.getByRole('group', {name: 'Panels'}).boundingBox()
        const zoom = await page.getByRole('group', {name: 'Zoom', exact: true}).boundingBox()
        const history = await page.getByRole('group', {name: 'History'}).boundingBox()
        const exportButton = await page.getByRole('button', {name: 'Export', exact: true}).boundingBox()
        assert.ok(panels.x + panels.width < zoom.x)
        assert.ok(history.x + history.width < exportButton.x)
        const colors = await page.getByRole('group', {name: 'Quick colors'}).boundingBox()
        const tools = await page.getByRole('group', {name: 'Drawing tools'}).boundingBox()
        assert.ok(colors.y + colors.height < tools.y)
        assert.equal(await page.evaluate(() => document.elementFromPoint(innerWidth - 75, 160).id), 'id-canvas')
    }
})

async function checkPanelButton(page, visible) {
    const canvases = page.getByRole('button', {name: 'Canvases and layers'})
    assert.equal(await canvases.count(), visible ? 1 : 0)
}

test('a single empty canvas keeps tool properties available without a layers button', async t => {
    const page = await phone(t)
    await tap(page, 'Main menu')
    await tap(page, 'New canvas')
    await checkPanelButton(page, true)
    await tap(page, 'Canvases and layers')
    await page.getByRole('button', {name: 'Delete canvas'}).first().tap()
    await tap(page, 'Delete')
    assert.ok(await page.locator('.canvas-panel').isHidden())
    await checkPanelButton(page, false)

    await tap(page, 'Rectangle')
    await checkPanelButton(page, false)
    assert.ok(await page.getByRole('button', {name: 'Properties'}).isVisible())
    await drag(page, [80, 160], [220, 240])
    await checkPanelButton(page, true)
    await tap(page, 'Main menu')
    await tap(page, 'Clear')
    await checkPanelButton(page, false)
})

test('phone and landscape layouts leave the entire workspace drawable between the controls', async t => {
    const page = await phone(t)
    for (const [width, height] of [[390, 844], [320, 568], [568, 320], [844, 390]]) {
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
        assert.ok(await page.locator('[data-minimap]').isHidden())
        assert.ok(await page.locator('[data-zoom-menu]').isHidden())
        assert.ok(await page.getByLabel('Zoom percentage').isVisible())
        await checkPanelButton(page, false)
        await tap(page, 'Main menu')
        const link = page.locator('#file-menu').getByRole('link', {name: 'GitHub', exact: true})
        await link.scrollIntoViewIfNeeded()
        const box = await link.boundingBox()
        assert.ok(box.y >= 0 && box.y + box.height <= height)
        await tap(page, 'Main menu')
    }
})

test('touch menu and rectangle properties share a compact control height', async t => {
    const page = await phone(t)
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
    await checkHeight('[aria-label="Custom width"]')
    const width = page.getByLabel('Stroke width')
    assert.ok(await width.isHidden())
    await tap(page, 'Custom width')
    await checkHeight('#config-shapeBorder')
    assert.ok((await width.boundingBox()).width >= 56)
    await width.press('Enter')
    await width.waitFor({state: 'hidden'})
    await checkHeight('.stroke-options button[value=Solid]')
    await checkHeight('.opacity-slider input')
})

test('touch settings actions match the height of the fields', async t => {
    const page = await phone(t)
    await tap(page, 'Main menu')
    await tap(page, 'Settings')
    const dialog = page.getByRole('dialog', {name: 'Settings'})
    const field = await dialog.getByRole('combobox', {name: 'Export mode'}).boundingBox()
    for (const name of ['Cancel', 'Save']) {
        const button = await dialog.getByRole('button', {name}).boundingBox()
        assert.equal(button.height, field.height)
    }
})

test('the compact toolbar draws, edits and navigates layers without using the keyboard', async t => {
    const page = await phone(t)
    await tap(page, 'More tools')
    await tap(page, 'Ellipse')
    await drag(page, [60, 240], [240, 340])
    await tap(page, 'Properties')
    await tap(page, 'Red')
    await tap(page, 'Canvases and layers')
    assert.ok(await page.locator('.attr-container').isHidden())
    assert.equal(await page.locator('.layer-label').innerText(), 'Ellipse')
    await page.locator('.layer-label').tap()
    await tap(page, 'Properties')
    assert.equal(await page.getByLabel('Stroke color').getAttribute('value'), '#d73739')
    await tap(page, 'Undo')
    assert.ok(await page.locator('.attr-container').isHidden())
    await tap(page, 'Undo')
    assert.equal(await page.locator('.layer-label').count(), 0)
    await tap(page, 'Redo')
    assert.equal(await page.locator('.layer-label').count(), 1)
    await tap(page, 'Zoom in')
    assert.equal(await page.getByLabel('Zoom percentage').inputValue(), '125')
    await tap(page, 'Fit')
    assert.equal(await page.getByLabel('Zoom percentage').inputValue(), '100')
    await tap(page, 'Canvases and layers')
    assert.ok(await page.locator('.canvas-panel').isVisible())
    assert.ok(await page.getByRole('button', {name: 'Undo'}).isVisible())
    assert.ok(await page.getByRole('button', {name: 'Zoom in'}).isVisible())
    await tap(page, 'Canvases and layers')
    assert.ok(await page.locator('.canvas-panel').isHidden())
})

test('an image can be resized on the canvas before and after rotating the phone', async t => {
    const page = await phone(t)
    await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
    await page.locator('.layer-label').waitFor({state: 'attached'})
    const [{x, y, w, h}] = (await boardPanel(page)).layers
    await drag(page, [x, y], [x - 100, y - 60])
    const [portrait] = (await boardPanel(page)).layers
    assert.deepEqual([portrait.w, portrait.h], [w + 100, h + 60])

    await page.setViewportSize({width: 844, height: 390})
    await page.waitForFunction(() => document.getElementById('id-canvas').clientWidth === innerWidth)
    const offset = (844 - 390) / 2
    const right = x + w + offset, bottom = y + h - offset
    await drag(page, [right, bottom], [right + 40, bottom + 30])
    await page.setViewportSize({width: 1024, height: 768})
    const [landscape] = (await boardPanel(page)).layers
    assert.deepEqual([landscape.w, landscape.h], [portrait.w + 40, portrait.h + 30])
})

test('tapping the canvas dismisses mobile panels before drawing or editing text', async t => {
    const page = await phone(t)
    await tap(page, 'Main menu')
    await tap(page, 'New canvas')
    await tap(page, 'Pen')
    for (const name of ['Properties', 'Canvases and layers', 'More tools', 'Main menu']) {
        await tap(page, name)
        await page.touchscreen.tap(40, 650)
        const button = page.getByRole('button', {name, exact: true})
        assert.equal(await button.getAttribute('aria-expanded'), 'false')
        assert.equal(await page.locator('.layer-label').count(), 0)
    }

    await page.touchscreen.tap(90, 470)
    assert.equal(await page.locator('.layer-label').count(), 1)
    await tap(page, 'Text')
    await tap(page, 'Properties')
    await page.touchscreen.tap(40, 370)
    assert.equal(await page.locator('#id-text').count(), 0)
    await page.touchscreen.tap(120, 400)
    assert.ok(await page.locator('#id-text').isVisible())
})

test('touch users can duplicate, lock and delete a single layer from its actions menu', async t => {
    const page = await phone(t)
    await page.setViewportSize({width: 320, height: 568})
    await tap(page, 'Rectangle')
    await drag(page, [48, 130], [215, 210])
    await tap(page, 'Canvases and layers')
    const rows = page.locator('.layer-row')
    const actions = rows.first().getByRole('button', {name: 'Layer actions'})
    const menu = page.getByRole('menu', {name: 'Layer actions'})
    const choose = async name => {
        await actions.tap()
        const box = await menu.boundingBox()
        assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= 320 && box.y + box.height <= 568)
        await menu.getByRole('menuitem', {name, exact: true}).tap()
        assert.ok(await menu.isHidden())
    }

    await choose('Duplicate')
    assert.equal(await rows.count(), 2)
    await choose('Lock')
    await actions.tap()
    assert.deepEqual(await menu.getByRole('menuitem').allInnerTexts(), ['Unlock'])
    await menu.getByRole('menuitem', {name: 'Unlock'}).tap()
    await choose('Delete')
    await rows.nth(1).waitFor({state: 'detached'})
    assert.ok(await rows.first().isVisible())
    await page.setViewportSize({width: 1024, height: 768})
    assert.ok(await actions.isVisible())
})

test('Escape from font size returns to visible text on a small phone', async t => {
    const page = await phone(t)
    await page.setViewportSize({width: 320, height: 568})
    await tap(page, 'Text')
    await page.touchscreen.tap(100, 175)
    const input = page.locator('#id-text')
    await input.fill('Example')
    await tap(page, 'Properties')
    const size = page.getByLabel('Font size', {exact: true})
    await size.fill('24')
    await size.press('Escape')
    assert.ok(await page.locator('.attr-container').isHidden())
    assert.ok(await input.evaluate(element => element === document.activeElement))
})

test('touch users edit board settings in the main menu and see Properties only when available', async t => {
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
        await page.getByLabel('Saturation and brightness').tap()
        await grid.tap()
        const enabled = width === 320
        assert.equal(await grid.getAttribute('aria-checked'), String(enabled))
        await page.locator('#id-canvas-wrapper.grid').waitFor({state: enabled ? 'visible' : 'detached'})
        assert.ok(await menu.isVisible())
        assert.ok(await menu.locator('.property-row > :is(label, span)').evaluateAll(labels => labels.every(label => label.scrollWidth <= label.clientWidth)))
        await tap(page, 'Main menu')
        assert.equal(await page.locator(':popover-open').count(), 0)
    }

    await tap(page, 'Rectangle')
    assert.ok(await properties.isVisible())
    await tap(page, 'Select')
    assert.ok(await properties.isHidden())
})

test('phone drawing tools align with zoom and history even with More tools open', async t => {
    const page = await phone(t)
    for (const width of [320, 390, 440, 549]) {
        await page.setViewportSize({width, height: 844})
        const zoom = await page.locator('.canvas-zoom').boundingBox()
        const history = await page.locator('.history').boundingBox()
        for (const expanded of [false, true]) {
            const bar = await page.locator('.tools').boundingBox()
            assert.equal(bar.x, zoom.x, `left edge at ${width}px, expanded=${expanded}`)
            assert.equal(bar.x + bar.width, history.x + history.width, `right edge at ${width}px, expanded=${expanded}`)
            await tap(page, 'More tools')
        }
    }
})

test('find keeps the current match between the search bar and the on-screen keyboard', async t => {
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

    for (const [height, offset] of [[390, 0], [220, 110]]) {
        await resizeKeyboard(page, height, offset)
        await checkMatch(height, offset)
    }

    await page.setViewportSize({width: 844, height: 390})
    await resizeKeyboard(page, 190, 0)
    await checkMatch(190, 0)
    const colors = page.getByRole('group', {name: 'Quick colors'})
    assert.ok(await colors.isHidden())
    await tap(page, 'Close search')
    await resizeKeyboard(page, 390, 0)
    await colors.waitFor()
})

for (const tool of ['Rectangle', 'Pen']) {
    test('quick colors leave the rotation and corner handles of a ' + tool + ' clear', async t => {
        const page = await phone(t)
        await page.setViewportSize({width: 320, height: 568})
        await tap(page, tool)
        await drag(page, [70, 315], [250, 430])
        if (tool === 'Pen') {
            await tap(page, 'Select')
            await page.touchscreen.tap(160, 373)
        }

        const palette = page.getByRole('group', {name: 'Quick colors'})
        await palette.waitFor()
        const box = await palette.boundingBox()
        assert.ok(box.y + box.height <= 291 - 8)
        for (const [x, y] of [[160, 291], [70, 430], [250, 430]]) {
            assert.equal(await page.evaluate(([x, y]) => document.elementFromPoint(x, y).id, [x, y]), 'id-canvas')
        }
    })
}
