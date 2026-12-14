const {test} = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const {readFile} = require('node:fs/promises')
const {editor, command, drag, getBrowser} = require('../test-support/editor.cjs')

const welcome = page => page.locator('[aria-label="Getting started"]')

async function starter(t) {
    const page = await editor(t)
    await welcome(page).waitFor()
    assert.ok(await page.locator('.canvas-panel').isHidden())
    assert.ok(await page.locator('.attr-container').isHidden())
    return page
}

test('brand artwork renders from local vector paths without font files', async () => {
    for (const name of ['inktack', 'inktack-small', 'wordmark']) {
        const svg = await readFile(path.join(__dirname, '../src/public/img', name + '.svg'), 'utf8')
        assert.match(svg, /<path\b/)
        assert.doesNotMatch(svg, /<(text|image|font|foreignObject)\b|@font-face|href="(?!#)/i)
    }
})

test('the page, welcome and file menu share the InkTack identity', async t => {
    const page = await starter(t)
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
    await page.getByRole('button', {name: 'Main menu'}).click()
    assert.ok(await page.getByRole('group', {name: 'InkTack', exact: true}).isVisible())
})

test('an empty board keeps the guide and hides panel controls until there is something to manage', async t => {
    const page = await starter(t)
    const checkEmpty = async () => {
        assert.ok(await welcome(page).isVisible())
        assert.ok(await page.locator('.canvas-panel').isHidden())
        assert.ok(await page.getByRole('button', {name: 'Canvases and layers'}).isHidden())
    }

    await checkEmpty()
    const canvas = page.locator('#id-canvas')
    await canvas.evaluate(element => {
        const files = new DataTransfer()
        files.items.add(new File(['image'], 'tile.png', {type: 'image/png'}))
        element.dispatchEvent(new DragEvent('dragover', {dataTransfer: files, clientX: 56, clientY: 180}))
    })

    await page.locator('.left.file-drop').waitFor()
    await checkEmpty()
    await canvas.dispatchEvent('dragleave')
    await page.mouse.click(340, 160)
    await page.keyboard.down('Space')
    await drag(page, [340, 160], [440, 250])
    await page.keyboard.up('Space')
    await checkEmpty()
    assert.ok(await page.getByRole('button', {name: 'Undo'}).isDisabled())
    await page.getByRole('button', {name: 'Main menu'}).click()
    await page.getByRole('switch', {name: 'Grid'}).click()
    await page.keyboard.press('Escape')
    await checkEmpty()
    await command(page, 'New canvas')
    assert.ok(await welcome(page).isHidden())
    assert.ok(await page.locator('.attr-container').isHidden())
    assert.equal(await page.locator('.image-block:visible').count(), 2)
    await page.getByRole('button', {name: 'Delete canvas'}).first().click()
    await page.getByRole('button', {name: 'Delete', exact: true}).click()
    await checkEmpty()
})

async function openFromWelcome(page, name, accept) {
    const button = welcome(page).getByRole('button', {name, exact: true})
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button.click()])
    assert.equal(await chooser.element().getAttribute('accept'), accept)
    return chooser
}

test('Getting started inserts image layers and reopens them as an editable board', async t => {
    const source = await starter(t)
    const images = await openFromWelcome(source, 'Open images', 'image/*')
    assert.ok(images.isMultiple())
    await images.setFiles('test/fixtures/tile.png')
    await source.locator('.layer-label').getByText('tile.png', {exact: true}).waitFor()
    assert.deepEqual(await source.locator('.image-name').allInnerTexts(), ['Whiteboard.png'])
    assert.ok(await welcome(source).isHidden())
    const [download] = await Promise.all([source.waitForEvent('download'), source.keyboard.press('Control+s')])
    const page = await starter(t)
    const board = await openFromWelcome(page, 'Open board', '.board')
    assert.equal(board.isMultiple(), false)
    await board.setFiles({
        name: download.suggestedFilename(),
        mimeType: 'application/octet-stream',
        buffer: await readFile(await download.path()),
    })

    await page.locator('.layer-label').getByText('tile.png', {exact: true}).waitFor()
    assert.deepEqual(await page.locator('.image-name').allInnerTexts(), ['Whiteboard.png'])
    assert.ok(await welcome(page).isHidden())
})

test('Browse examples opens the editable demo in the same tab without welcome hints', async t => {
    const page = await starter(t)
    const link = welcome(page).getByRole('link', {name: 'Browse examples', exact: true})
    assert.equal(await link.getAttribute('href'), '?examples')
    await link.click()
    await page.getByRole('link', {name: 'Release flow'}).click()
    await page.waitForURL('https://editor.test/?demo=release')
    await page.locator('.layer-label[aria-pressed=true]').waitFor()
    assert.ok(await welcome(page).isHidden())
    assert.equal(page.context().pages().length, 1)
})

test('selecting a drawing tool clears hints before the first stroke and restored work stays clear', async t => {
    const page = await starter(t)
    const box = await welcome(page).getByRole('button', {name: 'Open images'}).boundingBox()
    const start = [box.x + box.width / 2, box.y + box.height / 2]
    await page.keyboard.press('p')
    assert.ok(await welcome(page).isHidden())
    assert.ok(await page.locator('.canvas-panel').isHidden())
    assert.ok(await page.getByRole('button', {name: 'Canvases and layers'}).isHidden())
    assert.ok(await page.locator('.attr-container').isVisible())
    await drag(page, start, [start[0] + 90, start[1] + 60])
    const layers = page.locator('.layer-label')
    assert.deepEqual(await layers.allInnerTexts(), ['Pen stroke'])
    await page.reload()
    await layers.first().waitFor()
    assert.deepEqual(await layers.allInnerTexts(), ['Pen stroke'])
    assert.ok(await welcome(page).isHidden())
})

test('an empty board keeps its guide through menus, blank clicks and cancelled actions', async t => {
    const page = await starter(t)
    const trigger = page.getByRole('button', {name: 'Main menu'})
    const checkEmpty = async () => {
        assert.ok(await welcome(page).isVisible())
        assert.equal(await page.locator('.image-block').count(), 1)
        assert.ok(await page.locator('.canvas-panel').isHidden())
        assert.ok(await page.getByRole('button', {name: 'Undo'}).isDisabled())
    }

    await trigger.click()
    await checkEmpty()
    await page.keyboard.press('Escape')
    await page.mouse.click(320, 480)
    await page.keyboard.press('Escape')
    await checkEmpty()
    await page.keyboard.press('r')
    assert.ok(await welcome(page).isHidden())
    await page.keyboard.press('Escape')
    await checkEmpty()
    const chooser = await openFromWelcome(page, 'Open images', 'image/*')
    await chooser.setFiles([])
    await checkEmpty()
})

for (const tool of ['Rectangle', 'Text']) {
    test(`Escape during the first ${tool} drag restores the guide without an edit`, async t => {
        const page = await starter(t)
        await page.getByTitle(tool, {exact: true}).click()
        await page.mouse.move(340, 160)
        await page.mouse.down()
        await page.mouse.move(440, 250)
        assert.ok(await welcome(page).isHidden())
        await page.keyboard.press('Escape')
        await page.mouse.up()
        await page.locator('.layer-label').waitFor({state: 'detached'})
        assert.ok(await page.locator('#id-text').isHidden())
        assert.ok(await welcome(page).isVisible())
        assert.ok(await page.getByTitle('Undo', {exact: true}).isDisabled())
    })
}

test('returning to Select during a pan restores the guide when the pointer is released', async t => {
    const page = await starter(t)
    await page.keyboard.press('h')
    await page.mouse.move(340, 160)
    await page.mouse.down()
    await page.mouse.move(440, 250)
    await page.keyboard.press('v')
    assert.ok(await welcome(page).isHidden())
    await page.mouse.up()
    assert.ok(await welcome(page).isVisible())
})

test('undo to an empty canvas restores the guide only after leaving a continuous drawing tool', async t => {
    const page = await starter(t)
    await page.keyboard.press('p')
    await drag(page, [340, 160], [440, 250])
    await page.keyboard.press('Control+z')
    assert.equal(await page.locator('.layer-label').count(), 0)
    assert.ok(await welcome(page).isHidden())
    await page.keyboard.press('Escape')
    assert.ok(await welcome(page).isVisible())
    await page.keyboard.press('Control+Shift+z')
    assert.ok(await welcome(page).isHidden())
    await page.keyboard.press('Control+z')
    assert.ok(await welcome(page).isVisible())
})

test('the guide returns for an empty board but stays hidden when switching canvases', async t => {
    const page = await starter(t)
    await page.keyboard.press('Escape')
    await page.reload()
    await welcome(page).waitFor()
    await page.keyboard.press('r')
    await drag(page, [370, 140], [500, 280])
    await page.keyboard.press('Delete')
    await welcome(page).waitFor()
    await page.keyboard.press('Control+z')
    await page.locator('.layer-label').waitFor()
    assert.ok(await welcome(page).isHidden())
    await command(page, 'New canvas')
    assert.ok(await welcome(page).isHidden())
    await page.locator('.image-block').first().click()
    await page.locator('.layer-label').waitFor()
    assert.ok(await welcome(page).isHidden())
})

test('inserted images and pasted text leave the starter state', async t => {
    const insert = await starter(t)
    await insert.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
    await insert.locator('.layer-label').waitFor()
    assert.ok(await welcome(insert).isHidden())

    const paste = await starter(t)
    await paste.evaluate(() => {
        const clipboardData = new DataTransfer()
        clipboardData.setData('text/plain', 'Notes')
        document.body.dispatchEvent(new ClipboardEvent('paste', {bubbles: true, cancelable: true, clipboardData}))
    })

    await paste.locator('.layer-label').waitFor()
    assert.ok(await welcome(paste).isHidden())
})

test('phone hints leave room to tap the canvas and draw the first dot', async t => {
    const page = await getBrowser().newPage({isMobile: true, hasTouch: true, viewport: {width: 390, height: 844}})
    t.after(() => page.close())
    page.setDefaultTimeout(5000)
    await page.route('https://**/*', route => route.abort())
    await page.goto('file://' + path.resolve(__dirname, '../dist/index.html'))
    await welcome(page).waitFor()
    await page.touchscreen.tap(40, 630)
    assert.ok(await welcome(page).isVisible())
    await page.getByRole('button', {name: 'Pen', exact: true}).tap()
    await page.touchscreen.tap(195, 422)
    assert.deepEqual(await page.locator('.layer-label span').allTextContents(), ['Pen stroke'])
})

test('empty boards keep readable actions when a custom background is restored', async t => {
    const page = await starter(t)
    await page.setViewportSize({width: 390, height: 844})
    await page.getByRole('button', {name: 'Main menu', exact: true}).click()
    await page.getByRole('button', {name: 'Background', exact: true}).click()
    const hex = page.getByLabel('Hex color')
    await hex.fill('#202124')
    await hex.press('Enter')
    await page.getByRole('button', {name: 'Main menu', exact: true}).click()
    await welcome(page).waitFor()
    const color = () => welcome(page).locator('h1').evaluate(title => getComputedStyle(title).color)
    assert.equal(await color(), 'rgb(255, 255, 255)')
    await page.setViewportSize({width: 1280, height: 720})
    await page.reload()
    await welcome(page).waitFor()
    assert.equal(await color(), 'rgb(255, 255, 255)')
})

test('desktop sidebar and phone drawer are independent and reset on an empty board', async t => {
    const page = await starter(t)
    const toggle = page.getByRole('button', {name: 'Canvases and layers'})
    const panel = page.locator('.canvas-panel')
    await page.keyboard.press('r')
    await drag(page, [370, 140], [500, 280])
    await toggle.click()
    assert.ok(await panel.isHidden())
    await page.setViewportSize({width: 390, height: 760})
    await page.locator('.mobile-panels:not(.sidebar-toggle)').waitFor()
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false')
    await toggle.click()
    assert.ok(await panel.isVisible())
    await page.setViewportSize({width: 1150, height: 760})
    await page.locator('.sidebar-toggle').waitFor()
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false')
    assert.ok(await panel.isHidden())
    await page.keyboard.press('Delete')
    await welcome(page).waitFor()
    assert.ok(await toggle.isHidden())
    assert.ok(await panel.isHidden())
    await page.keyboard.press('Control+z')
    await page.locator('.layer-label').waitFor()
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true')
    assert.ok(await panel.isVisible())
})

test('the canvas panel waits until the first stroke is committed before covering its origin', async t => {
    const page = await starter(t)
    const panel = page.locator('.canvas-panel')
    const toggle = page.getByRole('button', {name: 'Canvases and layers'})
    const back = page.getByRole('button', {name: 'Return to content'})
    await page.keyboard.press('r')
    await page.mouse.move(65, 100)
    await page.mouse.down()
    assert.ok(await panel.isHidden())
    assert.ok(await toggle.isHidden())
    await page.mouse.move(130, 150)
    assert.ok(await panel.isHidden())
    assert.ok(await back.isHidden())
    await page.keyboard.press('Escape')
    await page.mouse.up()
    await welcome(page).waitFor()
    assert.ok(await panel.isHidden())

    await page.keyboard.press('p')
    await page.mouse.move(65, 100)
    await page.mouse.down()
    await page.mouse.move(130, 150)
    assert.ok(await panel.isHidden())
    await page.mouse.up()
    await panel.waitFor()
    await toggle.waitFor()
    await back.click()
    await back.waitFor({state: 'hidden'})
})
