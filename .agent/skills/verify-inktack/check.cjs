#!/usr/bin/env node
const assert = require('node:assert/strict')
const {waitForPreviews} = require('./gallery.cjs')
const {featureMap} = require('./feature-map.cjs')
const {suites, run} = require('./suites.cjs')
const {drive, help} = require('./drive.cjs')
const {createHash} = require('node:crypto')
const {mkdir, mkdtemp, readFile, writeFile} = require('node:fs/promises')
const path = require('node:path')
const {chromium} = require('playwright-core')

async function checkExport(page, output, name, width, height, filename = 'Whiteboard.png', inset = 20) {
    await page.locator('.image-active').getByRole('button', {name: 'Export canvas'}).click()
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    assert.equal(await dialog.getByRole('button', {name: 'Canvas', exact: true}).getAttribute('aria-pressed'), 'true')
    const [download] = await Promise.all([
        page.waitForEvent('download'),
        dialog.getByRole('button', {name: 'Save PNG'}).click(),
    ])

    const file = path.join(output, name + '.png')
    await download.saveAs(file)
    assert.equal(download.suggestedFilename(), filename)
    const png = await readFile(file)
    assert.equal(png.toString('ascii', 1, 4), 'PNG')
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [width, height], file)
    const mismatch = await page.evaluate(async ({bytes, inset}) => {
        const image = await createImageBitmap(new Blob([Uint8Array.from(bytes)], {type: 'image/png'}))
        const {width, height} = image
        const ctx = new OffscreenCanvas(width, height).getContext('2d')
        ctx.drawImage(image, 0, 0)
        const pixels = ctx.getImageData(0, 0, width, height).data
        const graphite = [32, 33, 36, 255], paper = [255, 255, 255, 255]
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const edge = Math.min(x, y, width - x - 1, height - y - 1)
                const onBorder = edge === inset || edge === inset + 1
                const expected = onBorder ? graphite : paper
                const start = 4 * (y * width + x)
                if (expected.some((value, i) => pixels[start + i] !== value)) {
                    return {x, y, expected, actual: [...pixels.slice(start, start + 4)]}
                }
            }
        }

        return null
    }, {bytes: [...png], inset})

    assert.deepEqual(mismatch, null, file)
    console.log('Verified', file, width, height)
}

async function checkTheme(page, scheme) {
    await page.waitForFunction(scheme => {
        const tools = document.querySelector('[aria-label="Drawing tools"]')
        const color = getComputedStyle(tools).backgroundColor
        const rgb = color.match(/^rgb\((\d+), (\d+), (\d+)\)$/)
        return rgb && rgb.slice(1).every(value => scheme === 'dark' ? Number(value) < 128 : Number(value) > 128)
    }, scheme)
}

async function checkInk(page, x, top, scheme) {
    const paperOffset = 8
    const clip = {x, y: top - paperOffset, width: 1, height: paperOffset + 2}
    const png = await page.screenshot({clip})
    const [paper, ink] = await page.evaluate(async bytes => {
        const image = await createImageBitmap(new Blob([Uint8Array.from(bytes)], {type: 'image/png'}))
        const ctx = new OffscreenCanvas(1, image.height).getContext('2d')
        ctx.drawImage(image, 0, 0)
        return [0, image.height - 1].map(y => ctx.getImageData(0, y, 1, 1).data[0])
    }, [...png])

    assert.ok((scheme === 'dark' ? ink - paper : paper - ink) > 128, JSON.stringify({scheme, paper, ink}))
}

async function verify(page, scheme, output, steps) {
    const button = name => page.getByRole('button', {name, exact: true})
    const canvas = page.locator('#id-canvas')
    const row = page.locator('.image-block')
    const guide = page.getByRole('complementary', {name: 'Getting started'})
    const rectangle = page.getByRole('region', {name: 'Layers'}).getByRole('button', {name: 'Rectangle'})
    const draw = page.getByRole('group', {name: 'Drawing tools'}).getByRole('button', {name: 'Rectangle'})
    const errors = []
    const build = createHash('sha256')
    const files = new Map()
    page.on('pageerror', error => errors.push(error.message))
    page.on('dialog', async dialog => {
        errors.push(dialog.type())
        await dialog.accept()
    })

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
    await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
    await row.waitFor({state: 'attached'})
    await guide.waitFor()
    await canvas.waitFor()
    await draw.click({trial: true})
    assert.equal(await page.title(), 'InkTack')
    assert.deepEqual(errors, [])
    for (const name of [...files.keys()].sort()) {
        build.update(name).update(files.get(name))
    }

    const fingerprint = build.digest('hex')
    console.log('Ready', page.url(), fingerprint, scheme)
    if (!output) {
        return fingerprint
    }

    if (steps) {
        await drive(page, output, steps)
        assert.deepEqual(errors, [])
        return fingerprint
    }

    const capture = async name => {
        await page.locator('.message-content.success').first().waitFor({state: 'hidden'})
        const prefix = path.join(output, name)
        await page.screenshot({path: prefix + '.png', animations: 'disabled'})
        await writeFile(prefix + '.aria.txt', await page.locator('body').ariaSnapshot())
    }

    await capture('before')
    await checkTheme(page, scheme)
    assert.ok(await row.isHidden())
    assert.ok(await page.locator('.attr-container').isHidden())
    assert.ok(await button('Canvases and layers').isHidden())
    assert.ok(await button('Undo').isDisabled())
    const menu = page.locator('#file-menu')
    const grid = menu.getByRole('switch', {name: 'Grid'})
    const paper = menu.getByRole('button', {name: 'Background'})
    await button('Main menu').click()
    assert.equal(await paper.getAttribute('value'), '#ffffff')
    assert.equal(await grid.getAttribute('aria-checked'), 'false')
    await grid.click()
    await page.keyboard.press('Escape')
    await menu.waitFor({state: 'hidden'})
    await draw.click()
    assert.ok(await row.isHidden())
    assert.ok(await button('Canvases and layers').isHidden())
    const box = await canvas.boundingBox()
    const drag = async (x, y, endX, endY) => {
        await page.mouse.move(box.x + x, box.y + y)
        await page.mouse.down()
        await page.mouse.move(box.x + endX, box.y + endY, {steps: 8})
        await page.mouse.up()
    }

    const cx = 550, cy = 310
    const halfWidth = 90, halfHeight = 50
    await drag(cx - halfWidth, cy - halfHeight, cx + halfWidth, cy + halfHeight)
    await page.reload()
    await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
    assert.equal(await rectangle.count(), 1, 'New rectangle missing on immediate reload')
    await guide.waitFor({state: 'hidden'})
    await row.waitFor()
    const layers = button('Canvases and layers')
    await layers.click()
    await row.waitFor({state: 'hidden'})
    await layers.click()
    await row.waitFor()
    assert.ok(await row.getByRole('button', {name: 'Export canvas'}).isVisible())
    assert.ok(await row.getByRole('button', {name: 'Delete canvas'}).isHidden())
    assert.equal(await row.locator('canvas').count(), 0)
    assert.equal(await button('Whiteboard.png').getAttribute('aria-current'), 'true')
    await capture('panels')
    await rectangle.click()
    const selected = rectangle.and(page.getByRole('button', {pressed: true}))
    await selected.waitFor()
    const style = page.getByRole('form', {name: 'Rectangle'})
    await style.waitFor()
    assert.ok(await style.getByRole('spinbutton').isHidden())
    await capture('rectangle')
    await checkExport(page, output, 'export', 220, 140)

    const handleOffset = halfHeight + 24
    const rotatedTop = cy - halfWidth
    await page.keyboard.down('Shift')
    await drag(cx, cy - handleOffset, cx + handleOffset, cy)
    await page.keyboard.up('Shift')
    await capture('rotated')
    await checkExport(page, output, 'rotated-export', 140, 220)

    const minimap = button('Minimap')
    const overview = page.getByRole('complementary', {name: 'Canvas overview'})
    assert.equal(await minimap.getAttribute('aria-pressed'), 'false')
    await minimap.click()
    await overview.waitFor()
    await capture('minimap')
    await page.keyboard.press('Escape')
    await overview.waitFor({state: 'hidden'})
    assert.equal(await minimap.getAttribute('aria-pressed'), 'false')

    const github = page.getByRole('link', {name: 'GitHub', exact: true})
    const theme = page.getByRole('radiogroup', {name: 'Theme'})
    const radio = name => theme.getByRole('radio', {name, exact: true})
    const opposite = scheme === 'light' ? 'dark' : 'light'
    const choice = opposite === 'dark' ? 'Dark' : 'Light'
    assert.ok(await github.isHidden())
    await button('Main menu').click()
    await github.waitFor()
    assert.equal(await github.getAttribute('href'), 'https://github.com/hellojuantu/InkTack')
    assert.ok(await radio('System').isChecked())
    await capture('menu')
    await checkInk(page, box.x + cx, box.y + rotatedTop, scheme)
    await radio(choice).check()
    await checkTheme(page, opposite)
    await capture('override')
    await checkInk(page, box.x + cx, box.y + rotatedTop, opposite)
    await page.reload()
    await rectangle.waitFor()
    await checkTheme(page, opposite)
    await canvas.click({position: {x: cx, y: rotatedTop + 1}})
    await selected.waitFor()
    await checkExport(page, output, 'restored-export', 140, 220)
    await drag(cx - halfHeight, cy + halfWidth, cx - halfHeight, cy + halfWidth - 60)
    await canvas.click({position: {x: 800, y: 450}})
    await style.waitFor({state: 'hidden'})
    await rectangle.click()
    await selected.waitFor()
    await capture('restored-edit')
    await checkExport(page, output, 'edited-export', 140, 160)

    await button('Main menu').click()
    assert.ok(await radio(choice).isChecked())
    assert.equal(await grid.getAttribute('aria-checked'), 'true')
    await radio('System').check()
    await checkTheme(page, scheme)
    await page.emulateMedia({colorScheme: opposite})
    await checkTheme(page, opposite)
    await page.emulateMedia({colorScheme: scheme})
    await checkTheme(page, scheme)
    await button('Settings').click()
    await page.getByRole('combobox', {name: 'Export mode'}).waitFor()
    await capture('settings')
    await button('Cancel').click()
    await button('Main menu').click()
    await button('New canvas').click()
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button('Insert image').click()])
    await chooser.setFiles(path.resolve(output, 'export.png'))
    await page.locator('.layer-label').getByText('export.png', {exact: true}).waitFor()
    await capture('import')
    await checkExport(page, output, 'import-export', 260, 180, 'Canvas 2.png', 40)
    await button('Main menu').click()
    await theme.waitFor()
    assert.ok(await paper.isVisible())
    assert.ok(await grid.isVisible())
    await page.getByRole('link', {name: 'Examples', exact: true}).click()
    const gallery = page.getByRole('dialog', {name: 'Examples'})
    await gallery.locator('canvas').first().waitFor()
    assert.equal(await gallery.getByRole('link').count(), 33)
    await waitForPreviews(page)
    await capture('gallery')
    await gallery.getByRole('link', {name: 'Release flow'}).click()
    await page.waitForURL('https://editor.test/?demo=release')
    await page.locator('.layer-label[aria-pressed=true]').first().waitFor()
    await capture('example')

    await canvas.dispatchEvent('wheel', {deltaX: 5000})
    const back = button('Return to content')
    await back.waitFor()
    await page.keyboard.press('Control+f')
    const find = page.getByRole('search', {name: 'Find on canvas'})
    await find.getByRole('searchbox').fill('Publish')
    await back.waitFor({state: 'hidden'})
    assert.equal(await find.getByRole('status').innerText(), '1 of 1')
    await capture('find')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Control+Shift+e')
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    await dialog.getByRole('button', {name: 'Transparent'}).click()
    await dialog.getByRole('button', {name: '2×'}).click()
    assert.equal(await dialog.getByRole('status').innerText(), '460 × 248 px')
    await capture('selection-preview')
    const [download] = await Promise.all([
        page.waitForEvent('download'),
        dialog.getByRole('button', {name: 'Save PNG'}).click(),
    ])

    const file = path.join(output, 'selection.png')
    await download.saveAs(file)
    const samples = await page.evaluate(async bytes => {
        const image = await createImageBitmap(new Blob([Uint8Array.from(bytes)], {type: 'image/png'}))
        const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')
        ctx.drawImage(image, 0, 0)
        return [image.width, image.height, ...[0, 42, 60].map(x => [...ctx.getImageData(x, 80, 1, 1).data])]
    }, [...await readFile(file)])

    assert.deepEqual(samples, [460, 248, [0, 0, 0, 0], [22, 131, 91, 255], [214, 244, 228, 255]], file)
    console.log('Verified', file, 'transparent 2× selection')
    await dialog.waitFor({state: 'hidden'})
    await page.keyboard.press('Control+Shift+e')
    await dialog.getByRole('button', {name: 'SVG', exact: true}).click()
    await dialog.getByRole('button', {name: 'Transparent'}).click()
    const markup = await dialog.getByAltText('SVG preview').evaluate(async image => {
        await image.decode()
        return (await fetch(image.src)).text()
    })

    await capture('svg-preview')
    const [vector] = await Promise.all([
        page.waitForEvent('download'),
        dialog.getByRole('button', {name: 'Save SVG'}).click(),
    ])

    const svgFile = path.join(output, 'selection.svg')
    await vector.saveAs(svgFile)
    assert.equal(await readFile(svgFile, 'utf8'), markup)
    const selection = await page.evaluate(source => {
        const doc = new DOMParser().parseFromString(source, 'image/svg+xml')
        const {width, height} = doc.documentElement.viewBox.baseVal
        return [width, height, doc.querySelectorAll('rect').length, doc.querySelector('text').textContent, doc.querySelectorAll('image').length]
    }, markup)

    assert.deepEqual(selection, [230, 124, 1, 'Publish', 0])
    console.log('Verified', svgFile, 'transparent SVG selection')
    assert.deepEqual(errors, [])
    return fingerprint
}

async function main(mode) {
    if (mode === 'map' || mode === 'proof') {
        const pages = featureMap(__dirname, Object.values(suites()).flat())
        if (mode === 'map') {
            console.log(JSON.stringify(pages, null, 2))
            return
        }
    }

    if (mode === 'list') {
        console.log(JSON.stringify(suites(), null, 2))
        return
    }

    if (mode === 'run') {
        return run(process.argv.slice(3))
    }

    if (!mode || mode === '--help') {
        console.log('From the repository root after npm run build:\n' +
            '  doctor                 Check the local build in light and dark Chrome sessions\n' +
            '  map                    Check feature guides and print their commands as JSON\n' +
            '  list                   Print feature groups and test files as JSON\n' +
            '  run GROUP...           Run the union of named groups, for example run history import\n' +
            '  proof                  Capture both themes and run every editor group\n\n' + help)

        return
    }

    assert.ok(['doctor', 'proof', 'drive'].includes(mode), 'Unknown command. See check.cjs --help')
    let output
    const steps = mode === 'drive' ? process.argv.slice(3) : null
    if (steps && !steps.length) {
        throw new Error(help)
    }

    if (mode === 'proof' || steps) {
        await mkdir('.cache/verify', {recursive: true})
        output = await mkdtemp('.cache/verify/' + mode + '-')
        console.log('Evidence', output)
        if (steps) {
            await writeFile(path.join(output, 'steps.json'), JSON.stringify(steps))
        }
    }

    const browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || 'chrome'})
    try {
        let fingerprint
        for (const colorScheme of steps ? ['light'] : ['light', 'dark']) {
            const page = await browser.newPage({viewport: {width: 1600, height: 960}, deviceScaleFactor: 1, colorScheme})
            const tracing = page.context().tracing
            const dir = output && path.join(output, colorScheme)
            if (dir) {
                await mkdir(dir)
                await tracing.start({screenshots: true, snapshots: true})
            }

            try {
                const current = await verify(page, colorScheme, dir, steps)
                assert.equal(current, fingerprint ?? current, 'Build changed between sessions')
                fingerprint = current
            } finally {
                if (dir) {
                    await tracing.stop({path: path.join(dir, 'trace.zip')})
                }

                await page.close()
            }
        }
    } finally {
        await browser.close()
    }

    if (mode === 'proof') {
        for (const name of ['export.png', 'rotated-export.png', 'restored-export.png', 'edited-export.png', 'import-export.png', 'selection.png', 'selection.svg']) {
            const [light, dark] = await Promise.all(['light', 'dark'].map(theme => readFile(path.join(output, theme, name))))
            assert.ok(light.equals(dark), name + ' changed with the editor theme')
        }

        run()
    }
}

main(process.argv[2]).catch(error => {
    console.error(error)
    process.exitCode = 1
})
