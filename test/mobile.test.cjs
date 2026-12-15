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

test('phone colors are only in Properties and the area above the footer stays drawable', async t => {
    const page = await phone(t)
    await tap(page, 'Rectangle')
    for (const width of [320, 390, 500, 549, 550, 700]) {
        await page.setViewportSize({width, height: 844})
        const tools = await page.getByRole('group', {name: 'Drawing tools'}).boundingBox()
        const zoom = await page.getByRole('group', {name: 'Zoom', exact: true}).boundingBox()
        const y = (width < 550 ? zoom.y : tools.y) - 30
        assert.equal(await page.evaluate(y => document.elementFromPoint(innerWidth / 2, y).id, y), 'id-canvas')
        assert.ok(await page.getByRole('button', {name: 'Red', exact: true}).isHidden())
    }

    await page.setViewportSize({width: 500, height: 844})
    await drag(page, [110, 700], [310, 580])
    await tap(page, 'Properties')
    await tap(page, 'Red')
    await tap(page, 'Fill Sky')
    await tap(page, 'Properties')
    const [shape] = (await boardPanel(page)).layers
    assert.equal(shape.color, '#e03131')
    assert.equal(shape.fill, '#a5d8ff')
    await tap(page, 'Undo')
    await page.touchscreen.tap(110, 650)
    await tap(page, 'Properties')
    assert.equal(await page.getByLabel('Fill', {exact: true}).getAttribute('value'), 'none')
    assert.equal(await page.getByLabel('Stroke color').getAttribute('value'), '#e03131')
})

async function assertTextVisible(page, name = 'Text') {
    const input = page.getByRole('textbox', {name, exact: true})
    assert.ok(await input.evaluate(node => {
        const rect = node.getBoundingClientRect()
        return node.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
    }))
}

test('double-tapping a rectangle just above the footer opens its label', async t => {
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
    await assertTextVisible(page, 'Shape label')
})

test('selected text stays editable after zooming and panning', async t => {
    const page = await phone(t)
    await tap(page, 'Text')
    await page.touchscreen.tap(140, 646)
    await page.keyboard.type('Sample')
    await page.touchscreen.tap(120, 245)
    await page.touchscreen.tap(155, 646)
    await tap(page, 'Zoom in')
    const client = await page.context().newCDPSession(page)
    const pan = async dy => {
        const points = y => [{id: 1, x: 90, y}, {id: 2, x: 290, y}]
        await client.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: points(350)})
        await client.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: points(350 + dy)})
        await client.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []})
    }

    await pan(-100)
    await pan(100)
    await page.touchscreen.tap(155, 702)
    await page.touchscreen.tap(155, 702)
    assert.equal(await page.locator('#id-text').innerText(), 'Sample')
    await assertTextVisible(page)
})

test('double-tapping existing text just above the footer opens that text for editing', async t => {
    const page = await phone(t)
    await tap(page, 'Text')
    await placeText(page, 193, 702)
    await page.touchscreen.tap(120, 300)
    await page.touchscreen.tap(193, 702)
    await page.touchscreen.tap(193, 702)
    const input = page.getByRole('textbox', {name: 'Text', exact: true})
    assert.ok(await input.isVisible())
    assert.equal(await input.innerText(), 'Sample')
    await assertTextVisible(page)
})

test('double-tapping the canvas in Select keeps new text visible above the phone controls', async t => {
    const page = await phone(t)
    await page.touchscreen.tap(193, 702)
    await page.touchscreen.tap(193, 702)
    await assertTextVisible(page)
    await page.keyboard.type('Demo')
    assert.equal(await page.locator('#id-text').innerText(), 'Demo')
    await assertTextVisible(page)
})

test('changing text color in Properties preserves the active edit and caret', async t => {
    const page = await phone(t)
    await tap(page, 'Text')
    await page.touchscreen.tap(195, 245)
    const input = page.getByRole('textbox', {name: 'Text', exact: true})
    await input.fill('Demo')
    await input.press('ArrowLeft')
    await tap(page, 'Properties')
    await tap(page, 'Blue')
    await tap(page, 'Properties')
    assert.deepEqual(await input.evaluate(node => {
        const box = node.getBoundingClientRect()
        return [
            node === document.activeElement,
            node === document.elementFromPoint(box.x + 8, box.y + 8),
            getComputedStyle(node).color,
        ]
    }), [true, true, 'rgb(25, 113, 194)'])

    await page.keyboard.type('!')
    assert.equal(await input.innerText(), 'Dem!o')
    await tap(page, 'Properties')
    assert.equal(await page.getByLabel('Text color').getAttribute('value'), '#1971c2')
})

const resizeKeyboard = (page, height, offsetTop) => page.evaluate(([height, offsetTop]) => {
    const view = window.visualViewport
    Object.defineProperty(view, 'height', {value: height, configurable: true})
    Object.defineProperty(view, 'offsetTop', {value: offsetTop, configurable: true})
    view.dispatchEvent(new Event('resize'))
}, [height, offsetTop])

test('text properties stay scrollable above a landscape keyboard as the viewport pans', async t => {
    const page = await phone(t)
    await page.setViewportSize({width: 844, height: 390})
    await tap(page, 'Text')
    await page.touchscreen.tap(400, 180)
    await page.keyboard.type('Sample')
    await tap(page, 'Properties')
    const form = page.locator('.gen-attribute')
    const full = await form.boundingBox()
    const blue = page.getByRole('button', {name: 'Blue', exact: true})
    await resizeKeyboard(page, 190, 0)
    await form.evaluate(node => node.scrollTop = node.scrollHeight)
    const swatch = await blue.boundingBox()
    assert.ok(swatch.y + swatch.height <= 190, 'Blue ends at ' + (swatch.y + swatch.height))
    await blue.tap()
    assert.equal(await page.getByLabel('Text color').getAttribute('value'), '#1971c2')

    await page.evaluate(() => {
        Object.defineProperty(visualViewport, 'offsetTop', {value: 110, configurable: true})
        visualViewport.dispatchEvent(new Event('scroll'))
    })

    const moved = await form.boundingBox()
    assert.ok(moved.y >= 110 && moved.y + moved.height <= 300)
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

test('opening the keyboard keeps the focused hex value visible', async t => {
    const page = await phone(t)
    await page.setViewportSize({width: 844, height: 390})
    await tap(page, 'Rectangle')
    await tap(page, 'Properties')
    await tap(page, 'Stroke color')
    const width = page.getByLabel('Hex color')
    await width.tap()
    await resizeKeyboard(page, 190, 0)
    assert.ok(await width.evaluate(input => {
        const rect = input.getBoundingClientRect()
        return input === document.activeElement && rect.bottom <= 190 &&
            input === document.elementFromPoint(rect.x + 8, rect.y + 8)
    }))
})

test('landscape controls clear the safe area and leave the hidden inspector drawable', async t => {
    const page = await phone(t)
    await tap(page, 'Rectangle')
    await drag(page, [80, 160], [220, 240])
    await page.locator('.home').evaluate(node => node.style.setProperty('--side', '59px'))
    for (const width of [550, 568, 700]) {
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
    }
})

test('a single empty canvas keeps tool properties available without a layers button', async t => {
    const page = await phone(t)
    assert.equal(await page.getByRole('button', {name: 'Canvases and layers'}).count(), 0)
    await tap(page, 'Rectangle')
    assert.ok(await page.getByRole('button', {name: 'Properties'}).isVisible())
    await drag(page, [80, 160], [220, 240])
    assert.ok(await page.getByRole('button', {name: 'Properties'}).isVisible())
    await tap(page, 'Main menu')
    await tap(page, 'Clear')
    assert.ok(await page.getByRole('button', {name: 'Properties'}).isHidden())
})

test('phone and landscape layouts leave the entire workspace drawable between the controls', async t => {
    const page = await phone(t)
    await tap(page, 'Rectangle')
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
    await checkHeight('[aria-label="4 px"]')
    await checkHeight('[aria-label="Round"]')
    await checkHeight('.stroke-options button[value=Solid]')
    await checkHeight('.opacity-slider input')
})

test('touch settings actions match the height of the fields', async t => {
    const page = await phone(t)
    await tap(page, 'Main menu')
    await tap(page, 'Settings')
    const dialog = page.getByRole('dialog', {name: 'Settings'})
    const field = await dialog.getByRole('combobox', {name: 'Resolution'}).boundingBox()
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
    await tap(page, 'Properties')
    assert.ok(await page.locator('.attr-container').isHidden())
    assert.equal(await page.locator('.canvas-objects button').innerText(), 'Ellipse')
    await page.touchscreen.tap(150, 240)
    await tap(page, 'Properties')
    assert.equal(await page.getByLabel('Stroke color').getAttribute('value'), '#e03131')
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

test('an image can be resized on the canvas before and after rotating the phone', async t => {
    const page = await phone(t)
    await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
    await page.locator('.canvas-objects button').waitFor({state: 'attached'})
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
    await tap(page, 'Pen')
    for (const name of ['Properties', 'More tools', 'Main menu']) {
        await tap(page, name)
        await page.touchscreen.tap(40, 650)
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

test('touch users can duplicate, lock and delete a single layer from Properties', async t => {
    const page = await phone(t)
    await page.setViewportSize({width: 320, height: 568})
    await tap(page, 'Rectangle')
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
        await page.getByRole('button', {name: 'Yellow color'}).tap()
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
    await tap(page, 'Close search')
    await resizeKeyboard(page, 390, 0)
    assert.ok(await page.getByRole('button', {name: 'Properties'}).isVisible())
})

test('the top resize handle of a rotated ellipse is draggable on a phone', async t => {
    const page = await phone(t)
    await page.setViewportSize({width: 320, height: 568})
    await tap(page, 'More tools')
    await tap(page, 'Ellipse')
    await drag(page, [70, 275], [250, 455])
    await drag(page, [160, 251], [240, 285])
    const top = 365 - 90 * Math.sqrt(2)
    await drag(page, [160, top], [160, top - 30])
    const [ellipse] = (await boardPanel(page)).layers
    assert.equal(ellipse.angle, Math.PI / 4)
    assert.ok(Math.abs(ellipse.w - (180 + 30 / Math.sqrt(2))) < 1)
    assert.equal(ellipse.w, ellipse.h)
})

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

test('the custom text color stays editable above a landscape keyboard', async t => {
    const page = await phone(t)
    await page.setViewportSize({width: 844, height: 390})
    await tap(page, 'Text')
    await page.touchscreen.tap(400, 180)
    await page.keyboard.type('Sample')
    await tap(page, 'Properties')
    await tap(page, 'Text color')
    const code = page.getByLabel('Hex color')
    await code.tap()
    for (const [height, top] of [[190, 0], [190, 75], [110, 75], [390, 0]]) {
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

test('touch sampling reveals the covered canvas and restores the picker on cancel and tap', async t => {
    const page = await phone(t)
    await tap(page, 'Rectangle')
    await tap(page, 'Properties')
    await tap(page, 'Fill Sky')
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
    assert.equal(await code.inputValue(), 'a5d8ff')
    assert.equal(await page.getByLabel('Stroke color').getAttribute('value'), '#a5d8ff')
})

test('dragging a sample onto Cancel restores the stroke without adding an undo step', async t => {
    const page = await phone(t)
    await tap(page, 'Rectangle')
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
    assert.equal((await boardPanel(page)).layers[0].color, '#1e1e1e')
    await page.keyboard.press('Control+z')
    assert.equal((await boardPanel(page)).layers.length, 0)
})
