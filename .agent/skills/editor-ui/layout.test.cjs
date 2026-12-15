#!/usr/bin/env node
const assert = require('node:assert/strict')
const {pathToFileURL} = require('node:url')
const {test} = require('node:test')
const {cartesian} = require('../../../test-support/cartesian.cjs')
const {editor, drag, getBrowser} = require('../../../test-support/editor.cjs')

async function setTheme(page, colorScheme) {
    await page.emulateMedia({colorScheme})
    await page.locator(`html[data-theme="${colorScheme}"]`).waitFor({state: 'attached'})
}

for (const {width, key} of cartesian({width: [1280, 701], key: ['r', 'o']})) {
    test(`the inspector uses only the right edge and gives the space back on deselection [${width}, ${key}]`, async t => {
        const page = await editor(t, null, {viewport: {width, height: 720}})
        const inspector = page.locator('.attr-container')
        const center = page.locator('.center')
        const initial = await center.boundingBox()
        assert.ok(await inspector.isHidden())
        await page.keyboard.press(key)
        const drawing = await inspector.boundingBox()
        assert.equal(drawing.x + drawing.width, initial.width - 16)
        const available = await center.boundingBox()
        assert.equal(available.x, initial.x)
        assert.equal(available.x + available.width, drawing.x)
        await drag(page, [340, 180], [460, 260])
        const selected = await inspector.boundingBox()
        assert.equal(selected.x, drawing.x)
        assert.equal(selected.width, drawing.width)
        assert.equal(await page.getByRole('button', {name: 'Canvases and layers'}).count(), 0)
        await page.keyboard.press('Escape')
        assert.ok(await inspector.isHidden())
        assert.deepEqual(await center.boundingBox(), initial)
    })

    test(`the menu and the stroke picker leave the right inspector clear [${width}, ${key}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press(key)
        await drag(page, [340, 180], [460, 260])
        await page.setViewportSize({width, height: 720})
        await page.getByRole('button', {name: 'Main menu'}).click()
        const menu = await page.locator('#file-menu').boundingBox()
        const panel = await page.locator('.attr-container').boundingBox()
        assert.ok(menu.x + menu.width < panel.x)
        const button = page.getByRole('button', {name: 'Stroke color', exact: true})
        await button.click()
        const picker = await page.getByRole('dialog', {name: 'Custom color'}).boundingBox()
        assert.ok(picker.x >= 8)
        assert.equal(panel.x - picker.x - picker.width, 8)
        await page.keyboard.press('Escape')
    })
}

for (const {colorScheme, stack: [keys, original, grouped]} of cartesian({
    colorScheme: ['light', 'dark'],
    stack: [
        ['rod', ['Diamond', 'Ellipse', 'Rectangle'], ['Diamond', 'Rectangle', 'Ellipse']],
        ['dro', ['Ellipse', 'Rectangle', 'Diamond'], ['Ellipse', 'Diamond', 'Rectangle']],
    ],
})) {
    test(`grouping nonadjacent layers keeps selection controls aligned and undo restores the stack [${colorScheme}, ${keys}]`, async t => {
        const page = await editor(t)
        for (const [index, key] of [...keys].entries()) {
            const x = 340 + index * 190
            await page.keyboard.press(key)
            await drag(page, [x, 180], [x + 120, 260])
        }

        const labels = page.locator('.canvas-objects button')
        await labels.last().press('Shift+Space')
        assert.deepEqual(await labels.allInnerTexts(), original)
        const button = name => page.getByRole('button', {name, exact: true})
        const sections = await page.locator('.selection-bar > [role=group]').evaluateAll(nodes => nodes.map(node => node.ariaLabel))
        assert.deepEqual(sections, ['Layers', 'Align', 'Actions'])
        const actions = page.getByRole('group', {name: 'Actions', exact: true})
        await setTheme(page, colorScheme)
        const boxes = await actions.locator('button').evaluateAll(nodes => nodes.map(node => {
            const {width, height, top} = node.getBoundingClientRect()
            return [width, height, top, node.innerText, node.querySelectorAll('svg').length]
        }))

        assert.equal(boxes.length, 4)
        for (const box of boxes) {
            assert.deepEqual(box, [32, 32, boxes[0][2], '', 1], colorScheme)
        }

        await button('Group').click()
        assert.deepEqual(await labels.allInnerTexts(), grouped)
        assert.equal(await page.locator('.canvas-objects [aria-pressed=true]').count(), 2)

        await button('Undo').click()
        assert.deepEqual(await labels.allInnerTexts(), original)
    })
}

for (const {deviceScaleFactor, viewport: [screenWidth, expectedWidth]} of cartesian({
    deviceScaleFactor: [2, 3],
    viewport: [[1280, 200], [930, 188]],
})) {
    test(`the minimap keeps its desktop size on a high-density display [${deviceScaleFactor}×, ${screenWidth}]`, async t => {
        const page = await getBrowser().newPage({deviceScaleFactor, viewport: {width: screenWidth, height: 720}})
        t.after(() => page.close())
        page.setDefaultTimeout(5000)
        await page.goto(pathToFileURL('dist/index.html').href)
        await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
        await page.getByRole('button', {name: 'Minimap', exact: true}).click()
        const {width, height} = await page.locator('.minimap canvas').boundingBox()
        assert.deepEqual([width, height], [expectedWidth, 140])
    })
}

for (const {colorScheme, width} of cartesian({colorScheme: ['light', 'dark'], width: [1280, 701]})) {
    test(`menu, toolbar, inspector and dialog use the same section divider [${colorScheme}, ${width}]`, async t => {
        const page = await editor(t, null, {viewport: {width, height: 720}})
        await page.keyboard.press('r')
        await drag(page, [340, 160], [460, 270])
        const line = selector => page.locator(selector).first().evaluate(node => getComputedStyle(node).borderTop)
        await setTheme(page, colorScheme)
        await page.getByRole('button', {name: 'Main menu'}).click()
        const divider = await line('.file-menu hr')
        assert.match(divider, /^1px solid rgb\(/)
        await page.keyboard.press('Escape')
        const split = await page.locator('.paint .color-trigger').first().evaluate(node => getComputedStyle(node, '::after').borderLeft)
        assert.equal(split, divider)
        const toolbar = await page.locator('.tools > span').first().evaluate(node => getComputedStyle(node).backgroundColor)
        assert.equal(divider, '1px solid ' + toolbar)
        await page.getByRole('button', {name: 'Export', exact: true}).click()
        assert.equal(await line('.export-image .actions'), divider)
        await page.keyboard.press('Escape')
    })
}

for (const {colorScheme, format: [selectedName, nextName, navigation]} of cartesian({
    colorScheme: ['light', 'dark'],
    format: [['PNG', 'SVG', 'Tab'], ['SVG', 'PNG', 'Shift+Tab']],
})) {
    test(`menu commands keep a gap and keyboard navigation distinguishes focus from selection [${colorScheme}, ${selectedName}]`, async t => {
        const page = await editor(t)
        const menu = page.getByRole('button', {name: 'Main menu'})
        const button = name => page.getByRole('button', {name, exact: true})
        const color = button => button.evaluate(node => getComputedStyle(node).backgroundColor)
        await setTheme(page, colorScheme)
        await menu.press('ArrowUp')
        const save = await button('Save board').boundingBox()
        const exportImage = await button('Export image').boundingBox()
        assert.equal(exportImage.y - save.y - save.height, 2)
        await page.keyboard.press('Shift+Tab')
        assert.ok(await page.locator('#board-grid:focus-visible').isVisible())
        assert.equal(await page.locator('label[for=board-grid]').evaluate(node => getComputedStyle(node).textDecorationLine), 'underline')
        await page.keyboard.press('Escape')
        await button('Export').click()
        if (selectedName === 'SVG') {
            await button(selectedName).click()
        }

        const selected = button(selectedName)
        const next = button(nextName)
        const background = await color(selected)
        await selected.hover()
        assert.equal(await color(selected), background)
        await selected.press(navigation)
        assert.ok(await next.evaluate(node => node.matches(':focus-visible')))
        assert.equal(await selected.getAttribute('aria-pressed'), 'true')
        assert.equal(await next.getAttribute('aria-pressed'), 'false')
        assert.notEqual(await color(next), background)
        await page.keyboard.press('Escape')
    })
}

for (const {title, pattern} of cartesian({
    title: ['Stroke style', 'Stroke', 'Background', 'Stroke width', 'Edges', 'Opacity'],
    pattern: ['Dashed', 'Dotted'],
})) {
    test(`style headings never activate the controls they describe [${title}, ${pattern}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [350, 170], [520, 330])
        const inspector = page.locator('.gen-attribute')
        const stroke = inspector.getByRole('button', {name: pattern})
        const width = inspector.getByRole('button', {name: '4 px'})
        await stroke.click()
        await width.click()
        await inspector.getByText(title, {exact: true}).click()
        assert.equal(await stroke.getAttribute('aria-pressed'), 'true', title)
        assert.equal(await width.getAttribute('aria-pressed'), 'true', title)
        assert.ok(await page.getByRole('dialog', {name: 'Custom color'}).isHidden(), title)
        assert.ok(await inspector.locator('input:focus').isHidden(), title)
    })
}

for (const {width, option} of cartesian({width: [1280, 930], option: ['Elbow', 'Loopback']})) {
    test(`the Route heading leaves the arrow unchanged and its options match layer and zoom commands [${width}, ${option}]`, async t => {
        const page = await editor(t, null, {viewport: {width, height: 720}})
        await page.keyboard.press('a')
        await drag(page, [350, 170], [520, 330])
        const route = page.getByRole('combobox', {name: 'Route'})
        await route.click()
        await page.getByRole('option', {name: option}).click()
        await page.getByText('Route', {exact: true}).click()
        assert.equal(await route.getAttribute('aria-expanded'), 'false')
        assert.equal(await route.innerText(), option)

        const checkRows = async rows => {
            const first = await rows.first().boundingBox()
            const next = await rows.nth(1).boundingBox()
            assert.deepEqual([first.height, next.height, next.y - first.y - first.height], [32, 32, 2], String(rows))
            await page.keyboard.press('Escape')
        }

        await route.click()
        await checkRows(page.getByRole('option'))
        await page.locator('.canvas-objects button').press('Shift+F10')
        await checkRows(page.getByRole('menuitem'))
        await page.locator('[data-zoom-menu]').click()
        await checkRows(page.locator('#zoom-options button'))
    })
}

for (const {width, opacity} of cartesian({width: [1240, 701, 390, 320], opacity: [100, 0]})) {
    test(`the opacity value lines up with its heading and the slider stays inside the panel gutters [${width}, ${opacity}%]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [320, 160], [460, 230])
        await page.setViewportSize({width, height: 568})
        if (width <= 700 && await page.locator('.attr-container').isHidden()) {
            await page.getByRole('button', {name: 'Properties', exact: true}).click()
        }

        const slider = page.getByRole('slider', {name: 'Opacity'})
        if (opacity === 0) {
            await slider.press('Home')
        }

        assert.equal(await slider.getAttribute('aria-valuetext'), opacity + '%')
        const box = await slider.evaluate(input => {
            const bounds = input.getBoundingClientRect()
            const row = input.closest('.property-row')
            const heading = row.firstElementChild.getBoundingClientRect()
            const value = input.nextElementSibling.getBoundingClientRect()
            const groups = Array.from(row.parentElement.children, group => group.getBoundingClientRect())
            return {
                gaps: groups.slice(1).map((group, i) => group.top - groups[i].bottom),
                left: bounds.left - heading.left,
                right: bounds.right - value.right,
                baseline: value.bottom - heading.bottom,
                bottom: getComputedStyle(row).marginBottom,
            }
        })

        assert.deepEqual(box, {gaps: [12, 12, 12, 12, 12, 12], left: 0, right: 0, baseline: 0, bottom: '0px'}, String(width))
    })
}

for (const {height, name} of cartesian({height: [520, 420], name: ['Stroke color', 'Fill']})) {
    test(`scrolling the active color out of the inspector closes its picker [${height}, ${name}]`, async t => {
        const page = await editor(t)
        await page.setViewportSize({width: 780, height})
        await page.goto('https://editor.test/?demo=release')
        const panel = page.locator('.gen-attribute')
        const color = panel.getByRole('button', {name, exact: true})
        await color.click()
        const picker = page.getByRole('dialog', {name: 'Custom color'})
        await picker.waitFor()
        await panel.evaluate(node => node.scrollTop = node.scrollHeight)
        await picker.waitFor({state: 'hidden'})
        assert.equal(await color.getAttribute('aria-expanded'), 'false')
    })
}

for (const {colorScheme, width} of cartesian({colorScheme: ['light', 'dark'], width: [390, 320]})) {
    test(`the stroke picker fits beside compact properties or centers below the row on phones [${colorScheme}, ${width}]`, async t => {
        const page = await editor(t, null, {viewport: {width: 538, height: 674}})
        await page.keyboard.press('r')
        await page.getByRole('button', {name: 'Properties', exact: true}).click()
        const trigger = page.getByLabel('Stroke color')
        await trigger.click()
        const panel = await page.locator('.attr-container').boundingBox()
        const picker = page.locator('.color-picker')
        const side = await picker.boundingBox()
        assert.ok(side.x >= 8)
        assert.equal(panel.x - side.x - side.width, 8)
        await setTheme(page, colorScheme)
        const surface = node => {
            const {borderWidth, borderRadius, backgroundColor, boxShadow} = getComputedStyle(node)
            return {borderWidth, borderRadius, backgroundColor, boxShadow}
        }

        assert.deepEqual(await picker.evaluate(surface), await page.locator('.attr-container').evaluate(surface))

        await page.setViewportSize({width, height: 674})
        const checkBelow = async () => {
            await page.evaluate(() => new Promise(requestAnimationFrame))
            const below = await picker.boundingBox()
            const row = await trigger.boundingBox()
            assert.ok(below.y > row.y + row.height && below.y + below.height <= 666)
            assert.ok(Math.abs(below.x + below.width / 2 - width / 2) < 1)
            return below.height
        }

        const initial = await checkBelow()
        await picker.getByRole('button', {name: 'Red color'}).click()
        assert.ok(await checkBelow() > initial)
    })
}

for (const {colorScheme, family: [key, hex, rgb]} of cartesian({
    colorScheme: ['light', 'dark'],
    family: [['b', '#ffc9c9', 'rgb(255, 201, 201)'], ['s', '#a5d8ff', 'rgb(165, 216, 255)']],
})) {
    test(`keyboard focus preserves the paper shade in both themes [${colorScheme}, ${key}]`, async t => {
        const page = await editor(t)
        await page.getByRole('button', {name: 'Main menu'}).click()
        const paper = page.locator('#board-color')
        await paper.click()
        await setTheme(page, colorScheme)
        await page.keyboard.press(key)
        await page.keyboard.press('Shift+3')
        await page.keyboard.press('ArrowLeft')
        assert.equal(await paper.getAttribute('value'), hex)
        const shade = page.locator('.swatch:focus-visible')
        assert.equal(await shade.evaluate(node => getComputedStyle(node).backgroundColor), rgb)
        assert.notEqual(await shade.evaluate(node => getComputedStyle(node).outlineStyle), 'none')
    })
}

for (const {action: [role, name], paper: [key, hex]} of cartesian({
    action: [['link', 'Browse examples'], ['button', 'Open board']],
    paper: [[null, '#FFFFFF'], ['r', '#1E1E1E']],
})) {
    test(`the eyedropper reaches paper behind the welcome actions [${name}, ${hex}]`, async t => {
        const page = await editor(t)
        const action = page.locator('.welcome-actions').getByRole(role, {name, exact: true})
        const {x, y, width, height} = await action.boundingBox()
        await page.getByRole('button', {name: 'Main menu'}).click()
        await page.locator('#board-color').click()
        if (key) {
            await page.keyboard.press(key)
        }

        await page.keyboard.press('i')
        await page.mouse.move(x + width / 2, y + height / 2)
        assert.equal(await page.locator('.eye-dropper-preview:popover-open').textContent(), hex)
        await page.mouse.click(x + width / 2, y + height / 2)
        assert.ok(await action.isVisible())
        assert.ok(await page.getByLabel('Hex color').isVisible())
    })
}

for (const {fill: [name, hex], text} of cartesian({
    fill: [['Sky', '#a5d8ff'], ['Rose', '#ffc9c9']],
    text: ['AB', 'Longer label'],
})) {
    test(`the eyedropper samples the fill inside an active label without ending the edit [${name}, ${text}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await page.getByRole('button', {name: 'Fill ' + name}).click()
        await drag(page, [315, 165], [515, 315])
        await page.mouse.dblclick(415, 240)
        await page.keyboard.type(text)
        const label = page.getByRole('textbox', {name: 'Shape label'})
        const {x, y, height} = await label.boundingBox()
        const color = page.getByLabel('Text color')
        await color.click()
        await page.keyboard.press('i')
        await page.mouse.move(x + 8, y + height / 2)
        assert.equal(await page.locator('.eye-dropper-preview:popover-open').textContent(), hex.toUpperCase())
        await page.mouse.click(x + 8, y + height / 2)
        assert.equal(await color.getAttribute('value'), hex)
        assert.equal(await label.innerText(), text)
    })
}

for (const {device: [width, height, hasTouch], cancel} of cartesian({
    device: [[568, 320, true], [844, 390, true], [600, 720, false]],
    cancel: ['button', 'Escape'],
})) {
    test(`Cancel picking via ${cancel} restores view controls at ${width} × ${height}, touch=${hasTouch}`, async t => {
        const page = await editor(t, null, {viewport: {width, height}, hasTouch, isMobile: hasTouch})
        await page.getByRole('button', {name: 'Main menu'}).click()
        await page.locator('#board-color').click()
        await page.keyboard.press('i')
        const controls = page.locator('.view-controls')
        assert.ok(await controls.isHidden())
        if (cancel === 'button') {
            await page.getByRole('button', {name: 'Cancel picking'}).click()
        } else {
            await page.keyboard.press('Escape')
        }

        assert.ok(await controls.isVisible())
    })
}
