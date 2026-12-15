const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag} = require('../test-support/editor.cjs')

async function center(canvas, offset = 0) {
    return canvas.evaluate(async (element, dx) => {
        await new Promise(requestAnimationFrame)
        const {width, height} = element
        return Array.from(element.getContext('2d').getImageData(width / 2 + dx, height / 2, 1, 1).data)
    }, offset)
}

async function labelArrow(page, direction) {
    await page.getByRole('button', {name: 'Main menu'}).click()
    await page.getByRole('button', {name: 'Background', exact: true}).click()
    const code = page.getByLabel('Hex color')
    await code.fill('#aaddcc')
    await code.press('Enter')
    await page.keyboard.press('Escape')
    await page.keyboard.press('a')
    const rightward = direction === 'right'
    const [from, to] = rightward ? [440, 840] : [840, 440]
    await drag(page, [from, 360], [to, 360])
    await page.keyboard.press('Enter')
    return page.locator('#id-text')
}

for (const {direction, offset} of cartesian({
    direction: ['right', 'left'],
    offset: [-24, 24],
})) {
    test(`a label clips only the ${direction} arrow during editing and in the dark overview, crossing offset ${offset}`, async t => {
        const page = await editor(t)
        const canvas = page.locator('#id-canvas')
        await page.keyboard.press('l')
        await drag(page, [640 + offset, 310], [640 + offset, 410])
        await page.keyboard.press('Escape')
        const crossing = await center(canvas, offset)
        const input = await labelArrow(page, direction)
        await input.fill('I')
        assert.equal((await center(canvas, -offset))[3], 255)
        await input.fill('I            I')
        assert.equal((await center(canvas, -offset))[3], 0)
        assert.equal(await input.evaluate(element => getComputedStyle(element).backgroundImage), 'none')
        await input.press('Escape')
        await page.keyboard.press('Escape')
        assert.equal((await center(canvas))[3], 0)
        assert.deepEqual(await center(canvas, offset), crossing)
        assert.equal((await center(canvas, 100))[3], 255)

        await page.emulateMedia({colorScheme: 'dark'})
        await page.getByTitle('Minimap').click()
        const map = page.locator('.minimap canvas')
        assert.deepEqual(await center(map), await center(map, 60))
    })
}
