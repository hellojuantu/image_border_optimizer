const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { readFile } = require('node:fs/promises')
const path = require('node:path')
const { chromium } = require('playwright-core')
const JSZip = require('jszip')

let browser
before(async () => {
    browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
})
after(() => browser?.close())

async function editor(t) {
    const page = await browser.newPage({ locale: 'zh-CN' })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    t.after(async () => {
        await page.close()
        assert.deepEqual(errors, [])
    })
    page.setDefaultTimeout(5000)
    await page.route('**/*', route => {
        const url = new URL(route.request().url())
        if (url.origin !== 'https://editor.test') return route.abort()
        const file = url.pathname === '/' ? 'index.html' : url.pathname
        return route.fulfill({ path: path.join(__dirname, '../dist', file) })
    })
    await page.goto('https://editor.test/')
    await page.locator('.image-block').waitFor()
    return page
}

test('English settings retain a saved export rule', async t => {
    const page = await editor(t)
    await page.evaluate(() => localStorage.setItem('EXPORT_IMAGE_RULE', JSON.stringify({value: 'number'})))
    await page.reload()
    await page.locator('[data-value="action.showCompressApiSetting"]').first().click()
    const settings = await page.locator('#my-table').innerText()
    assert.match(settings, /File names\s+original\s+number/)
    assert.doesNotMatch(await page.locator('body').innerText(), /\p{Script=Han}/u)
})

test('the picker preserves order and a ZIP keeps both copies of a file', async t => {
    const page = await editor(t)
    const buffer = await readFile('src/public/img/sort_asc.png')
    const file = { name: 'map.png', mimeType: 'image/png', buffer }
    const input = page.locator('#image-upload-input')
    await input.setInputFiles([file, {...file, name: 'A & B.png'}])
    await page.locator('.image-block').nth(2).waitFor()
    await input.setInputFiles(file)
    await page.locator('.image-block').nth(3).waitFor()
    const names = await page.locator('.image-name').allTextContents()
    assert.deepEqual(names.slice(1), ['map.png', 'A & B.png', 'map.png'])
    const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('[data-value="action.downloadImagesButton"]').click(),
    ])
    const zip = await JSZip.loadAsync(await readFile(await download.path()))
    assert.deepEqual(Object.keys(zip.files), [...names.slice(0, 3), 'map (2).png'])
    for (const file of Object.values(zip.files)) {
        const png = await file.async('nodebuffer')
        assert.equal(png.toString('ascii', 1, 4), 'PNG')
    }
    assert.equal(await page.locator('.image-active').getAttribute('data-index'), '3')
})

test('a bad drop leaves the editor usable and keeps the valid image', async t => {
    const page = await editor(t)
    await page.evaluate(async () => {
        const dataTransfer = new DataTransfer()
        const canvas = document.createElement('canvas')
        const blob = await new Promise(resolve => canvas.toBlob(resolve))
        dataTransfer.items.add(new File(['broken'], 'broken.png', {type: 'image/png'}))
        dataTransfer.items.add(new File([blob], 'photo.png', {type: 'image/png'}))
        document.querySelector('.image-list').dispatchEvent(new DragEvent('drop', {dataTransfer}))
    })
    await page.locator('#id-loading-area').waitFor({state: 'hidden'})
    assert.equal(await page.locator('.image-name').last().innerText(), 'photo.png')
    await page.locator('[data-value="action.newBlank"]').click()
    assert.equal(await page.locator('.image-block').count(), 3)
})

test('a high-resolution preview keeps its size across frames', async t => {
    const page = await browser.newPage({deviceScaleFactor: 2})
    t.after(() => page.close())
    await page.goto('file://' + path.resolve('dist/index.html'))
    const size = await page.locator('.panel-canvas').evaluate(async canvas => {
        for (let i = 0; i < 8; i++) await new Promise(requestAnimationFrame)
        return [canvas.width, canvas.height]
    })
    assert.deepEqual(size, [376, 200])
})

test('clipboard import accepts an image followed by a text item', async t => {
    const page = await editor(t)
    await page.evaluate(() => {
        navigator.clipboard.read = async () => [
            {types: ['image/png'], getType: () => new Promise(resolve => document.createElement('canvas').toBlob(resolve))},
            {types: ['text/plain']},
        ]
    })
    await page.getByRole('button', {name: 'Paste image'}).click()
    await page.locator('.image-block').nth(1).waitFor()
    assert.match(await page.locator('.image-name').last().innerText(), /^clipboard_.+\.png$/)
    assert.equal(await page.locator('#id-loading-area').isVisible(), false)
})

test('copy reports a rejected clipboard write and releases the editor', async t => {
    const page = await editor(t)
    await page.evaluate(() => {
        navigator.clipboard.write = async () => { throw new Error('Access denied') }
    })
    await page.locator('.image-block').hover()
    await page.locator('i[data-value="action.copyImage"]').click()
    await page.getByText(/Could not copy the image/).waitFor()
    assert.equal(await page.locator('#id-loading-area').isVisible(), false)
    assert.equal(await page.getByText('Image copied').count(), 0)
})

test('a failed compression request restores the selected canvas', async t => {
    const page = await editor(t)
    await page.evaluate(() => {
        localStorage.setItem('API_TYPE', JSON.stringify({value: 'tinyPng'}))
        localStorage.setItem('API_VALUE', JSON.stringify({value: 'test-only'}))
    })
    await page.reload()
    await page.getByRole('button', {name: 'New canvas'}).click()
    await page.route('**/compressImg', route => route.fulfill({status: 503, headers: {'access-control-allow-origin': '*'}}))
    await page.getByRole('button', {name: 'Export all'}).click()
    await page.getByText('Compression failed.').waitFor()
    assert.equal(await page.locator('.image-active').getAttribute('data-index'), '1')
    assert.equal(await page.locator('#id-loading-area').isVisible(), false)
})

test('a canvas drop and a drawn rectangle survive renaming and PNG export', async t => {
    const page = await editor(t)
    const canvas = page.locator('#id-canvas')
    await canvas.evaluate(async target => {
        const tile = document.createElement('canvas')
        tile.width = tile.height = 48
        const context = tile.getContext('2d')
        context.fillStyle = '#0088ff'
        context.fillRect(0, 0, 48, 48)
        const file = new File([await new Promise(resolve => tile.toBlob(resolve))], 'tile.png', {type: 'image/png'})
        const dataTransfer = new DataTransfer()
        dataTransfer.items.add(file)
        const box = target.getBoundingClientRect()
        target.dispatchEvent(new DragEvent('drop', {dataTransfer, clientX: box.left + 20, clientY: box.top + 20}))
    })
    await page.getByText('Image imported').waitFor()
    assert.equal(await page.locator('.image-block').count(), 1)
    await page.click('[data-shape=rect]')
    const box = await canvas.boundingBox()
    await page.mouse.move(box.x + 100, box.y + 60)
    await page.mouse.down()
    await page.mouse.move(box.x + 180, box.y + 120, {steps: 8})
    await page.mouse.up()
    await page.locator('.image-name').dblclick()
    await page.locator('#pop-tips-input').fill('Review')
    await page.locator('[data-value="action.updateConfig"]').click()
    await page.locator('.image-block').hover()
    const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('i[data-value="action.download"]').click(),
    ])
    assert.equal(download.suggestedFilename(), 'Review.png')
    const pixels = await page.evaluate(async data => {
        const image = new Image()
        image.src = 'data:image/png;base64,' + data
        await image.decode()
        const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')
        ctx.drawImage(image, 0, 0)
        return [[40, 40], [140, 60]].map(([x, y]) => Array.from(ctx.getImageData(x, y, 1, 1).data))
    }, (await readFile(await download.path())).toString('base64'))
    assert.deepEqual(pixels, [[0, 136, 255, 255], [255, 0, 0, 255]])
})
