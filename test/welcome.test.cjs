const {test} = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, getBrowser, command} = require('../test-support/editor.cjs')

const welcome = page => page.locator('[aria-label="Getting started"]')

async function starter(t, options) {
    const page = await editor(t, null, options)
    await welcome(page).waitFor()
    assert.ok(await page.locator('.canvas-panel').isHidden())
    assert.ok(await page.locator('.attr-container').isHidden())
    return page
}

for (const {name, height} of cartesian({
    name: ['inktack', 'inktack-small', 'wordmark'],
    height: [24, 56],
})) {
    test(`brand artwork renders from local vector paths without font files [${name}, ${height}px]`, async t => {
        const svg = await readFile(path.join(__dirname, '../src/public/img', name + '.svg'), 'utf8')
        assert.match(svg, /<path\b/)
        assert.doesNotMatch(svg, /<(text|image|font|foreignObject)\b|@font-face|href="(?!#)/i)

        const page = await getBrowser().newPage()
        t.after(() => page.close())
        assert.ok(await page.evaluate(async ({svg, height}) => {
            const image = new Image()
            image.src = 'data:image/svg+xml,' + encodeURIComponent(svg)
            await image.decode()
            const width = Math.round(height * image.naturalWidth / image.naturalHeight)
            const ctx = new OffscreenCanvas(width, height).getContext('2d')
            ctx.drawImage(image, 0, 0, width, height)
            const pixels = ctx.getImageData(0, 0, width, height).data
            return pixels.some((value, index) => index % 4 === 3 && value > 0)
        }, {svg, height}))
    })
}

for (const {viewport, menu} of cartesian({
    viewport: [{width: 1280, height: 720}, {width: 390, height: 844}],
    menu: ['click', 'ArrowDown'],
})) {
    test(`the page, welcome and file menu share the InkTack identity [${viewport.width}px, ${menu}]`, async t => {
        const page = await starter(t, {viewport})
        assert.equal(await page.title(), 'InkTack')
        const icon = page.locator('link[rel=icon]')
        assert.match(await icon.getAttribute('href'), /inktack-small\.svg$/)
        assert.ok(await icon.evaluate(element => new Promise(resolve => {
            const image = new Image()
            image.onload = () => resolve(image.naturalWidth > 0)
            image.onerror = () => resolve(false)
            image.src = element.href
        })))

        const heading = welcome(page).getByRole('heading', {name: 'InkTack'})
        assert.ok(await heading.isVisible())
        const trigger = page.getByRole('button', {name: 'Main menu'})
        if (menu === 'click') {
            await trigger.click()
        } else {
            await trigger.press(menu)
        }

        assert.ok(await page.getByRole('group', {name: 'InkTack', exact: true}).isVisible())
    })
}

for (const {file, end} of cartesian({
    file: [
        {name: 'tile.png', type: 'image/png', drop: null},
        {name: 'draft.board', type: 'application/octet-stream', drop: 'replace'},
    ],
    end: [[440, 250], [240, 100]],
})) {
    test(`an empty board keeps the guide and hides panel controls until there is something to manage [${file.name}, pan to ${end}]`, async t => {
        const page = await starter(t)
        const checkEmpty = async (guideVisible = true) => {
            assert.equal(await welcome(page).isVisible(), guideVisible)
            assert.ok(await page.locator('.canvas-panel').isHidden())
            assert.ok(await page.getByRole('button', {name: 'Canvases and layers'}).isHidden())
        }

        await checkEmpty()
        const canvas = page.locator('#id-canvas')
        await canvas.evaluate((element, file) => {
            const files = new DataTransfer()
            files.items.add(new File(['image'], file.name, {type: file.type}))
            element.dispatchEvent(new DragEvent('dragover', {dataTransfer: files, clientX: 56, clientY: 180}))
        }, file)

        await page.locator('#id-canvas.file-drop').waitFor()
        assert.equal(await canvas.getAttribute('data-board-drop'), file.drop)
        await checkEmpty(file.drop === null)
        assert.equal(await page.locator('.board-drop span').first().isVisible(), file.drop === 'replace')
        await canvas.dispatchEvent('dragleave')
        await checkEmpty()
        await page.mouse.click(340, 160)
        await page.keyboard.down('Space')
        await drag(page, [340, 160], end)
        await page.keyboard.up('Space')
        await checkEmpty()
        assert.ok(await page.getByRole('button', {name: 'Undo'}).isDisabled())
        await page.getByRole('button', {name: 'Main menu'}).click()
        await page.getByRole('switch', {name: 'Grid'}).click()
        await page.keyboard.press('Escape')
        await checkEmpty()
        assert.equal(await page.getByTitle('New canvas').count(), 0)
    })
}

async function openFromWelcome(page, name, accept) {
    const button = welcome(page).getByRole('button', {name, exact: true})
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button.click()])
    assert.equal(await chooser.element().getAttribute('accept'), accept)
    return chooser
}

async function imageFiles(count) {
    const tile = 'test/fixtures/tile.png'
    if (count === 1) {
        return tile
    }

    const buffer = await readFile(tile)
    return ['tile.png', 'second.png'].map(name => ({name, mimeType: 'image/png', buffer}))
}

async function checkImages(page, count) {
    const layers = page.locator('.canvas-objects button')
    await layers.getByText('tile.png', {exact: true}).waitFor()
    if (count === 2) {
        await layers.getByText('second.png', {exact: true}).waitFor()
    }

    assert.equal(await layers.count(), count)
}

for (const {count, save} of cartesian({
    count: [1, 2],
    save: ['Control+s', 'menu'],
})) {
    test(`Getting started inserts image layers and reopens them as an editable board [${count} images, ${save}]`, async t => {
        const source = await starter(t)
        const images = await openFromWelcome(source, 'Open images', 'image/*')
        assert.ok(images.isMultiple())
        await images.setFiles(await imageFiles(count))
        await checkImages(source, count)
        assert.ok(await welcome(source).isHidden())
        const [download] = await Promise.all([
            source.waitForEvent('download'),
            save === 'menu' ? command(source, 'Save board') : source.keyboard.press(save),
        ])

        const page = await starter(t)
        const board = await openFromWelcome(page, 'Open board', '.board')
        assert.equal(board.isMultiple(), false)
        await board.setFiles({
            name: download.suggestedFilename(),
            mimeType: 'application/octet-stream',
            buffer: await readFile(await download.path()),
        })

        await checkImages(page, count)
        assert.ok(await welcome(page).isHidden())
    })
}

for (const {open, section} of cartesian({
    open: ['click', 'Enter'],
    section: ['All', 'Planning'],
})) {
    test(`Browse examples opens the editable demo in the same tab without welcome hints [${open}, ${section}]`, async t => {
        const page = await starter(t)
        const link = welcome(page).getByRole('link', {name: 'Browse examples', exact: true})
        assert.equal(await link.getAttribute('href'), '?examples')
        if (open === 'click') {
            await link.click()
        } else {
            await link.press(open)
        }

        if (section !== 'All') {
            await page.getByRole('button', {name: section, exact: true}).click()
        }

        await page.getByRole('link', {name: 'Release flow'}).click()
        await page.waitForURL('https://editor.test/?demo=release')
        await page.locator('.canvas-objects button[aria-pressed=true]').waitFor()
        assert.ok(await welcome(page).isHidden())
        assert.equal(page.context().pages().length, 1)
    })
}

for (const {tool, target} of cartesian({
    tool: [{key: 'p', layer: 'Pen stroke'}, {key: 'r', layer: 'Rectangle'}],
    target: ['Open images', 'Open board'],
})) {
    test(`selecting a drawing tool clears hints before the first stroke and restored work stays clear [${tool.layer}, ${target}]`, async t => {
        const page = await starter(t)
        const box = await welcome(page).getByRole('button', {name: target}).boundingBox()
        const start = [box.x + box.width / 2, box.y + box.height / 2]
        await page.keyboard.press(tool.key)
        assert.ok(await welcome(page).isHidden())
        assert.ok(await page.locator('.canvas-panel').isHidden())
        assert.ok(await page.getByRole('button', {name: 'Canvases and layers'}).isHidden())
        assert.ok(await page.locator('.attr-container').isVisible())
        await drag(page, start, [start[0] + 90, start[1] + 60])
        const layers = page.locator('.canvas-objects button')
        assert.deepEqual(await layers.allInnerTexts(), [tool.layer])
        await page.reload()
        await layers.first().waitFor()
        assert.deepEqual(await layers.allInnerTexts(), [tool.layer])
        assert.ok(await welcome(page).isHidden())
    })
}

for (const {tool, picker} of cartesian({
    tool: ['r', 't'],
    picker: [{name: 'Open images', accept: 'image/*'}, {name: 'Open board', accept: '.board'}],
})) {
    test(`an empty board keeps its guide through menus, blank clicks and cancelled actions [${tool}, ${picker.name}]`, async t => {
        const page = await starter(t)
        const trigger = page.getByRole('button', {name: 'Main menu'})
        const checkEmpty = async () => {
            assert.ok(await welcome(page).isVisible())
            assert.ok(await page.locator('.canvas-panel').isHidden())
            assert.ok(await page.getByRole('button', {name: 'Undo'}).isDisabled())
        }

        await trigger.click()
        await checkEmpty()
        await page.keyboard.press('Escape')
        await page.mouse.click(320, 480)
        await page.keyboard.press('Escape')
        await checkEmpty()
        await page.keyboard.press(tool)
        assert.ok(await welcome(page).isHidden())
        await page.keyboard.press('Escape')
        await checkEmpty()
        const chooser = await openFromWelcome(page, picker.name, picker.accept)
        await chooser.setFiles([])
        await checkEmpty()
    })
}

for (const {tool, source} of cartesian({
    tool: [{name: 'Rectangle', key: 'r'}, {name: 'Text', key: 't'}],
    source: ['toolbar', 'shortcut'],
})) {
    test(`Escape during the first ${tool.name} drag via ${source} restores the guide without an edit`, async t => {
        const page = await starter(t)
        if (source === 'toolbar') {
            await page.getByTitle(tool.name, {exact: true}).click()
        } else {
            await page.keyboard.press(tool.key)
        }

        await page.mouse.move(340, 160)
        await page.mouse.down()
        await page.mouse.move(440, 250)
        assert.ok(await welcome(page).isHidden())
        await page.keyboard.press('Escape')
        await page.mouse.up()
        await page.locator('.canvas-objects button').waitFor({state: 'detached'})
        assert.ok(await page.locator('#id-text').isHidden())
        assert.ok(await welcome(page).isVisible())
        assert.ok(await page.getByTitle('Undo', {exact: true}).isDisabled())
    })
}

for (const {hand, end} of cartesian({
    hand: ['h', 'toolbar'],
    end: [[440, 250], [240, 100]],
})) {
    test(`returning to Select during a pan restores the guide when the pointer is released [${hand}, pan to ${end}]`, async t => {
        const page = await starter(t)
        if (hand === 'toolbar') {
            await page.getByTitle('Hand', {exact: true}).click()
        } else {
            await page.keyboard.press(hand)
        }

        await page.mouse.move(340, 160)
        await page.mouse.down()
        await page.mouse.move(...end)
        await page.keyboard.press('v')
        assert.ok(await welcome(page).isHidden())
        await page.mouse.up()
        assert.ok(await welcome(page).isVisible())
    })
}

for (const {stroke, leave} of cartesian({
    stroke: ['drag', 'dot'],
    leave: ['Escape', 'v'],
})) {
    test(`undo to an empty canvas restores the guide only after leaving a continuous drawing tool [${stroke}, ${leave}]`, async t => {
        const page = await starter(t)
        await page.keyboard.press('p')
        if (stroke === 'drag') {
            await drag(page, [340, 160], [440, 250])
        } else {
            await page.locator('#id-canvas').click({position: {x: 340, y: 160}})
        }

        await page.keyboard.press('Control+z')
        assert.equal(await page.locator('.canvas-objects button').count(), 0)
        assert.ok(await welcome(page).isHidden())
        await page.keyboard.press(leave)
        assert.ok(await welcome(page).isVisible())
        await page.keyboard.press('Control+Shift+z')
        assert.ok(await welcome(page).isHidden())
        await page.keyboard.press('Control+z')
        assert.ok(await welcome(page).isVisible())
    })
}

for (const {tool, remove} of cartesian({
    tool: ['r', 'o'],
    remove: ['Delete', 'Backspace'],
})) {
    test(`the guide returns for an empty board until undo restores a drawing [${tool}, ${remove}]`, async t => {
        const page = await starter(t)
        await page.keyboard.press('Escape')
        await page.reload()
        await welcome(page).waitFor()
        await page.keyboard.press(tool)
        await drag(page, [370, 140], [500, 280])
        await page.keyboard.press(remove)
        await welcome(page).waitFor()
        await page.keyboard.press('Control+z')
        await page.locator('.canvas-objects button').waitFor()
        assert.ok(await welcome(page).isHidden())
    })
}

for (const {method, count} of cartesian({
    method: ['inserted files', 'pasted lines'],
    count: [1, 2],
})) {
    test(`inserted images and pasted text leave the starter state [${method}=${count}]`, async t => {
        const page = await starter(t)
        if (method === 'inserted files') {
            await page.locator('#layer-upload').setInputFiles(await imageFiles(count))
            await checkImages(page, count)
        } else {
            const text = ['Notes', 'Second'].slice(0, count).join('\n')
            await page.evaluate(text => {
                const clipboardData = new DataTransfer()
                clipboardData.setData('text/plain', text)
                document.body.dispatchEvent(new ClipboardEvent('paste', {bubbles: true, cancelable: true, clipboardData}))
            }, text)

            const layers = page.locator('.canvas-objects button')
            await layers.waitFor()
            assert.deepEqual(await layers.allTextContents(), [text])
        }

        assert.ok(await welcome(page).isHidden())
    })
}

for (const {width, height} of cartesian({
    width: [390, 320],
    height: [844, 568],
})) {
    test(`phone hints leave room to tap the canvas and draw the first dot [${width}x${height}]`, async t => {
        const page = await getBrowser().newPage({isMobile: true, hasTouch: true, viewport: {width, height}})
        t.after(() => page.close())
        page.setDefaultTimeout(5000)
        await page.route('https://**/*', route => route.abort())
        await page.goto('file://' + path.resolve(__dirname, '../dist/index.html'))
        await welcome(page).waitFor()
        await page.touchscreen.tap(40, height - 214)
        assert.ok(await welcome(page).isVisible())
        await page.getByRole('button', {name: 'Pen', exact: true}).tap()
        await page.touchscreen.tap(width / 2, height / 2)
        assert.deepEqual(await page.locator('.canvas-objects button').allTextContents(), ['Pen stroke'])
    })
}

for (const {paper, colorScheme} of cartesian({
    paper: [
        {hex: '#202124', light: 'rgb(255, 255, 255)', dark: 'rgb(23, 23, 28)'},
        {hex: '#cccccc', light: 'rgb(0, 0, 0)', dark: 'rgb(255, 255, 255)'},
    ],
    colorScheme: ['light', 'dark'],
})) {
    test(`empty boards keep readable actions when a custom background is restored [${paper.hex}, ${colorScheme}]`, async t => {
        const page = await starter(t, {colorScheme})
        await page.setViewportSize({width: 390, height: 844})
        await page.getByRole('button', {name: 'Main menu', exact: true}).click()
        await page.getByRole('button', {name: 'Background', exact: true}).click()
        const hex = page.getByLabel('Hex color')
        await hex.fill(paper.hex)
        await hex.press('Enter')
        await page.getByRole('button', {name: 'Main menu', exact: true}).click()
        await welcome(page).waitFor()
        const color = () => welcome(page).locator('h1').evaluate(title => getComputedStyle(title).color)
        assert.equal(await color(), paper[colorScheme])
        await page.setViewportSize({width: 1280, height: 720})
        await page.reload()
        await welcome(page).waitFor()
        assert.equal(await color(), paper[colorScheme])
    })
}
