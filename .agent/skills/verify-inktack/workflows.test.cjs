const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const JSZip = require('jszip')
const {editor, boardPanel, command, drag, choose, saveCanvasPng, setGrid} = require('../../../test-support/editor.cjs')

const button = (page, name) => page.getByRole('button', {name, exact: true})

async function draw(page, key, x = 360) {
    await page.keyboard.press(key)
    await drag(page, [x, 180], [x + 100, 260])
}

async function download(page, name) {
    const [file] = await Promise.all([page.waitForEvent('download'), button(page, name).click()])
    await page.getByRole('dialog').waitFor({state: 'hidden'})
    return {name: file.suggestedFilename(), bytes: await readFile(await file.path())}
}

test('undo restores the deleted middle canvas without switching away from its neighbor', async t => {
    const page = await editor(t)
    await draw(page, 'r')
    for (const tool of ['d', 'o']) {
        await command(page, 'New canvas')
        await draw(page, tool)
    }

    const names = page.locator('.image-name')
    const order = ['Whiteboard.png', 'Canvas 2.png', 'Canvas 3.png']
    await button(page, order[1]).click()
    await button(page, 'Delete canvas').nth(1).click()
    await page.getByRole('dialog').getByRole('button', {name: 'Delete', exact: true}).click()
    assert.deepEqual(await names.allInnerTexts(), [order[0], order[2]])
    assert.equal(await names.first().getAttribute('aria-current'), 'true')
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['Rectangle'])
    await page.keyboard.press('Control+z')
    assert.deepEqual(await names.allInnerTexts(), order)
    assert.equal(await names.first().getAttribute('aria-current'), 'true')
    await button(page, order[1]).click()
    await button(page, 'Diamond').and(page.locator('.layer-label')).click()
    await page.keyboard.press('ArrowRight')
    assert.equal((await boardPanel(page)).layers[0].x, 361)
    await button(page, order[2]).click()
    assert.deepEqual(await page.locator('.layer-label').allInnerTexts(), ['Ellipse'])
})

test('a drag cannot split a group while editing one of its members', async t => {
    const page = await editor(t)
    await draw(page, 'r')
    await draw(page, 'd', 510)
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Control+g')
    await draw(page, 'o', 660)
    await page.mouse.dblclick(535, 200)
    const labels = page.locator('.layer-label')
    const rows = page.locator('.layer-row')
    assert.deepEqual(await page.locator('.layer-label[aria-pressed=true]').allInnerTexts(), ['Diamond'])
    const before = await boardPanel(page)
    const dragUp = () => rows.nth(1).locator('.layer-handle').dragTo(rows.first(), {targetPosition: {x: 30, y: 4}})
    await dragUp()
    assert.deepEqual(await labels.allInnerTexts(), ['Ellipse', 'Diamond', 'Rectangle'])
    assert.deepEqual(await boardPanel(page), before)
    await page.keyboard.press('Escape')
    await dragUp()
    const order = ['Diamond', 'Rectangle', 'Ellipse']
    assert.deepEqual(await labels.allInnerTexts(), order)
    await page.keyboard.press('Control+z')
    assert.deepEqual(await boardPanel(page), before)
    await page.keyboard.press('Control+Shift+z')
    await page.reload()
    await labels.nth(2).waitFor()
    assert.deepEqual(await labels.allInnerTexts(), order)
})

test('export from a Find navigation button saves only the second match', async t => {
    const page = await editor(t)
    for (const [x, label] of [[350, 'Review one'], [620, 'Review two']]) {
        await page.mouse.dblclick(x, 230)
        await page.locator('#id-text').fill(label)
        await page.keyboard.press('Escape')
    }

    await page.keyboard.press('Control+f')
    const input = page.getByRole('searchbox')
    await input.fill('review')
    const selected = page.locator('.layer-label[aria-pressed=true]')
    assert.equal(await selected.innerText(), 'Review two')
    await input.press('Enter')
    assert.equal(await selected.innerText(), 'Review one')
    await input.press('Tab')
    await button(page, 'Previous match').and(page.locator(':focus')).waitFor()
    await page.keyboard.press('Control+Shift+e')
    await button(page, 'SVG').click()
    const {bytes} = await download(page, 'Save SVG')
    const labels = await page.evaluate(source => {
        const svg = new DOMParser().parseFromString(source, 'image/svg+xml')
        return [...svg.querySelectorAll('text')].map(text => text.textContent)
    }, bytes.toString())

    assert.deepEqual(labels, ['Review one'])
    await page.locator('#id-canvas:focus').waitFor()
})

test('numbered SVG downloads and ZIP entries follow canvas order without stealing selection', async t => {
    const page = await editor(t, () => {
        window.showSaveFilePicker = undefined
    })

    await draw(page, 'r')
    await command(page, 'New canvas')
    await draw(page, 'o')
    await command(page, 'Settings')
    await choose(page, 'File names', 'number')
    await button(page, 'Save').click()
    await page.reload()
    const ellipse = page.getByRole('region', {name: 'Layers'}).getByRole('button', {name: 'Ellipse'})
    await ellipse.click()
    const first = button(page, 'Export canvas').first()
    await first.click()
    await button(page, 'SVG').click()
    await button(page, 'Transparent').click()
    const file = await download(page, 'Save SVG')
    assert.equal(file.name, '1.svg')
    assert.match(file.bytes.toString(), /<rect /)
    assert.doesNotMatch(file.bytes.toString(), /<ellipse /)
    assert.equal(await ellipse.getAttribute('aria-pressed'), 'true')
    await first.click()
    for (const name of ['SVG', 'All', 'Transparent']) {
        await button(page, name).click()
    }

    const zip = await JSZip.loadAsync((await download(page, 'Save ZIP')).bytes, {checkCRC32: true})
    assert.deepEqual(Object.keys(zip.files), ['1.svg', '2.svg'])
    assert.deepEqual(await zip.file('1.svg').async('nodebuffer'), file.bytes)
    assert.match(await zip.file('2.svg').async('string'), /<ellipse /)
    assert.equal(await ellipse.getAttribute('aria-pressed'), 'true')
    assert.equal(await button(page, 'Canvas 2.png').getAttribute('aria-current'), 'true')
})

test('grid changes stay on their own canvas and leave exported paper untouched', async t => {
    const page = await editor(t)
    await draw(page, 'r')
    await command(page, 'New canvas')
    await button(page, 'Whiteboard.png').click()
    await button(page, 'Main menu').click()
    await button(page, 'Background').click()
    await page.getByLabel('Hex color').fill('#123456')
    await page.keyboard.press('Enter')
    await page.keyboard.press('Escape')
    const png = async () => readFile(await (await saveCanvasPng(page)).path())
    const before = await png()
    await setGrid(page, 'Dots')
    assert.deepEqual(await png(), before)
    const paper = async () => (await boardPanel(page)).paper
    const blank = {grid: false, color: '#ffffff'}
    await button(page, 'Canvas 2.png').click()
    assert.deepEqual(await paper(), blank)
    await button(page, 'Whiteboard.png').click()
    assert.deepEqual(await paper(), {grid: true, color: '#123456'})
    await page.keyboard.press('Control+z')
    assert.deepEqual(await paper(), {grid: false, color: '#123456'})
    await page.keyboard.press('Control+z')
    assert.deepEqual(await paper(), blank)
    await button(page, 'Canvas 2.png').click()
    assert.deepEqual(await paper(), blank)
})

test('cancelling a folder export permits a retry without overwriting a file or directory', async t => {
    const page = await editor(t, () => {
        let cancelled = false
        window.showDirectoryPicker = async () => {
            if (!cancelled) {
                cancelled = true
                throw new DOMException('Cancelled', 'AbortError')
            }

            return navigator.storage.getDirectory()
        }
    })

    const downloads = []
    page.on('download', file => downloads.push(file.suggestedFilename()))
    await draw(page, 'r')
    await command(page, 'New canvas')
    await draw(page, 'o')
    await command(page, 'Settings')
    await choose(page, 'Export mode', 'separate')
    await button(page, 'Save').click()
    await page.evaluate(async () => {
        const dir = await navigator.storage.getDirectory()
        const file = await dir.getFileHandle('Whiteboard.svg', {create: true})
        const stream = await file.createWritable()
        await stream.write('original')
        await stream.close()
        await dir.getDirectoryHandle('Canvas 2.svg', {create: true})
    })

    for (const name of ['Export', 'SVG', 'All', 'Save files']) {
        await button(page, name).click()
    }

    const dialog = page.getByRole('dialog', {name: 'Export image'})
    await dialog.locator('[aria-busy=false]').waitFor()
    assert.ok(await page.getByText('Export complete', {exact: true}).isHidden())
    assert.equal(await dialog.getByRole('button', {name: 'All'}).getAttribute('aria-pressed'), 'true')
    await button(page, 'Save files').click()
    await dialog.waitFor({state: 'hidden'})
    await page.getByText('Export complete', {exact: true}).waitFor()
    const entries = await page.evaluate(async () => {
        const dir = await navigator.storage.getDirectory()
        const contents = {}
        for await (const [name, handle] of dir.entries()) {
            if (handle.kind === 'directory') {
                contents[name] = 'directory'
            } else {
                const file = await handle.getFile()
                contents[name] = await file.text()
            }
        }

        return contents
    })

    assert.deepEqual(downloads, [])
    assert.equal(Object.keys(entries).length, 4)
    assert.equal(entries['Whiteboard.svg'], 'original')
    assert.equal(entries['Canvas 2.svg'], 'directory')
    assert.match(entries['Whiteboard (2).svg'], /<rect .*stroke=/)
    assert.match(entries['Canvas 2 (2).svg'], /<ellipse /)
    assert.equal(await button(page, 'Canvas 2.png').getAttribute('aria-current'), 'true')
})

test('a clipboard read finishing after pointer release inserts once and undoes independently', async t => {
    const page = await editor(t, () => {
        navigator.clipboard.read = () => new Promise(resolve => {
            window.finishPaste = () => resolve([{types: ['text/plain'], getType: () => new Blob(['Late'])}])
        })
    })

    await draw(page, 'r')
    await page.mouse.click(350, 430, {button: 'right'})
    await page.getByRole('menuitem', {name: 'Paste', exact: true}).click()
    await draw(page, 'd', 550)
    await page.evaluate(() => window.finishPaste())
    await button(page, 'Late').waitFor()
    const labels = page.locator('.layer-label')
    assert.deepEqual(await labels.allInnerTexts(), ['Late', 'Diamond', 'Rectangle'])
    await page.keyboard.press('Control+z')
    assert.deepEqual(await labels.allInnerTexts(), ['Diamond', 'Rectangle'])
    await page.keyboard.press('Control+z')
    assert.deepEqual(await labels.allInnerTexts(), ['Rectangle'])
})
