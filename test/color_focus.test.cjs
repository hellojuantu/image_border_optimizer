const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, setZoom} = require('../test-support/editor.cjs')

test('committing a custom or preset HEX keeps keyboard focus on the same stroke button', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [310, 150], [490, 240])
    const trigger = page.getByLabel('Stroke color')
    const original = await trigger.elementHandle()
    const hex = page.getByLabel('Hex color')
    await trigger.press('Enter')
    for (const color of ['#123456', '#1971c2']) {
        await hex.fill(color)
        await hex.press('Enter')
        assert.equal(await trigger.getAttribute('value'), color)
        assert.ok(await original.evaluate(button => button === document.activeElement))
        await page.keyboard.press('Enter')
        assert.ok(await hex.isVisible())
        assert.ok(await page.locator('#id-text').isHidden())
    }
})

test('Escape after committing a custom text color returns to the saved caret', async t => {
    const page = await editor(t)
    await page.keyboard.press('t')
    await page.mouse.click(520, 250)
    await page.keyboard.type('AB')
    await page.keyboard.press('ArrowLeft')
    const color = page.getByLabel('Text color')
    await color.click()
    const hex = page.getByLabel('Hex color')
    await hex.fill('#abcdef')
    await hex.press('Enter')
    assert.ok(await color.evaluate(button => button === document.activeElement))
    await page.keyboard.press('Escape')
    assert.ok(await page.locator('#id-text:focus').isVisible())
    await page.keyboard.type('!')
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('.canvas-objects button').textContent(), 'A!B')
    assert.equal(await color.getAttribute('value'), '#abcdef')
})

test('multiline text can grow into and shrink out of the editing hint at 150% zoom', async t => {
    const page = await editor(t)
    await page.setViewportSize({width: 1280, height: 400})
    await setZoom(page, 150)
    await page.keyboard.press('t')
    await page.mouse.click(530, 86)
    const input = page.locator('#id-text')
    const hint = page.locator('#text-edit-hint')
    assert.ok(await hint.isVisible())
    await input.fill(Array(8).fill('Editing this line').join('\n'))
    await input.press('End')
    assert.ok(await hint.isHidden())
    await input.fill('Editing this line')
    assert.ok(await hint.isVisible())
})

test('forced colors distinguish the selected swatch and export area without hover or focus', async t => {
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
    const red = await snapshot(inks, 'Red')
    assert.ok(!red.equals(await snapshot(inks, 'Blue')))
    await page.getByRole('button', {name: 'Export', exact: true}).click()
    const area = page.getByRole('group', {name: 'Area'})
    const canvas = await snapshot(area, 'Canvas')
    assert.ok(!canvas.equals(await snapshot(area, 'Selection')))
})

test('keyboard focus moves visibly between mixed stroke styles', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [340, 150], [460, 230])
    await page.keyboard.press('o')
    await drag(page, [550, 150], [670, 230])
    await page.getByTitle('Dashed').click()
    await page.locator('.canvas-objects button').last().press('Shift+Space')
    await page.mouse.move(0, 0)
    const styles = page.getByRole('group', {name: 'Stroke style'})
    for (const colorScheme of ['light', 'dark']) {
        await page.emulateMedia({colorScheme})
        await page.locator('html[data-theme=' + colorScheme + ']').waitFor({state: 'attached'})
        await page.getByTitle('Solid').press('Tab')
        const focused = styles.locator('[aria-pressed=mixed]:focus-visible')
        assert.equal(await focused.getAttribute('title'), 'Dashed')
        const dashed = await styles.screenshot()
        await page.keyboard.press('Shift+Tab')
        assert.equal(await focused.getAttribute('title'), 'Solid')
        assert.ok(!dashed.equals(await styles.screenshot()), colorScheme)
    }
})

test('palette keys, shades and pinned top picks keep stroke and fill independent', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [350, 180], [490, 260])
    const stroke = page.getByLabel('Stroke color')
    await stroke.click()
    const picker = page.getByRole('dialog', {name: 'Custom color'})
    assert.equal(await picker.getByRole('group', {name: 'Colors'}).getByRole('button').count(), 15)
    await page.keyboard.press('c')
    assert.equal(await stroke.getAttribute('value'), '#f08c00')
    await page.keyboard.press('Shift+3')
    assert.equal(await stroke.getAttribute('value'), '#ffd43b')
    const shade = picker.getByRole('button', {name: 'Shade 3'})
    assert.equal(await shade.getAttribute('aria-pressed'), 'true')
    assert.equal(await shade.evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(255, 212, 59)')
    const first = page.locator('.ink-palette button').first()
    await shade.dragTo(first)
    await page.keyboard.press('Escape')
    assert.equal(await first.getAttribute('value'), '#ffd43b')
    await page.reload()
    await page.locator('.canvas-objects button').press('Space')
    assert.equal(await first.getAttribute('value'), '#ffd43b')
    const fill = page.getByRole('button', {name: 'Fill', exact: true})
    await fill.click()
    await page.keyboard.press('s')
    await page.keyboard.press('Shift+2')
    assert.equal(await fill.getAttribute('value'), '#a5d8ff')
    await page.keyboard.press('q')
    assert.equal(await fill.getAttribute('value'), 'none')
    assert.equal(await stroke.getAttribute('value'), '#ffd43b')
})

test('the eyedropper is centered in its own cell and applies a sampled color', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await page.getByRole('button', {name: 'Fill Sky'}).click()
    await drag(page, [105, 150], [230, 275])
    const stroke = page.getByLabel('Stroke color')
    await stroke.click()
    const dropper = page.getByRole('button', {name: 'Pick color from canvas'})
    for (const width of [1280, 780]) {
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
    }

    await page.setViewportSize({width: 1280, height: 720})
    await page.evaluate(() => new Promise(requestAnimationFrame))
    await dropper.click()
    const preview = page.locator('.eye-dropper-preview')
    for (const [x, color] of [[104, '#FFFFFF'], [105, '#1E1E1E'], [106, '#1E1E1E'], [107, '#A5D8FF']]) {
        await page.mouse.move(x, 205)
        assert.equal(await preview.innerText(), color)
    }

    await page.mouse.click(165, 205)
    assert.equal(await stroke.getAttribute('value'), '#a5d8ff')
    assert.equal(await dropper.getAttribute('aria-pressed'), 'false')
    assert.equal(await page.getByLabel('Hex color').inputValue(), 'a5d8ff')
})

test('arrow navigation keeps the active shade and transparent stroke preserves the fill', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await page.getByRole('button', {name: 'Fill Sky'}).click()
    await drag(page, [340, 150], [520, 310])
    const trigger = page.getByLabel('Stroke color')
    await trigger.click()
    await page.keyboard.press('c')
    await page.keyboard.press('Shift+2')
    await page.keyboard.press('ArrowRight')
    assert.equal(await trigger.getAttribute('value'), '#ffd43b')
    await page.keyboard.press('w')
    await page.keyboard.press('v')
    assert.equal(await trigger.getAttribute('value'), '#ffa94d')
    await page.keyboard.press('ArrowRight')
    assert.equal(await trigger.getAttribute('value'), '#ff8787')
    await page.keyboard.press('q')
    await page.keyboard.press('Escape')
    await page.reload()
    await page.locator('.canvas-objects button').press('Space')
    assert.equal(await trigger.getAttribute('value'), 'transparent')
    assert.equal(await page.getByRole('button', {name: 'Fill', exact: true}).getAttribute('value'), '#a5d8ff')
})

for (const colorScheme of ['light', 'dark']) {
    test(colorScheme + ' eyedropper samples on right release and cancels without a history entry', async t => {
        const page = await editor(t, null, {colorScheme, deviceScaleFactor: 2})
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

test('sampling keeps focus on Cancel until the picker resumes keyboard navigation', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await page.getByRole('button', {name: 'Blue', exact: true}).click()
    await drag(page, [310, 150], [490, 240])
    const stroke = page.getByLabel('Stroke color')
    await stroke.click()
    await page.keyboard.press('i')
    for (const key of ['Shift+Tab', 'Tab', 'c', 'ArrowRight', 'Shift+3']) {
        await page.keyboard.press(key)
        assert.ok(await page.locator('.dropper[aria-pressed=true]:focus').isVisible(), key)
    }

    await page.keyboard.press('i')
    await page.keyboard.press('Shift+Tab')
    assert.ok(await page.getByLabel('Hex color').evaluate(node => node === document.activeElement))
    await page.keyboard.press('Escape')
    assert.equal(await stroke.getAttribute('value'), '#1971c2')
    await page.keyboard.press('Control+z')
    assert.equal(await page.locator('.canvas-objects button').count(), 0)
})

test('a hidden phone palette ignores color shortcuts while sampling', async t => {
    const page = await editor(t, null, {isMobile: true, hasTouch: true, viewport: {width: 390, height: 844}})
    await page.getByRole('button', {name: 'Rectangle', exact: true}).tap()
    await drag(page, [80, 200], [280, 380])
    await page.getByRole('button', {name: 'Properties', exact: true}).tap()
    const stroke = page.getByLabel('Stroke color')
    await stroke.tap()
    await page.getByRole('button', {name: 'Pick color from canvas'}).tap()
    await page.keyboard.press('c')
    assert.ok(await page.getByRole('button', {name: 'Cancel picking'}).isVisible())
    await page.keyboard.press('Escape')
    assert.ok(await page.getByLabel('Hex color').isVisible())
    assert.equal(await stroke.getAttribute('value'), '#1e1e1e')
})

test('the paper picker samples an imported image in dark mode without closing the menu', async t => {
    const page = await editor(t, null, {colorScheme: 'dark'})
    await page.locator('#id-canvas').evaluate(async canvas => {
        const tile = new OffscreenCanvas(80, 60)
        const context = tile.getContext('2d')
        context.fillStyle = '#c82255'
        context.fillRect(0, 0, 80, 60)
        const dataTransfer = new DataTransfer()
        dataTransfer.items.add(new File([await tile.convertToBlob()], 'tile.png', {type: 'image/png'}))
        canvas.dispatchEvent(new DragEvent('drop', {dataTransfer, clientX: 720, clientY: 350}))
    })

    await page.locator('.canvas-objects button').waitFor()
    await page.getByRole('button', {name: 'Main menu'}).click()
    const paper = page.locator('#board-color')
    await paper.click()
    await page.getByRole('button', {name: 'Pick color from canvas'}).click()
    await page.mouse.click(725, 355)
    assert.ok(await paper.isVisible())
    assert.equal(await paper.getAttribute('value'), '#c82255')
    assert.equal(await page.getByLabel('Hex color').inputValue(), 'c82255')
})

test('drag preview changes the selected fill without feeding it back into the lens', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await page.getByRole('button', {name: 'Fill Sky'}).click()
    await drag(page, [325, 170], [530, 310])
    const fill = page.getByRole('button', {name: 'Fill', exact: true})
    const pixel = () => page.locator('#id-canvas').evaluate(async canvas => {
        await new Promise(requestAnimationFrame)
        return [...canvas.getContext('2d').getImageData(400, 240, 1, 1).data]
    })

    await fill.click()
    await page.keyboard.press('i')
    await page.mouse.move(140, 210)
    await page.mouse.down()
    await page.mouse.move(160, 210)
    assert.deepEqual(await pixel(), [255, 255, 255, 255])
    assert.equal(await fill.getAttribute('value'), '#a5d8ff')
    await page.mouse.move(-20, 210)
    assert.ok(await page.locator('.eye-dropper-preview').isHidden())
    assert.deepEqual(await pixel(), [165, 216, 255, 255])
    await page.mouse.move(400, 240)
    assert.equal(await page.locator('.eye-dropper-preview').innerText(), '#A5D8FF')
    await page.mouse.move(160, 210)
    await page.keyboard.press('Escape')
    await page.mouse.up()
    assert.deepEqual(await pixel(), [165, 216, 255, 255])
    assert.ok(await page.getByLabel('Hex color').isVisible())
    await page.keyboard.press('Escape')
    await page.keyboard.press('Control+z')
    assert.equal(await page.locator('.canvas-objects button').count(), 0)
})

test('clicking picker labels keeps Delete and Escape inside the popup', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [310, 150], [490, 240])
    await page.getByLabel('Stroke color').click()
    const picker = page.getByRole('dialog', {name: 'Custom color'})
    for (const label of ['Shades', 'No shades for this color', '#']) {
        await picker.getByText(label, {exact: true}).click()
        await page.keyboard.press('Delete')
        assert.ok(await picker.isVisible())
    }

    await page.keyboard.press('Escape')
    assert.ok(await picker.isHidden())
    assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').textContent(), 'Rectangle')
})

test('losing capture while sampling cancels the preview and releases the canvas', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [310, 150], [490, 240])
    const trigger = page.getByLabel('Stroke color')
    await trigger.click()
    await page.keyboard.press('i')
    await page.mouse.move(330, 250)
    await page.mouse.down()
    const surface = page.locator('.eye-dropper')
    await page.mouse.move(340, 250)
    await surface.evaluate(node => node.releasePointerCapture(1))
    await page.mouse.move(1100, 250)
    await page.mouse.up()
    assert.equal(await surface.count(), 0)
    assert.equal(await trigger.getAttribute('value'), '#1e1e1e')
})

test('text previews the sampled color before release and the picker permits undo', async t => {
    const page = await editor(t)
    await page.keyboard.press('t')
    await page.mouse.click(450, 260)
    await page.keyboard.type('TESTING')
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
    await page.mouse.down({button: 'right'})
    await page.mouse.move(310, 350)
    assert.equal(await ink(), false)
    await page.mouse.up({button: 'right'})
    assert.equal(await ink(), false)
    await page.keyboard.press('Control+z')
    assert.ok(await ink())
})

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
