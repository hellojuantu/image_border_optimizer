const { before, after } = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const {readFile} = require('node:fs/promises')
const { chromium } = require('playwright-core')

let browser
before(async () => {
    browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || 'chrome'})
})

after(() => browser?.close())

async function editor(t, init, {platform, ...options} = {}) {
    const page = await browser.newPage({locale: 'zh-CN', ...options})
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
        return route.fulfill({path: path.join(__dirname, '../dist', file)})
    })

    if (platform) {
        await page.addInitScript(value => Object.defineProperty(navigator, 'platform', {value}), platform)
    }

    if (init) {
        await page.addInitScript(init)
    }

    await page.goto('https://editor.test/')
    await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
    await page.locator('.image-block').waitFor({state: 'attached'})
    return page
}

async function dragOnCanvas(page, from, to, steps = 5) {
    const box = await page.locator('#id-canvas').boundingBox()
    await page.mouse.move(box.x + from[0], box.y + from[1])
    await page.mouse.down()
    await page.mouse.move(box.x + to[0], box.y + to[1], {steps})
    await page.mouse.up()
}

// Unlike page.mouse.up(), a protocol release can land beyond the last move.
async function mouseInput(page) {
    const client = await page.context().newCDPSession(page)
    return (type, x, y) => client.send('Input.dispatchMouseEvent', {
        type,
        x,
        y,
        button: 'left',
        buttons: type === 'mouseReleased' ? 0 : 1,
        clickCount: 1,
    })
}

async function command(page, name) {
    await page.getByRole('button', {name: 'Main menu'}).click()
    await page.locator('#file-menu').getByRole('button', {name, exact: true}).click()
}

async function saveAllCanvases(page, name = 'Save ZIP') {
    await page.getByRole('button', {name: 'Export', exact: true}).click()
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    await dialog.getByRole('button', {name: 'All', exact: true}).click()
    await dialog.getByRole('button', {name, exact: true}).click()
}

async function saveCanvasPng(page, index) {
    if (index !== undefined) {
        await page.locator('.image-name').nth(index).click()
    }

    await page.getByRole('button', {name: 'Export', exact: true}).click()
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    await dialog.getByRole('button', {name: 'Canvas', exact: true}).click()
    const [file] = await Promise.all([
        page.waitForEvent('download'),
        dialog.getByRole('button', {name: 'Save PNG'}).click(),
    ])

    await dialog.waitFor({state: 'hidden'})
    return file
}

async function openWidth(page) {
    await page.getByRole('button', {name: 'Custom width'}).click()
    return page.getByRole('spinbutton', {name: /^(Stroke|Pen) width$/})
}

async function setWidth(page, value) {
    const input = await openWidth(page)
    await input.fill(String(value))
    await input.press('Enter')
}

async function boardPanel(page) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')])
    const file = await readFile(await download.path())
    const data = JSON.parse(file.subarray(4, 4 + file.readUInt32BE(0)))
    return data.panels[data.index]
}

async function zoomAction(page, name) {
    await page.locator('[data-zoom-menu]').click()
    await page.getByRole('button', {name, exact: true}).click()
}

async function zoomPercent(page) {
    return page.locator('.canvas-zoom').evaluate(group => {
        const field = group.querySelector('input')
        return field ? field.value : group.querySelector('[data-zoom-menu]').textContent.slice(0, -1)
    })
}

async function setZoom(page, percent) {
    const {x, y, width, height} = await page.locator('.center').boundingBox()
    const deltaY = -200 * Math.log(percent / Number(await zoomPercent(page)))
    if (deltaY) {
        await page.locator('#id-canvas').dispatchEvent('wheel', {
            ctrlKey: true,
            deltaY,
            clientX: x + width / 2,
            clientY: y + height / 2,
        })
    }

    assert.equal(await zoomPercent(page), String(percent))
}

async function choose(page, label, value) {
    await page.getByRole('combobox', {name: label, exact: true}).click()
    await page.getByRole('listbox').locator(`[role="option"][data-value="${value}"]`).click()
}

async function setGrid(page, value) {
    await page.getByRole('button', {name: 'Main menu'}).click()
    const grid = page.getByRole('switch', {name: 'Grid'})
    if (await grid.getAttribute('aria-checked') !== String(value === 'Dots')) {
        await grid.click()
    }

    await page.keyboard.press('Escape')
}

module.exports = {editor, openWidth, setWidth, saveCanvasPng, saveAllCanvases, boardPanel, command, choose, setGrid, zoomAction, zoomPercent, setZoom, drag: dragOnCanvas, mouseInput, getBrowser: () => browser}
