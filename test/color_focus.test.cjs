const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, setZoom} = require('../test-support/editor.cjs')

for (const {custom, preset} of cartesian({custom: ['#123456', '#000001'], preset: ['#1971c2', '#e03131']})) {
    test(`committing a custom or preset HEX keeps keyboard focus on the same stroke button [${custom}, ${preset}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [310, 150], [490, 240])
        const trigger = page.getByLabel('Stroke color')
        const original = await trigger.elementHandle()
        const hex = page.getByLabel('Hex color')
        await trigger.press('Enter')
        for (const color of [custom, preset]) {
            await hex.fill(color)
            await hex.press('Enter')
            assert.equal(await trigger.getAttribute('value'), color)
            assert.ok(await original.evaluate(button => button === document.activeElement))
            await page.keyboard.press('Enter')
            assert.ok(await hex.isVisible())
            assert.ok(await page.locator('#id-text').isHidden())
        }
    })
}

for (const {hexCode, caret} of cartesian({
    hexCode: ['#abcdef', '#00ff01'],
    caret: [{left: 1, text: 'A!B'}, {left: 2, text: '!AB'}],
})) {
    test(`Escape after committing a custom text color returns to the saved caret [${hexCode}, left ${caret.left}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('t')
        await page.mouse.click(520, 250)
        await page.keyboard.type('AB')
        for (let step = 0; step < caret.left; step++) {
            await page.keyboard.press('ArrowLeft')
        }

        const color = page.getByLabel('Text color')
        await color.click()
        const hex = page.getByLabel('Hex color')
        await hex.fill(hexCode)
        await hex.press('Enter')
        assert.ok(await color.evaluate(button => button === document.activeElement))
        await page.keyboard.press('Escape')
        assert.ok(await page.locator('#id-text:focus').isVisible())
        await page.keyboard.type('!')
        await page.keyboard.press('Escape')
        assert.equal(await page.locator('.canvas-objects button').textContent(), caret.text)
        assert.equal(await color.getAttribute('value'), hexCode)
    })
}

for (const {height, lines} of cartesian({height: [400, 360], lines: [8, 10]})) {
    test(`multiline text can grow into and shrink out of the editing hint at 150% zoom [${height}px, ${lines} lines]`, async t => {
        const page = await editor(t)
        await page.setViewportSize({width: 1280, height})
        await setZoom(page, 150)
        await page.keyboard.press('t')
        await page.mouse.click(530, 86)
        const input = page.locator('#id-text')
        const hint = page.locator('#text-edit-hint')
        assert.ok(await hint.isVisible())
        await input.fill(Array(lines).fill('Editing this line').join('\n'))
        await input.press('End')
        assert.ok(await hint.isHidden())
        await input.fill('Editing this line')
        assert.ok(await hint.isVisible())
    })
}

for (const {swatch, areas} of cartesian({
    swatch: ['Red', 'Yellow'],
    areas: [['Canvas', 'Selection'], ['Selection', 'Canvas']],
})) {
    test(`forced colors distinguish the selected swatch and export area without hover or focus [${swatch}, ${areas.join(' to ')}]`, async t => {
        const page = await editor(t)
        await page.emulateMedia({forcedColors: 'active'})
        await page.keyboard.press('r')
        await drag(page, [340, 150], [460, 230])
        const snapshot = async (group, name) => {
            const button = group.getByRole('button', {name, exact: true})
            await button.click()
            await button.blur()
            await page.mouse.move(0, 0)
            assert.equal(await button.getAttribute('aria-pressed'), 'true')
            return group.screenshot()
        }

        const inks = page.locator('.ink-palette').first()
        const firstInk = await snapshot(inks, swatch)
        assert.ok(!firstInk.equals(await snapshot(inks, 'Blue')))
        await page.getByRole('button', {name: 'Export', exact: true}).click()
        const area = page.getByRole('group', {name: 'Area'})
        const firstArea = await snapshot(area, areas[0])
        assert.ok(!firstArea.equals(await snapshot(area, areas[1])))
    })
}

for (const {colorScheme, pair} of cartesian({
    colorScheme: ['light', 'dark'],
    pair: [['Solid', 'Dashed'], ['Dashed', 'Dotted']],
})) {
    test(`keyboard focus moves visibly between mixed stroke styles [${colorScheme}, ${pair.join(' to ')}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [340, 150], [460, 230])
        const [first, second] = pair
        if (first !== 'Solid') {
            await page.getByTitle(first).click()
        }

        await page.keyboard.press('o')
        await drag(page, [550, 150], [670, 230])
        await page.getByTitle(second).click()
        await page.locator('.canvas-objects button').last().press('Shift+Space')
        await page.mouse.move(0, 0)
        const styles = page.getByRole('group', {name: 'Stroke style'})
        await page.emulateMedia({colorScheme})
        await page.locator('html[data-theme=' + colorScheme + ']').waitFor({state: 'attached'})
        await page.getByTitle(first).press('Tab')
        const focused = styles.locator('[aria-pressed=mixed]:focus-visible')
        assert.equal(await focused.getAttribute('title'), second)
        const forward = await styles.screenshot()
        await page.keyboard.press('Shift+Tab')
        assert.equal(await focused.getAttribute('title'), first)
        assert.ok(!forward.equals(await styles.screenshot()), colorScheme)
    })
}

for (const {family, slot} of cartesian({
    family: [
        {key: 'c', base: '#f08c00', shade: '#ffd43b', rgb: 'rgb(255, 212, 59)'},
        {key: 'v', base: '#e8590c', shade: '#ffa94d', rgb: 'rgb(255, 169, 77)'},
    ],
    slot: [0, 4],
})) {
    test(`palette keys, shades and pinned top picks keep stroke and fill independent [${family.key}, slot ${slot}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [350, 180], [490, 260])
        const stroke = page.getByLabel('Stroke color')
        await stroke.click()
        const picker = page.getByRole('dialog', {name: 'Custom color'})
        assert.equal(await picker.getByRole('group', {name: 'Colors'}).getByRole('button').count(), 15)
        await page.keyboard.press(family.key)
        assert.equal(await stroke.getAttribute('value'), family.base)
        await page.keyboard.press('Shift+3')
        assert.equal(await stroke.getAttribute('value'), family.shade)
        const shade = picker.getByRole('button', {name: 'Shade 3'})
        assert.equal(await shade.getAttribute('aria-pressed'), 'true')
        assert.equal(await shade.evaluate(node => getComputedStyle(node).backgroundColor), family.rgb)
        const pinned = page.locator('.ink-palette').first().getByRole('button').nth(slot)
        await shade.dragTo(pinned)
        await page.keyboard.press('Escape')
        assert.equal(await pinned.getAttribute('value'), family.shade)
        await page.reload()
        await page.locator('.canvas-objects button').press('Space')
        assert.equal(await pinned.getAttribute('value'), family.shade)
        const fill = page.getByRole('button', {name: 'Fill', exact: true})
        await fill.click()
        await page.keyboard.press('s')
        await page.keyboard.press('Shift+2')
        assert.equal(await fill.getAttribute('value'), '#a5d8ff')
        await page.keyboard.press('q')
        assert.equal(await fill.getAttribute('value'), 'none')
        assert.equal(await stroke.getAttribute('value'), family.shade)
    })
}

const fills = [
    {name: 'Sky', hex: '#a5d8ff', rgba: [165, 216, 255, 255]},
    {name: 'Rose', hex: '#ffc9c9', rgba: [255, 201, 201, 255]},
]

for (const {width, fill} of cartesian({width: [1280, 780], fill: fills})) {
    test(`the eyedropper is centered in its own cell and applies a sampled color [${width}px, ${fill.name}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await page.getByRole('button', {name: 'Fill ' + fill.name}).click()
        await drag(page, [105, 150], [230, 275])
        const stroke = page.getByLabel('Stroke color')
        await stroke.click()
        const dropper = page.getByRole('button', {name: 'Pick color from canvas'})
        await page.setViewportSize({width, height: 680})
        const spacing = await dropper.evaluate(async node => {
            await new Promise(requestAnimationFrame)
            const button = node.getBoundingClientRect()
            const icon = node.querySelector('svg').getBoundingClientRect()
            const input = node.closest('.hex-input').querySelector('input').getBoundingClientRect()
            return {
                overlap: input.right > button.left,
                horizontal: [icon.left - button.left, button.right - icon.right],
                vertical: [icon.top - button.top, button.bottom - icon.bottom],
            }
        })

        assert.deepEqual(spacing, {overlap: false, horizontal: [12, 12], vertical: [7, 7]})
        assert.equal(await page.locator('.color-picker > small').count(), 0)

        await page.setViewportSize({width: 1280, height: 720})
        await page.evaluate(() => new Promise(requestAnimationFrame))
        await dropper.click()
        const preview = page.locator('.eye-dropper-preview')
        for (const [x, color] of [[104, '#FFFFFF'], [105, '#1E1E1E'], [106, '#1E1E1E'], [107, fill.hex.toUpperCase()]]) {
            await page.mouse.move(x, 205)
            assert.equal(await preview.innerText(), color)
        }

        await page.mouse.click(165, 205)
        assert.equal(await stroke.getAttribute('value'), fill.hex)
        assert.equal(await dropper.getAttribute('aria-pressed'), 'false')
        assert.equal(await page.getByLabel('Hex color').inputValue(), fill.hex.slice(1))
    })
}

for (const {fill, shade} of cartesian({
    fill: fills,
    shade: [
        {start: 2, yellow: '#ffd43b', orange: '#ffa94d', red: '#ff8787'},
        {start: 4, yellow: '#f08c00', orange: '#e8590c', red: '#e03131'},
    ],
})) {
    test(`arrow navigation keeps the active shade and transparent stroke preserves the fill [${fill.name}, shade ${shade.start}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await page.getByRole('button', {name: 'Fill ' + fill.name}).click()
        await drag(page, [340, 150], [520, 310])
        const trigger = page.getByLabel('Stroke color')
        await trigger.click()
        await page.keyboard.press('c')
        await page.keyboard.press('Shift+' + shade.start)
        await page.keyboard.press('ArrowRight')
        assert.equal(await trigger.getAttribute('value'), shade.yellow)
        await page.keyboard.press('w')
        await page.keyboard.press('v')
        assert.equal(await trigger.getAttribute('value'), shade.orange)
        await page.keyboard.press('ArrowRight')
        assert.equal(await trigger.getAttribute('value'), shade.red)
        await page.keyboard.press('q')
        await page.keyboard.press('Escape')
        await page.reload()
        await page.locator('.canvas-objects button').press('Space')
        assert.equal(await trigger.getAttribute('value'), 'transparent')
        assert.equal(await page.getByRole('button', {name: 'Fill', exact: true}).getAttribute('value'), fill.hex)
    })
}

for (const {colorScheme, deviceScaleFactor} of cartesian({colorScheme: ['light', 'dark'], deviceScaleFactor: [2, 1]})) {
    test(`${colorScheme} eyedropper samples on right release and cancels without a history entry [${deviceScaleFactor}x]`, async t => {
        const page = await editor(t, null, {colorScheme, deviceScaleFactor})
        await setZoom(page, 150)
        await page.keyboard.press('r')
        await page.getByRole('button', {name: 'Fill Rose'}).click()
        await drag(page, [305, 180], [510, 300])
        const stroke = page.getByLabel('Stroke color')
        const dropper = page.locator('.dropper')
        await stroke.click()
        await page.keyboard.press('i')
        await page.mouse.move(405, 220)
        const preview = page.locator('.eye-dropper-preview')
        assert.equal(await preview.innerText(), '#FFC9C9')
        const center = await preview.locator('canvas').evaluate(node => {
            const point = Math.floor(node.width / 2)
            return [...node.getContext('2d').getImageData(point, point, 1, 1).data]
        })

        assert.deepEqual(center, [255, 201, 201, 255])
        await page.mouse.move(1276, 716)
        const box = await preview.boundingBox()
        assert.ok(box.x + box.width < 1276 && box.y + box.height < 716)
        await page.keyboard.press('Escape')
        assert.ok(await preview.isHidden())
        assert.ok(await dropper.isVisible())
        await dropper.click()
        await dropper.click()
        assert.equal(await page.locator('.eye-dropper').count(), 0)
        await dropper.click()
        await page.mouse.move(200, 200)
        await page.mouse.down({button: 'right'})
        await page.mouse.move(405, 220)
        assert.equal(await stroke.getAttribute('value'), '#1e1e1e')
        await page.mouse.up({button: 'right'})
        assert.equal(await stroke.getAttribute('value'), '#ffc9c9')
        assert.equal(await page.locator('.layer-menu').count(), 0)
        await dropper.click()
        await page.mouse.move(190, 310)
        await page.mouse.down()
        await page.mouse.move(150, 230)
        await page.evaluate(() => window.dispatchEvent(new Event('blur')))
        await page.mouse.up()
        assert.ok(await preview.isHidden())
        assert.equal(await stroke.getAttribute('value'), '#ffc9c9')
        await page.keyboard.press('Escape')
        await page.keyboard.press('Control+z')
        await page.mouse.click(405, 220)
        assert.equal(await stroke.getAttribute('value'), '#1e1e1e')
    })
}

for (const {interruption, button} of cartesian({interruption: ['blur', 'resize'], button: ['left', 'right']})) {
    test(`${interruption} during ${button}-button paper sampling discards the pending HEX without adding history`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [310, 150], [490, 240])
        await page.getByRole('button', {name: 'Main menu'}).click()
        const paper = page.locator('#board-color')
        await paper.click()
        await page.getByLabel('Hex color').fill('abcdef')
        await page.getByRole('button', {name: 'Pick color from canvas'}).click()
        await page.mouse.move(720, 350)
        await page.mouse.down({button})
        if (interruption === 'resize') {
            await page.setViewportSize({width: 1260, height: 712})
        } else {
            await page.evaluate(() => window.dispatchEvent(new Event('blur')))
        }

        await page.locator('.eye-dropper').waitFor({state: 'detached'})
        await page.mouse.up({button})
        assert.ok(await paper.isHidden())
        assert.equal(await paper.getAttribute('value'), '#ffffff')
        await page.keyboard.press('Control+z')
        assert.equal(await page.locator('.canvas-objects button').count(), 0)
    })
}

for (const {ink, cancel} of cartesian({
    ink: [{name: 'Blue', hex: '#1971c2'}, {name: 'Green', hex: '#2f9e44'}],
    cancel: ['i', 'Escape'],
})) {
    test(`sampling keeps focus on Cancel until the picker resumes keyboard navigation [${ink.name}, ${cancel}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await page.getByRole('button', {name: ink.name, exact: true}).click()
        await drag(page, [310, 150], [490, 240])
        const stroke = page.getByLabel('Stroke color')
        await stroke.click()
        await page.keyboard.press('i')
        for (const key of ['Shift+Tab', 'Tab', 'c', 'ArrowRight', 'Shift+3']) {
            await page.keyboard.press(key)
            assert.ok(await page.locator('.dropper[aria-pressed=true]:focus').isVisible(), key)
        }

        await page.keyboard.press(cancel)
        await page.keyboard.press('Shift+Tab')
        assert.ok(await page.getByLabel('Hex color').evaluate(node => node === document.activeElement))
        await page.keyboard.press('Escape')
        assert.equal(await stroke.getAttribute('value'), ink.hex)
        await page.keyboard.press('Control+z')
        assert.equal(await page.locator('.canvas-objects button').count(), 0)
    })
}

const colorFields = [
    {name: 'Stroke color', initial: '#1e1e1e'},
    {name: 'Fill', initial: 'none'},
]

for (const {field, shortcut} of cartesian({field: colorFields, shortcut: ['c', 'ArrowRight']})) {
    test(`a hidden phone palette ignores color shortcuts while sampling [${field.name}, ${shortcut}]`, async t => {
        const page = await editor(t, null, {isMobile: true, hasTouch: true, viewport: {width: 390, height: 844}})
        await page.getByRole('button', {name: 'Rectangle', exact: true}).tap()
        await drag(page, [80, 200], [280, 380])
        await page.getByRole('button', {name: 'Properties', exact: true}).tap()
        const trigger = page.getByRole('button', {name: field.name, exact: true})
        await trigger.tap()
        await page.getByRole('button', {name: 'Pick color from canvas'}).tap()
        await page.keyboard.press(shortcut)
        assert.ok(await page.getByRole('button', {name: 'Cancel picking'}).isVisible())
        await page.keyboard.press('Escape')
        assert.ok(await page.getByLabel('Hex color').isVisible())
        assert.equal(await trigger.getAttribute('value'), field.initial)
    })
}

for (const {color, drop} of cartesian({
    color: ['#c82255', '#00adff'],
    drop: [{x: 720, y: 350}, {x: 940, y: 500}],
})) {
    test(`the paper picker samples an imported image in dark mode without closing the menu [${color}, ${drop.x}/${drop.y}]`, async t => {
        const page = await editor(t, null, {colorScheme: 'dark'})
        await page.locator('#id-canvas').evaluate(async (canvas, {color, drop}) => {
            const tile = new OffscreenCanvas(80, 60)
            const context = tile.getContext('2d')
            context.fillStyle = color
            context.fillRect(0, 0, 80, 60)
            const dataTransfer = new DataTransfer()
            dataTransfer.items.add(new File([await tile.convertToBlob()], 'tile.png', {type: 'image/png'}))
            canvas.dispatchEvent(new DragEvent('drop', {dataTransfer, clientX: drop.x, clientY: drop.y}))
        }, {color, drop})

        await page.locator('.canvas-objects button').waitFor()
        await page.getByRole('button', {name: 'Main menu'}).click()
        const paper = page.locator('#board-color')
        await paper.click()
        await page.getByRole('button', {name: 'Pick color from canvas'}).click()
        await page.mouse.click(drop.x + 5, drop.y + 5)
        assert.ok(await paper.isVisible())
        assert.equal(await paper.getAttribute('value'), color)
        assert.equal(await page.getByLabel('Hex color').inputValue(), color.slice(1))
    })
}

for (const {sample, button} of cartesian({sample: fills, button: ['left', 'right']})) {
    test(`drag preview changes the selected fill without feeding it back into the lens [${sample.name}, ${button}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await page.getByRole('button', {name: 'Fill ' + sample.name}).click()
        await drag(page, [325, 170], [530, 310])
        const fill = page.getByRole('button', {name: 'Fill', exact: true})
        const pixel = () => page.locator('#id-canvas').evaluate(async canvas => {
            await new Promise(requestAnimationFrame)
            return [...canvas.getContext('2d').getImageData(400, 240, 1, 1).data]
        })

        await fill.click()
        await page.keyboard.press('i')
        await page.mouse.move(140, 210)
        await page.mouse.down({button})
        await page.mouse.move(160, 210)
        assert.deepEqual(await pixel(), [255, 255, 255, 255])
        assert.equal(await fill.getAttribute('value'), sample.hex)
        await page.mouse.move(-20, 210)
        assert.ok(await page.locator('.eye-dropper-preview').isHidden())
        assert.deepEqual(await pixel(), sample.rgba)
        await page.mouse.move(400, 240)
        assert.equal(await page.locator('.eye-dropper-preview').innerText(), sample.hex.toUpperCase())
        await page.mouse.move(160, 210)
        await page.keyboard.press('Escape')
        await page.mouse.up({button})
        assert.deepEqual(await pixel(), sample.rgba)
        assert.ok(await page.getByLabel('Hex color').isVisible())
        await page.keyboard.press('Escape')
        await page.keyboard.press('Control+z')
        assert.equal(await page.locator('.canvas-objects button').count(), 0)
    })
}

for (const {field, shape} of cartesian({
    field: colorFields,
    shape: [{key: 'r', name: 'Rectangle'}, {key: 'o', name: 'Ellipse'}],
})) {
    test(`clicking picker labels keeps Delete and Escape inside the popup [${field.name}, ${shape.name}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press(shape.key)
        await drag(page, [310, 150], [490, 240])
        await page.getByRole('button', {name: field.name, exact: true}).click()
        const picker = page.getByRole('dialog', {name: 'Custom color'})
        for (const label of ['Shades', 'No shades for this color', '#']) {
            await picker.getByText(label, {exact: true}).click()
            await page.keyboard.press('Delete')
            assert.ok(await picker.isVisible())
        }

        await page.keyboard.press('Escape')
        assert.ok(await picker.isHidden())
        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').textContent(), shape.name)
    })
}

for (const {field, button} of cartesian({field: colorFields, button: ['left', 'right']})) {
    test(`losing capture while sampling cancels the preview and releases the canvas [${field.name}, ${button}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [310, 150], [490, 240])
        const trigger = page.getByRole('button', {name: field.name, exact: true})
        await trigger.click()
        await page.keyboard.press('i')
        await page.mouse.move(330, 250)
        await page.mouse.down({button})
        const surface = page.locator('.eye-dropper')
        await page.mouse.move(340, 250)
        await surface.evaluate(node => node.releasePointerCapture(1))
        await page.mouse.move(1100, 250)
        await page.mouse.up({button})
        assert.equal(await surface.count(), 0)
        assert.equal(await trigger.getAttribute('value'), field.initial)
    })
}

for (const {text, button} of cartesian({text: ['TESTING', 'M'], button: ['right', 'left']})) {
    test(`text previews the sampled color before release and the picker permits undo [${text}, ${button}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('t')
        await page.mouse.click(450, 260)
        await page.keyboard.type(text)
        await page.keyboard.press('Escape')
        const ink = () => page.locator('#id-canvas').evaluate(async canvas => {
            await new Promise(requestAnimationFrame)
            const pixels = canvas.getContext('2d').getImageData(453, 247, 68, 27).data
            return pixels.some((value, index) => index % 4 === 3 && value && pixels[index - 1] < 80)
        })

        assert.ok(await ink())
        await page.getByLabel('Text color').click()
        await page.keyboard.press('i')
        await page.mouse.move(300, 350)
        await page.mouse.down({button})
        await page.mouse.move(310, 350)
        assert.equal(await ink(), false)
        await page.mouse.up({button})
        assert.equal(await ink(), false)
        await page.keyboard.press('Control+z')
        assert.ok(await ink())
    })
}

for (const {theme, outcome} of cartesian({
    theme: ['light', 'dark'],
    outcome: ['release', 'Escape', 'blur', 'resize'],
})) {
    test(`${theme} right-button sampling ignores one delayed context menu after ${outcome}`, async t => {
        const page = await editor(t, null, {colorScheme: theme})
        await page.keyboard.press('r')
        await drag(page, [300, 180], [500, 300])
        await page.getByLabel('Stroke color').click()
        await page.keyboard.press('i')
        await page.mouse.move(400, 240)
        await page.mouse.down({button: 'right'})
        if (outcome === 'release') {
            await page.mouse.up({button: 'right'})
        } else if (outcome === 'Escape') {
            await page.keyboard.press('Escape')
        } else if (outcome === 'blur') {
            await page.evaluate(() => window.dispatchEvent(new Event('blur')))
        } else if (outcome === 'resize') {
            await page.setViewportSize({width: 1260, height: 712})
        }

        await page.locator('.eye-dropper').waitFor({state: 'detached'})
        if (outcome !== 'release') {
            await page.mouse.up({button: 'right'})
        }

        const canvas = page.locator('#id-canvas')
        const menu = page.locator('.layer-menu')
        const nativeMenu = await canvas.evaluate(node => node.dispatchEvent(new MouseEvent('contextmenu', {
            bubbles: true,
            cancelable: true,
            clientX: 400,
            clientY: 240,
            button: 2,
        })))

        assert.equal(nativeMenu, false)
        assert.equal(await menu.count(), 0)
        await page.keyboard.press('Escape')
        await page.mouse.click(400, 240, {button: 'right'})
        await menu.waitFor()
    })
}

for (const {target, deviceScaleFactor} of cartesian({
    target: ['new text', 'existing text', 'shape label'],
    deviceScaleFactor: [1, 2],
})) {
    test(`the eyedropper samples the current editing overlay [${target}, ${deviceScaleFactor}x]`, async t => {
        const page = await editor(t, null, {deviceScaleFactor})
        if (target === 'shape label') {
            await page.keyboard.press('r')
            await drag(page, [260, 180], [480, 320])
            await page.mouse.dblclick(370, 250)
        } else {
            await page.keyboard.press('t')
            await page.mouse.click(350, 250)
            if (target === 'existing text') {
                await page.keyboard.type('A')
                await page.keyboard.press('Escape')
                await page.mouse.dblclick(355, 250)
            }
        }

        const input = page.locator('#id-text')
        await input.fill('████')
        const box = await input.boundingBox()
        const x = Math.round(box.x + box.width / 2 + 5)
        const y = Math.round(box.y + box.height / 2)
        await page.getByLabel('Text color').click()
        await page.keyboard.press('i')
        await page.mouse.move(x, y)
        assert.equal(await page.locator('.eye-dropper-preview').innerText(), '#1E1E1E')
        await page.mouse.click(x, y)
        assert.equal(await input.evaluate(node => getComputedStyle(node).color), 'rgb(30, 30, 30)')
        await page.keyboard.press('Escape')
        await page.keyboard.press('Escape')
        assert.ok(await page.locator('#id-text:focus').isVisible())
        assert.equal(await input.innerText(), '████')
    })
}

for (const {bound, prefix} of cartesian({
    bound: [false, true],
    prefix: ['A\t', 'A\tM\tM\t'],
})) {
    test(`the eyedropper follows the editor's tab stops [bound=${bound}, prefix=${prefix}]`, async t => {
        const page = await editor(t)
        if (bound) {
            await page.keyboard.press('r')
            await drag(page, [220, 180], [500, 320])
            await page.keyboard.press('Enter')
        } else {
            await page.keyboard.press('t')
            await page.mouse.click(250, 250)
        }

        const input = page.locator('#id-text')
        await page.keyboard.insertText(prefix + '████')
        await input.press('End')
        const {x, y} = await input.evaluate(node => {
            const range = document.createRange()
            range.setStart(node.firstChild, node.textContent.indexOf('█'))
            range.setEnd(node.firstChild, node.textContent.length)
            const rect = range.getBoundingClientRect()
            return {x: Math.ceil(rect.left), y: Math.round(rect.top + rect.height / 2)}
        })

        await page.getByLabel('Text color').click()
        await page.keyboard.press('i')
        await page.mouse.move(x, y)
        assert.equal(await page.locator('.eye-dropper-preview').innerText(), '#1E1E1E')
        await page.mouse.click(x, y)
        assert.equal(await input.evaluate(node => getComputedStyle(node).color), 'rgb(30, 30, 30)')
    })
}

for (const {content, button, held} of cartesian({
    content: [{type: 'text/plain', hex: '#1e1e1e'}, {type: 'image/png', hex: '#c82255'}],
    button: ['left', 'right'],
    held: [true, false],
})) {
    test(`the eyedropper refreshes after a delayed paste [${content.type}, ${button}, held=${held}]`, async t => {
        const page = await editor(t, () => {
            navigator.clipboard.read = () => new Promise(resolve => {
                window.finishPaste = type => resolve([{
                    types: [type],
                    getType() {
                        if (type === 'text/plain') {
                            return new Blob(['████'])
                        }

                        const tile = new OffscreenCanvas(80, 60)
                        const context = tile.getContext('2d')
                        context.fillStyle = '#c82255'
                        context.fillRect(0, 0, 80, 60)
                        return tile.convertToBlob()
                    },
                }])
            })
        })

        await page.keyboard.press('r')
        await drag(page, [120, 200], [275, 305])
        await page.mouse.click(400, 350, {button: 'right'})
        await page.getByRole('menuitem', {name: 'Paste', exact: true}).click()
        await page.mouse.click(180, 200)
        const stroke = page.getByLabel('Stroke color')
        await stroke.click()
        await page.keyboard.press('i')
        const lens = page.locator('.eye-dropper-preview')
        await page.mouse.move(410, 360)
        if (held) {
            await page.mouse.down({button})
        }

        assert.equal(await lens.innerText(), '#FFFFFF')
        await page.evaluate(type => window.finishPaste(type), content.type)
        await page.locator('.canvas-objects button').nth(1).waitFor()
        await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
        await lens.getByText(content.hex.toUpperCase(), {exact: true}).waitFor()
        assert.equal(await lens.innerText(), content.hex.toUpperCase())
        if (held) {
            await page.mouse.up({button})
        } else {
            await page.mouse.move(412, 360)
            assert.equal(await lens.innerText(), content.hex.toUpperCase())
            await page.mouse.click(410, 360, {button})
        }

        assert.equal(await stroke.getAttribute('value'), content.hex)
    })
}
