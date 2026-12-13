const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const path = require('node:path')
const {chromium} = require('playwright-core')

test('Back restores the live editor and its undo history from the browser cache', async t => {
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
    await page.keyboard.press('r')
    await page.mouse.move(330, 200)
    await page.mouse.down()
    await page.mouse.move(520, 350, {steps: 4})
    await page.mouse.up()
    const rows = page.getByRole('region', {name: 'Layers'})
    const rectangle = rows.getByRole('button', {name: 'Rectangle', exact: true})
    await rectangle.waitFor()
    await page.goto('https://editor.test/away')
    await page.goBack({waitUntil: 'commit'})
    await ready.waitFor({state: 'attached'})
    const {events, reasons} = await page.evaluate(() => ({
        events: window.restorations,
        reasons: performance.getEntriesByType('navigation')[0].notRestoredReasons?.toJSON(),
    }))

    assert.deepEqual(events, [false, true], 'Expected a cached page. Chrome reported ' + JSON.stringify(reasons))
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
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')])
    const bytes = await readFile(await download.path())
    const {panels} = JSON.parse(bytes.subarray(4, 4 + bytes.readUInt32BE(0)))
    assert.deepEqual(panels[0].layers.map(layer => layer.x), [331])
    assert.deepEqual(errors, [])
})
