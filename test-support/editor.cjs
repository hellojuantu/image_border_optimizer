const { before, after } = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { chromium } = require('playwright-core')

let browser
before(async () => {
    browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
})
after(() => browser?.close())

async function editor(t, init) {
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
        if (url.origin !== 'https://editor.test') {
            return route.abort()
        }

        const file = url.pathname === '/' ? 'index.html' : url.pathname
        return route.fulfill({ path: path.join(__dirname, '../dist', file) })
    })
    if (init) {
        await page.addInitScript(init)
    }

    await page.goto('https://editor.test/')
    await page.locator('.image-block').waitFor()
    return page
}

async function dragOnCanvas(page, from, to, steps = 5) {
    const box = await page.locator('#id-canvas').boundingBox()
    await page.mouse.move(box.x + from[0], box.y + from[1])
    await page.mouse.down()
    await page.mouse.move(box.x + to[0], box.y + to[1], {steps})
    await page.mouse.up()
}

async function command(page, name) {
    await page.getByRole('button', {name: 'Main menu'}).click()
    await page.getByRole('button', {name, exact: true}).click()
}

async function choose(page, label, value) {
    await page.getByRole('combobox', {name: label, exact: true}).click()
    await page.getByRole('listbox').locator(`[role="option"][data-value="${value}"]`).click()
}

module.exports = {editor, command, choose, drag: dragOnCanvas, getBrowser: () => browser}
