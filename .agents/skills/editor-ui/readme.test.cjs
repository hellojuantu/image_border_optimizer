const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile, writeFile} = require('node:fs/promises')
const {cartesian} = require('../../../test-support/cartesian.cjs')
const {editor} = require('../../../test-support/editor.cjs')

const viewport = {width: 1344, height: 984}

async function compareScreenshot(page, file, actual) {
    const markdown = await readFile('README.md', 'utf8')
    const url = 'https://editor.test/' + file
    await page.route(url, route => route.fulfill({path: file}))
    return page.evaluate(async ({markdown, url, actual}) => {
        const doc = new DOMParser().parseFromString(markdown, 'text/html')
        const picture = doc.querySelector('a[href="https://inktack.com/?demo=release"] picture')
        document.body.replaceChildren(picture)
        const image = picture.querySelector('img')
        await image.decode()
        if (image.currentSrc !== url) {
            throw new Error('README selected ' + image.currentSrc + ' instead of ' + url)
        }

        const current = await createImageBitmap(new Blob([Uint8Array.from(actual)], {type: 'image/png'}))
        const {width, height} = current
        if (image.naturalWidth !== width || image.naturalHeight !== height) {
            throw new Error('README image size differs from the editor capture. Run npm run screenshots:update')
        }

        const canvas = new OffscreenCanvas(width / 8, height / 8)
        const context = canvas.getContext('2d')
        context.imageSmoothingQuality = 'high'
        const pixels = source => {
            context.drawImage(source, 0, 0, canvas.width, canvas.height)
            return context.getImageData(0, 0, canvas.width, canvas.height).data
        }

        const saved = pixels(image), live = pixels(current)
        let changed = 0
        for (let i = 0; i < saved.length; i += 4) {
            const red = Math.abs(saved[i] - live[i])
            const green = Math.abs(saved[i + 1] - live[i + 1])
            const blue = Math.abs(saved[i + 2] - live[i + 2])
            if (Math.max(red, green, blue) > 32) {
                changed++
            }
        }

        return changed / (canvas.width * canvas.height)
    }, {markdown, url, actual: [...actual]})
}

for (const {colorScheme, entry} of cartesian({colorScheme: ['light', 'dark'], entry: ['direct', 'gallery']})) {
    test(`README release screenshot matches the editor [${colorScheme}, ${entry}]`, async t => {
        const page = await editor(t, null, {viewport, colorScheme, deviceScaleFactor: 1})
        if (entry === 'direct') {
            await page.goto('https://editor.test/?demo=release')
        } else {
            await page.getByRole('link', {name: 'Browse examples'}).click()
            await page.getByRole('link', {name: 'Release flow'}).click()
        }

        await page.getByRole('button', {name: 'Prototype', pressed: true, exact: true}).waitFor()
        const panel = await page.locator('.attr-container').boundingBox()
        assert.equal(panel.x + panel.width, viewport.width - 16)
        const actions = await page.getByRole('group', {name: 'Actions', exact: true}).boundingBox()
        assert.ok(actions.y + actions.height <= panel.y + panel.height)
        const file = 'doc/images/release-' + colorScheme + '.png'
        const actual = await page.screenshot({animations: 'disabled'})
        if (entry === 'direct' && process.execArgv.includes('--test-update-snapshots')) {
            await writeFile(file, actual)
        }

        const difference = await compareScreenshot(page, file, actual)
        assert.ok(difference < 0.01, `${file} differs by ${(difference * 100).toFixed(2)}% of tiles. Review npm run screenshots:update`)
    })
}
