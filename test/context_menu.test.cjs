const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {setWidth, boardPanel, editor, confirmOpenBoard, openEmptyBoard, drag} = require('../test-support/editor.cjs')

async function draw(page, tool, from, to) {
    await page.locator('.tools').getByTitle(tool, {exact: true}).click()
    await drag(page, from, to)
}

const action = (page, name) => page.getByRole('menuitem', {name, exact: true})

for (const {overlay, hit} of cartesian({
    overlay: ['Ellipse', 'Diamond'],
    hit: [{x: 320, y: 200}, {x: 360, y: 140}],
})) {
    test(`right-click selects the hit layer without promotion and Escape only dismisses the menu [${overlay}, ${hit.x},${hit.y}]`, async t => {
        const page = await editor(t)
        await draw(page, 'Rectangle', [320, 140], [500, 260])
        await draw(page, overlay, [400, 160], [580, 280])
        const canvas = page.locator('#id-canvas')
        const rows = page.locator('.canvas-objects button')
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        const click = () => canvas.click({button: 'right', position: hit})
        await click()
        assert.deepEqual(await rows.allInnerTexts(), [overlay, 'Rectangle'])
        assert.deepEqual(await selected.allInnerTexts(), ['Rectangle'])
        await action(page, 'Send backward').click()
        assert.deepEqual(await rows.allInnerTexts(), [overlay, 'Rectangle'])
        await click()
        await page.keyboard.press('Escape')
        assert.equal(await page.getByRole('menu').count(), 0)
        assert.deepEqual(await selected.allInnerTexts(), ['Rectangle'])
        await click()
        await action(page, 'Bring forward').click()
        assert.deepEqual(await rows.allInnerTexts(), ['Rectangle', overlay])
        await click()
        await action(page, 'Delete').click()
        await rows.nth(1).waitFor({state: 'detached'})
        assert.deepEqual(await rows.allInnerTexts(), [overlay])
        await page.keyboard.press('Control+z')
        assert.deepEqual(await rows.allInnerTexts(), ['Rectangle', overlay])
    })
}

for (const {menuKey, member} of cartesian({
    menuKey: ['Shift+F10', 'ContextMenu'],
    member: ['Rectangle', 'Diamond'],
})) {
    test(`keyboard object menus keep multi-selection and move groups together [${menuKey}, ${member}]`, async t => {
        const page = await editor(t)
        await draw(page, 'Rectangle', [320, 140], [380, 220])
        await draw(page, 'Diamond', [420, 140], [480, 220])
        await draw(page, 'Ellipse', [520, 140], [580, 220])
        const rows = page.locator('.canvas-objects button')
        await rows.last().press('Space')
        await rows.nth(1).press('Shift+Space')
        await rows.filter({hasText: member}).press(menuKey)
        await action(page, 'Group').click()
        await page.locator('#id-canvas').click({button: 'right', position: {x: 360, y: 160}})
        await action(page, 'Bring forward').click()
        assert.deepEqual(await rows.allInnerTexts(), ['Diamond', 'Rectangle', 'Ellipse'])
        await rows.nth(1).press(menuKey)
        await action(page, 'Bring to front').click()
        assert.deepEqual(await rows.allInnerTexts(), ['Diamond', 'Rectangle', 'Ellipse'])
        await rows.nth(1).press(menuKey)
        await action(page, 'Ungroup').click()
        await rows.first().press('Space')
        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 1)
        await rows.first().press(menuKey)
        await action(page, 'Duplicate').waitFor()
        await page.keyboard.press('ArrowUp')
        assert.ok(await action(page, 'Delete').evaluate(button => button === document.activeElement))
        await page.keyboard.press('Home')
        await page.keyboard.press('Enter')
        assert.deepEqual(await rows.allInnerTexts(), ['Diamond', 'Diamond', 'Rectangle', 'Ellipse'])
    })
}

for (const {viewport, right} of cartesian({
    viewport: [{width: 1280, height: 720}, {width: 1440, height: 900}],
    right: [10, 320],
})) {
    test(`menus stay inside the window and leave native menus outside the canvas [${viewport.width}×${viewport.height}, right ${right}]`, async t => {
        const page = await editor(t, undefined, {viewport})
        const canvas = page.locator('#id-canvas')
        const {width, height} = await canvas.boundingBox()
        await draw(page, 'Rectangle', [width - right - 80, height - 110], [width - right, height - 10])
        await page.keyboard.press('Escape')
        await canvas.click({button: 'right', position: {x: width - right, y: height - 20}})
        const menu = page.getByRole('menu')
        assert.equal(await menu.getAttribute('aria-label'), 'Layer actions')
        const box = await menu.boundingBox()
        assert.ok(box.x >= 0 && box.x + box.width <= page.viewportSize().width)
        assert.ok(box.y >= 0 && box.y + box.height <= page.viewportSize().height)
        await canvas.click({position: {x: 360, y: 180}})
        assert.equal(await menu.count(), 0)
        const native = element => element.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, clientX: 40, clientY: 130}))
        assert.equal(await canvas.evaluate(native), false)
        await page.getByRole('menu', {name: 'Canvas actions'}).waitFor()
        await page.locator('[data-zoom-menu]').click()
        await page.getByTitle('Zoom in').waitFor()
        assert.ok(await page.getByTitle('Zoom in').evaluate(native))
        assert.equal(await menu.count(), 0)
    })
}

for (const {horizontal, vertical} of cartesian({
    horizontal: [{start: 340, anchor: 420, end: 470}, {start: 420, anchor: 340, end: 290}],
    vertical: [{start: 160, anchor: 240, end: 280}, {start: 240, anchor: 160, end: 120}],
})) {
    test(`a handle can cross the opposite corner even if a frame lands exactly at zero size [${horizontal.start},${vertical.start}]`, async t => {
        const page = await editor(t)
        await draw(page, 'Rectangle', [340, 160], [420, 240])
        const box = await page.locator('#id-canvas').boundingBox()
        await page.mouse.move(box.x + horizontal.start, box.y + vertical.start)
        await page.mouse.down()
        await page.mouse.move(box.x + horizontal.anchor, box.y + vertical.anchor)
        await page.evaluate(async () => {
            await new Promise(requestAnimationFrame)
            await new Promise(requestAnimationFrame)
        })

        await page.mouse.move(box.x + horizontal.end, box.y + vertical.end)
        await page.mouse.up()
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Rectangle'])
        const {x, y, w, h} = (await boardPanel(page)).layers[0]
        assert.deepEqual([x, y, w, h], [Math.min(horizontal.anchor, horizontal.end), Math.min(vertical.anchor, vertical.end), 50, 40])
    })
}

for (const {menuKey, edited} of cartesian({
    menuKey: ['Shift+F10', 'ContextMenu'],
    edited: ['After', 'A'],
})) {
    test(`text commands use the edited value and a deleted draft stays deleted after reload [${menuKey}, ${edited}]`, async t => {
        const page = await editor(t)
        const row = page.locator('.canvas-objects button').first()
        const text = page.locator('#id-text')
        await page.keyboard.press('t')
        await page.locator('#id-canvas').click({position: {x: 380, y: 170}})
        await text.fill('Before')
        await page.keyboard.press('Escape')
        await page.keyboard.press('Enter')
        await text.fill(edited)
        await row.press(menuKey)
        await action(page, 'Duplicate').click()
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), [edited, edited])
        await page.locator('#id-canvas').press('Enter')
        await text.fill('Discard')
        await row.press(menuKey)
        await action(page, 'Delete').click()
        assert.equal(await text.count(), 0)
        await page.reload()
        await row.waitFor()
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), [edited])
        await row.press('Space')
        await page.keyboard.press('Enter')
        await text.fill('')
        await row.press(menuKey)
        assert.equal(await page.getByRole('menu').count(), 0)
        assert.equal(await row.count(), 0)
    })
}

for (const {gapX, move} of cartesian({
    gapX: [460, 415],
    move: [{dx: 40, dy: 40}, {dx: -30, dy: 20}],
})) {
    test(`a group moves and opens its menu from the gap between its members [${gapX}, Δ${move.dx},${move.dy}]`, async t => {
        const page = await editor(t)
        const canvas = page.locator('#id-canvas')
        const gap = {x: gapX, y: 180}
        const end = {x: gap.x + move.dx, y: gap.y + move.dy}
        await draw(page, 'Rectangle', [300, 140], [400, 240])
        await draw(page, 'Diamond', [530, 140], [630, 240])
        await page.keyboard.press('Control+a')
        await canvas.click({button: 'right', position: gap})
        await action(page, 'Group').click()
        await drag(page, [gap.x, gap.y], [end.x, end.y])
        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 2)
        await canvas.click({button: 'right', position: end})
        await action(page, 'Ungroup').click()
        const {layers} = await boardPanel(page)
        assert.deepEqual(layers.map(({x, y}) => [x, y]), [[530 + move.dx, 140 + move.dy], [300 + move.dx, 140 + move.dy]])
    })
}

for (const {tool, eraserKey} of cartesian({
    tool: [{key: 'r', name: 'Rectangle'}, {key: 'd', name: 'Diamond'}],
    eraserKey: ['e', '0'],
})) {
    test(`toggling Hand or Eraser and pressing Escape return to the previous drawing tool [${tool.name}, ${eraserKey}]`, async t => {
        const page = await editor(t)
        const active = () => page.locator('.gen-switch-drawer[aria-pressed=true]').getAttribute('title')
        await page.keyboard.press('p')
        await page.keyboard.press('h')
        await page.keyboard.press('h')
        assert.equal(await active(), 'Pen')
        await drag(page, [350, 160], [470, 160])
        await page.getByTitle('Eraser', {exact: true}).click()
        await page.locator('#id-canvas').click({position: {x: 410, y: 160}})
        await page.locator('.canvas-objects button').waitFor({state: 'detached'})
        await page.keyboard.press('Control+z')
        await page.keyboard.press('Escape')
        assert.equal(await active(), 'Pen')
        await page.keyboard.press('Escape')
        assert.equal(await active(), 'Select')
        await page.keyboard.press(tool.key)
        await page.keyboard.press(eraserKey)
        await page.getByTitle('Eraser', {exact: true}).click()
        assert.equal(await active(), tool.name)
    })
}

for (const {targetName, widths} of cartesian({
    targetName: ['Ellipse', 'Diamond'],
    widths: [[4, 1], [1, 4]],
})) {
    test(`style actions share the shortcut clipboard, skip disabled items and undo in one step [${targetName}, ${widths.join('→')}]`, async t => {
        const page = await editor(t)
        await draw(page, targetName, [320, 140], [440, 240])
        await draw(page, 'Rectangle', [560, 160], [730, 260])
        const rows = page.getByRole('group', {name: 'Canvas objects'})
        const source = rows.getByRole('button', {name: 'Rectangle', exact: true})
        const target = rows.getByRole('button', {name: targetName, exact: true})
        const width = page.locator('[aria-label="Line widths"] [aria-pressed=true]')
        await setWidth(page, widths[0])
        await source.press('Shift+F10')
        assert.ok(await action(page, 'Paste style').isDisabled())
        await page.keyboard.press('End')
        await page.keyboard.press('ArrowUp')
        await action(page, 'Copy style').and(page.locator(':focus')).waitFor()
        await page.keyboard.press('Enter')
        await source.and(page.locator(':focus')).waitFor()
        await target.press('Space')
        await page.keyboard.press('Control+Alt+v')
        assert.equal(await width.getAttribute('value'), String(widths[0]))
        await page.keyboard.press('Control+z')
        await target.press('Space')
        assert.equal(await width.getAttribute('value'), '2')
        await source.press('Space')
        await setWidth(page, widths[1])
        await source.focus()
        await page.keyboard.press('Control+Alt+c')
        await target.press('Shift+F10')
        await action(page, 'Paste style').click()
        assert.equal(await width.getAttribute('value'), String(widths[1]))
        await page.keyboard.press('Control+z')
        await target.press('Space')
        assert.equal(await width.getAttribute('value'), '2')
    })
}

for (const {locked, editable} of cartesian({
    locked: ['Ellipse', 'Diamond'],
    editable: ['Rectangle', 'Line'],
})) {
    test(`blank menu follows grid history and selects only editable layers [${locked} locked, ${editable} editable]`, async t => {
        const page = await editor(t)
        const canvas = page.locator('#id-canvas')
        const blank = () => canvas.click({button: 'right', position: {x: 360, y: 430}})
        await canvas.press('Shift+F10')
        assert.ok(await action(page, 'Select all').isDisabled())
        await action(page, 'Show grid').click()
        await page.getByRole('button', {name: 'Main menu'}).click()
        assert.equal(await page.getByRole('switch', {name: 'Grid'}).getAttribute('aria-checked'), 'true')
        await page.keyboard.press('Escape')
        await page.keyboard.press('Control+z')
        await blank()
        await action(page, 'Show grid').waitFor()
        await page.keyboard.press('Escape')
        await canvas.and(page.locator(':focus')).waitFor()
        await page.getByRole('button', {name: 'Main menu'}).click()
        assert.equal(await page.getByRole('switch', {name: 'Grid'}).getAttribute('aria-checked'), 'false')
        await page.keyboard.press('Escape')
        await draw(page, locked, [320, 140], [440, 240])
        await page.keyboard.press('Control+Shift+l')
        await draw(page, editable, [560, 160], [730, 260])
        await blank()
        assert.equal(await action(page, 'Delete').count(), 0)
        await action(page, 'Select all').click()
        assert.deepEqual(await page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts(), [editable])
    })
}

for (const {layer, position} of cartesian({
    layer: ['Rectangle', 'Ellipse'],
    position: [{x: 420, y: 420}, {x: 310, y: 150}],
})) {
    test(`canvas paste places editable layers at the click and distinguishes copied layers from system text [${layer}, ${position.x},${position.y}]`, async t => {
        const page = await editor(t)
        const canvas = page.locator('#id-canvas')
        const blank = () => canvas.click({button: 'right', position})
        await draw(page, layer, [560, 160], [730, 260])
        const rows = page.locator('.canvas-objects button')
        await page.evaluate(() => {
            const data = new DataTransfer()
            document.activeElement.dispatchEvent(new ClipboardEvent('copy', {bubbles: true, cancelable: true, clipboardData: data}))
            navigator.clipboard.read = async () => [{
                types: ['text/plain'],
                getType: async () => new Blob(['System text']),
            }]
        })

        await blank()
        await action(page, 'Paste copied layers').click()
        assert.deepEqual(await rows.allInnerTexts(), [layer, layer])
        const {x, y} = (await boardPanel(page)).layers[0]
        assert.deepEqual([x, y], [position.x, position.y])
        await page.keyboard.press('Control+z')
        await rows.nth(1).waitFor({state: 'detached'})
        await blank()
        await action(page, 'Paste from clipboard').click()
        await rows.nth(1).waitFor()
        assert.deepEqual(await rows.allInnerTexts(), ['System text', layer])
        await page.keyboard.press('Control+z')
        await rows.nth(1).waitFor({state: 'detached'})
        assert.deepEqual(await rows.allInnerTexts(), [layer])
    })
}

for (const {draft, errorName} of cartesian({
    draft: ['Draft', 'D'],
    errorName: ['NotAllowedError', 'AbortError'],
})) {
    test(`blank menu commits pending text and handles denied or unavailable clipboard access [${draft}, ${errorName}]`, async t => {
        const page = await editor(t)
        const canvas = page.locator('#id-canvas')
        const blank = () => canvas.click({button: 'right', position: {x: 360, y: 430}})
        await page.keyboard.press('t')
        await canvas.click({position: {x: 580, y: 190}})
        await page.locator('#id-text').fill(draft)
        await page.evaluate(name => {
            navigator.clipboard.read = async () => {
                throw new DOMException('Access denied', name)
            }
        }, errorName)

        await blank()
        await action(page, 'Paste').click()
        await page.getByRole('alert').filter({hasText: 'Could not read the clipboard'}).waitFor()
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), [draft])
        await page.evaluate(() => navigator.clipboard.read = undefined)
        await blank()
        assert.ok(await action(page, 'Paste').isDisabled())
        await action(page, 'Select all').and(page.locator(':focus')).waitFor()
        await page.keyboard.press('Escape')
        await canvas.and(page.locator(':focus')).waitFor()
    })
}

async function startDelayedPaste(t, type, delay) {
    const page = await editor(t)
    await draw(page, 'Rectangle', [560, 160], [730, 260])
    await page.evaluate(({type, delay}) => {
        const pause = () => new Promise(resolve => {
            window.allowPaste = resolve
        })

        const getType = async () => {
            if (delay === 'getType') {
                await pause()
            }

            if (type === 'image/png') {
                const image = new OffscreenCanvas(30, 30)
                image.getContext('2d').fillRect(0, 0, 30, 30)
                return image.convertToBlob()
            }

            return new Blob(['Late paste'])
        }

        navigator.clipboard.read = async () => {
            if (delay === 'read') {
                await pause()
            }

            return [{types: [type], getType}]
        }
    }, {type, delay})

    await page.locator('#id-canvas').click({button: 'right', position: {x: 360, y: 430}})
    await action(page, 'Paste').click()
    await page.waitForFunction(() => typeof window.allowPaste === 'function')
    return page
}

for (const {type, delay} of cartesian({
    type: ['text/plain', 'image/png'],
    delay: ['read', 'getType'],
})) {
    test(`undo during a delayed clipboard read keeps the paste on the same canvas [${type}, ${delay}]`, async t => {
        const page = await startDelayedPaste(t, type, delay)
        const rows = page.locator('.canvas-objects button')
        assert.deepEqual(await rows.allInnerTexts(), ['Rectangle'])
        await page.keyboard.press('Control+z')
        await rows.first().waitFor({state: 'detached'})
        await page.evaluate(() => window.allowPaste())
        await rows.first().waitFor()
        if (type === 'image/png') {
            await page.getByText('Image imported', {exact: true}).waitFor()
            assert.equal(await rows.count(), 1)
            assert.match(await rows.innerText(), /^clipboard_.+\.png$/)
        } else {
            assert.deepEqual(await rows.allInnerTexts(), ['Late paste'])
        }

        await page.keyboard.press('Control+z')
        await rows.first().waitFor({state: 'detached'})
    })

    test(`a delayed clipboard read cannot insert into a different canvas [${type}, ${delay}]`, async t => {
        const page = await startDelayedPaste(t, type, delay)
        await openEmptyBoard(t, page)
        await page.evaluate(async () => {
            window.allowPaste()
            await new Promise(requestAnimationFrame)
        })

        await page.getByText('Canvas changed. Try importing again.').waitFor()
        assert.equal(await page.locator('.canvas-objects button').count(), 0)
        await page.keyboard.press('Control+z')
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Rectangle'])
    })
}

for (const {exportKey, fileKey} of cartesian({
    exportKey: ['Control', 'Meta'],
    fileKey: ['Control', 'Meta'],
})) {
    test(`file shortcuts dismiss context menus and use the board commands [export ${exportKey}, files ${fileKey}]`, async t => {
        const page = await editor(t)
        const canvas = page.locator('#id-canvas')
        const menu = page.getByRole('menu')
        const openMenu = async x => {
            await canvas.click({button: 'right', position: {x, y: 200}})
            await menu.waitFor()
        }

        await draw(page, 'Rectangle', [320, 140], [500, 260])
        await openMenu(360)
        await action(page, 'Export selection…').waitFor()
        await page.keyboard.press(exportKey + '+Shift+e')
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        await dialog.waitFor()
        assert.ok(await menu.isHidden())
        assert.equal(await dialog.getByRole('button', {name: 'Selection'}).getAttribute('aria-pressed'), 'true')
        await page.keyboard.press('Escape')
        await canvas.and(page.locator(':focus')).waitFor()

        await openMenu(620)
        const [file] = await Promise.all([page.waitForEvent('download'), page.keyboard.press(fileKey + '+s')])
        assert.match(file.suggestedFilename(), /\.board$/)
        assert.ok(await menu.isHidden())

        await openMenu(620)
        await page.keyboard.press(fileKey + '+o')
        const chooser = await confirmOpenBoard(page)
        assert.equal(await chooser.element().getAttribute('accept'), '.board')
        assert.ok(await menu.isHidden())
        await chooser.setFiles([])
    })
}

for (const {pageScaleFactor, menuKey} of cartesian({
    pageScaleFactor: [2, 3],
    menuKey: ['Shift+F10', 'ContextMenu'],
})) {
    test(`a keyboard menu fits the visual viewport and style shortcuts return focus to its row [${pageScaleFactor}×, ${menuKey}]`, async t => {
        const page = await editor(t)
        const session = await page.context().newCDPSession(page)
        await session.send('Emulation.setPageScaleFactor', {pageScaleFactor})
        await page.evaluate(() => new Promise(requestAnimationFrame))
        await page.locator('#id-canvas').press(menuKey)
        const menu = page.getByRole('menu')
        assert.ok(await menu.evaluate(node => {
            const {offsetLeft, offsetTop, width, height} = visualViewport
            const box = node.getBoundingClientRect()
            return node.contains(document.activeElement) && box.left >= offsetLeft && box.top >= offsetTop
                && box.right <= offsetLeft + width && box.bottom <= offsetTop + height
        }))

        await page.keyboard.press('Escape')
        await session.send('Emulation.setPageScaleFactor', {pageScaleFactor: 1})
        await draw(page, 'Rectangle', [320, 140], [500, 260])
        const row = page.locator('.canvas-objects button')
        for (const key of ['Control+Alt+c', 'Control+Alt+v']) {
            await row.press(menuKey)
            await action(page, 'Copy style').focus()
            await page.keyboard.press(key)
            await menu.waitFor({state: 'hidden'})
            assert.ok(await row.evaluate(node => node === document.activeElement))
        }
    })
}

for (const {key, focus} of cartesian({
    key: ['Control', 'Meta'],
    focus: [{role: 'radio', name: 'Dark'}, {role: 'switch', name: 'Grid'}],
})) {
    test(`${key}+Shift+e exports with focus on the ${focus.name} ${focus.role}`, async t => {
        const page = await editor(t)
        await page.getByRole('button', {name: 'Main menu'}).click()
        await page.getByRole(focus.role, {name: focus.name, exact: true}).press(key + '+Shift+e')
        await page.getByRole('dialog', {name: 'Export image'}).waitFor()
        assert.equal(await page.locator('.menu-trigger').getAttribute('aria-expanded'), 'false')
        await page.keyboard.press('Escape')
    })
}

for (const {modifier, redo} of cartesian({
    modifier: ['Control', 'Meta'],
    redo: ['y', 'Shift+z'],
})) {
    test(`history shortcuts from a theme radio undo and redo canvas edits [${modifier}, redo ${redo}]`, async t => {
        const page = await editor(t)
        await draw(page, 'Rectangle', [320, 140], [500, 260])
        for (const [key, count] of [['z', 0], [redo, 1]]) {
            await page.getByRole('button', {name: 'Main menu'}).click()
            await page.getByRole('radio', {name: 'Dark', exact: true}).press(modifier + '+' + key)
            assert.equal(await page.locator('.canvas-objects button').count(), count)
        }
    })
}
