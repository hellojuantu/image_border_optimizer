#!/usr/bin/env node
const assert = require('node:assert/strict')
const {createHash} = require('node:crypto')
const {mkdir, mkdtemp, readFile, writeFile} = require('node:fs/promises')
const path = require('node:path')
const {chromium} = require('playwright-core')

async function verify(page, output) {
    const button = name => page.getByRole('button', {name, exact: true})
    const canvas = page.locator('#id-canvas')
    const preview = page.locator('.panel-canvas').first()
    const guide = page.locator('[aria-label="Getting started"]')
    const rectangle = page.getByRole('region', {name: 'Layers'}).getByRole('button', {name: 'Rectangle'})
    const draw = page.getByRole('group', {name: 'Drawing tools'}).getByRole('button', {name: 'Rectangle'})
    const errors = []
    const build = createHash('sha256')
    const files = new Map()
    page.on('pageerror', error => errors.push(error.message))
    page.setDefaultTimeout(5000)
    await page.route('**/*', async route => {
        const url = new URL(route.request().url())
        if (url.origin !== 'https://editor.test') {
            return route.abort()
        }

        const file = path.join('dist', url.pathname === '/' ? 'index.html' : url.pathname)
        const body = await readFile(file)
        files.set(file, body)
        return route.fulfill({path: file, body})
    })
    await page.goto('https://editor.test/')
    await page.locator('#id-loading-area.hide').waitFor({state: 'attached'})
    await preview.waitFor({state: 'attached'})
    await guide.waitFor()
    await canvas.waitFor()
    await draw.click({trial: true})
    assert.equal(await page.title(), 'Image Border Optimizer')
    assert.deepEqual(errors, [])
    for (const name of [...files.keys()].sort()) {
        build.update(name).update(files.get(name))
    }
    console.log('Ready', page.url(), build.digest('hex'))
    if (!output) {
        return
    }

    const capture = async name => {
        const prefix = path.join(output, name)
        await page.screenshot({path: prefix + '.png'})
        await writeFile(prefix + '.aria.txt', await page.locator('body').ariaSnapshot())
    }
    await capture('before')
    assert.ok(await preview.isHidden())
    assert.ok(await page.locator('#properties').isHidden())
    await button('Show panels').click()
    await guide.waitFor({state: 'hidden'})
    await preview.waitFor()
    await page.locator('.attr-container').waitFor()
    await button('Focus mode').waitFor()
    assert.ok(await button('Undo').isDisabled())
    await draw.click()
    const box = await canvas.boundingBox()
    await page.mouse.move(box.x + 460, box.y + 260)
    await page.mouse.down()
    await page.mouse.move(box.x + 640, box.y + 360, {steps: 8})
    await page.mouse.up()
    await rectangle.and(page.getByRole('button', {pressed: true})).waitFor()
    await capture('rectangle')
    const minimap = button('Minimap')
    const overview = page.getByRole('complementary', {name: 'Canvas overview'})
    assert.equal(await minimap.getAttribute('aria-pressed'), 'false')
    await minimap.click()
    await overview.waitFor()
    await capture('minimap')
    await page.keyboard.press('Escape')
    await overview.waitFor({state: 'hidden'})
    assert.equal(await minimap.getAttribute('aria-pressed'), 'false')
    const [download] = await Promise.all([page.waitForEvent('download'), button('Export PNG').click()])
    const file = path.join(output, 'export.png')
    await download.saveAs(file)
    const png = await readFile(file)
    assert.equal(download.suggestedFilename(), 'Whiteboard.png')
    assert.equal(png.toString('ascii', 1, 4), 'PNG')
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [220, 140])
    const pixel = await page.evaluate(async bytes => {
        const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], {type: 'image/png'}))
        const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')
        ctx.drawImage(image, 0, 0)
        return Array.from(ctx.getImageData(60, 21, 1, 1).data)
    }, Array.from(png))
    assert.deepEqual(pixel, [32, 33, 36, 255])
    const prompts = []
    page.on('dialog', async dialog => {
        prompts.push(dialog.type())
        await dialog.accept()
    })
    await page.reload()
    await rectangle.click()
    assert.deepEqual(prompts, [])
    const width = page.getByLabel('Shape width')
    assert.equal(await width.inputValue(), '180')
    await width.fill('120')
    await button('Select').click()
    await rectangle.click()
    assert.equal(await width.inputValue(), '120')
    await capture('restored-edit')
    const github = page.getByRole('link', {name: 'GitHub', exact: true})
    assert.ok(await github.isHidden())
    await button('Main menu').click()
    assert.equal(await github.getAttribute('href'), 'https://github.com/hellojuantu/image-border-optimizer')
    await capture('menu')
    await button('Settings').click()
    await page.getByRole('combobox', {name: 'Export mode'}).waitFor()
    await capture('settings')
    assert.deepEqual(errors, [])
    console.log('Exported PNG', download.suggestedFilename(), pixel)
}

async function main(mode) {
    assert.ok(['doctor', 'proof'].includes(mode), 'Use doctor or proof from the repository root')
    let output
    if (mode === 'proof') {
        await mkdir('.cache/verify', {recursive: true})
        output = await mkdtemp('.cache/verify/rectangle-')
        console.log('Evidence', output)
    }

    const browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || 'chrome'})
    try {
        const page = await browser.newPage({viewport: {width: 1600, height: 960}, deviceScaleFactor: 1})
        const tracing = page.context().tracing
        if (output) {
            await tracing.start({screenshots: true, snapshots: true})
        }

        try {
            await verify(page, output)
        } finally {
            if (output) {
                await tracing.stop({path: path.join(output, 'trace.zip')})
            }
        }
    } finally {
        await browser.close()
    }
}

main(process.argv[2]).catch(error => {
    console.error(error)
    process.exitCode = 1
})
