const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const path = require('node:path')
const {chromium} = require('playwright-core')

async function openEditor(t) {
    const browser = await chromium.launch({
        channel: process.env.BROWSER_CHANNEL || 'chrome',
        ignoreDefaultArgs: ['--disable-back-forward-cache'],
    })

    t.after(() => browser.close())
    const page = await browser.newPage()
    page.setDefaultTimeout(5000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.route('**/*', route => {
        const url = new URL(route.request().url())
        if (url.origin !== 'https://editor.test') {
            return route.abort()
        }

        if (url.pathname === '/away') {
            return route.fulfill({contentType: 'text/html', body: '<title>Another page</title>'})
        }

        return route.fulfill({path: path.join('dist', url.pathname === '/' ? 'index.html' : url.pathname)})
    })

    await page.addInitScript(() => {
        window.restorations = []
        addEventListener('pageshow', event => window.restorations.push(event.persisted))
    })

    await page.goto('https://editor.test/')
    const ready = page.locator('#app[aria-busy=false]')
    await ready.waitFor({state: 'attached'})
    t.after(() => assert.deepEqual(errors, []))
    return page
}

async function navigateBack(page, releasePointer = false) {
    await page.goto('https://editor.test/away')
    if (releasePointer) {
        await page.mouse.up()
    }

    await page.goBack({waitUntil: 'commit'})
    await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
    const {events, reasons} = await page.evaluate(() => ({
        events: window.restorations,
        reasons: performance.getEntriesByType('navigation')[0].notRestoredReasons?.toJSON(),
    }))

    assert.deepEqual(events, [false, true], 'Expected a cached page. Chrome reported ' + JSON.stringify(reasons))
}

async function savedLayers(page) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')])
    const bytes = await readFile(await download.path())
    const {layers} = JSON.parse(bytes.subarray(4, 4 + bytes.readUInt32BE(0)))
    return layers
}

test('Back restores the live editor and its undo history from the browser cache', async t => {
    const page = await openEditor(t)
    await page.keyboard.press('r')
    await page.mouse.move(330, 200)
    await page.mouse.down()
    await page.mouse.move(520, 350, {steps: 4})
    await page.mouse.up()
    const rows = page.getByRole('group', {name: 'Canvas objects'})
    const rectangle = rows.getByRole('button', {name: 'Rectangle', exact: true})
    await rectangle.waitFor()
    await navigateBack(page)
    await rectangle.waitFor()
    await page.keyboard.press('Control+z')
    await rectangle.waitFor({state: 'hidden'})
    await page.getByRole('button', {name: 'Open board'}).waitFor()
    await page.keyboard.press('Control+Shift+z')
    await rectangle.waitFor()
    await page.keyboard.press('Control+a')
    await page.keyboard.press('ArrowRight')
    await page.reload()
    await rectangle.waitFor()
    assert.deepEqual((await savedLayers(page)).map(layer => layer.x), [331])
})

test('Back keeps an unfinished text edit available for completion and undo', async t => {
    const page = await openEditor(t)
    await page.keyboard.press('t')
    await page.mouse.click(400, 250)
    const text = page.locator('#id-text')
    await text.fill('Before')
    await navigateBack(page)
    assert.equal(await text.innerText(), 'Before')
    await text.press('End')
    await page.keyboard.type(' after')
    await page.keyboard.press('Escape')
    const row = page.locator('.canvas-objects button')
    assert.deepEqual(await row.allInnerTexts(), ['Before after'])
    await page.keyboard.press('Control+z')
    assert.equal(await row.count(), 0)
})

test('Back after leaving a resize mid-gesture keeps the last completed bounds', async t => {
    const page = await openEditor(t)
    await page.keyboard.press('r')
    await page.mouse.move(340, 160)
    await page.mouse.down()
    await page.mouse.move(460, 270, {steps: 4})
    await page.mouse.up()
    await page.mouse.move(340, 160)
    await page.mouse.down()
    await page.mouse.move(280, 110, {steps: 4})
    await page.waitForFunction(() => document.querySelector('#id-canvas').getContext('2d')
        .getImageData(320, 110, 1, 1).data[3] > 0)

    await navigateBack(page, true)
    await page.mouse.move(520, 290)
    const [rect] = await savedLayers(page)
    assert.deepEqual([rect.x, rect.y, rect.w, rect.h], [340, 160, 120, 110])
})
