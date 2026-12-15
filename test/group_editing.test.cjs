const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag} = require('../test-support/editor.cjs')

const selected = page => page.locator('.canvas-objects button[aria-pressed=true]').count()
async function layers(page) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')])
    const buffer = await readFile(await download.path())
    return JSON.parse(buffer.subarray(4, 4 + buffer.readUInt32BE(0))).layers
}

async function group(t, nested = false) {
    const page = await editor(t)
    for (const x of nested ? [320, 500, 680] : [320, 500]) {
        await page.keyboard.press('r')
        await drag(page, [x, 180], [x + 100, 260])
        if (x > 320) {
            await page.keyboard.press('Control+a')
            await page.keyboard.press('Control+g')
        }
    }

    return page
}

test('double-click enters one group level at a time before editing a label', async t => {
    const page = await group(t, true)
    await page.mouse.dblclick(360, 220)
    assert.equal(await selected(page), 2)
    await page.mouse.dblclick(360, 220)
    assert.equal(await selected(page), 1)
    assert.ok(await page.locator('#id-text').isHidden())
    await drag(page, [360, 220], [360, 350])
    const original = await layers(page)
    assert.deepEqual(original.map(shape => shape.y), [180, 180, 310])
    await page.mouse.dblclick(360, 350)
    await page.locator('#id-text').fill('Member')
    await page.keyboard.press('Escape')
    assert.equal(await selected(page), 1)
    await page.keyboard.press('Escape')
    await page.mouse.click(360, 350)
    assert.equal(await selected(page), 3)
    const saved = await layers(page)
    assert.equal(saved[2].label.text, 'Member')
    assert.deepEqual(saved.map(shape => shape.groupIds), original.map(shape => shape.groupIds))
})

test('group editing permits sibling selection and deletes only the chosen member', async t => {
    const page = await group(t)
    await page.mouse.dblclick(360, 220)
    assert.equal(await selected(page), 1)
    await page.mouse.click(500, 220)
    assert.equal(await page.locator('.canvas-objects button').first().getAttribute('aria-pressed'), 'true')
    assert.equal(await selected(page), 1)
    await page.keyboard.press('Delete')
    await page.locator('.canvas-objects button').nth(1).waitFor({state: 'detached'})
    const remaining = await layers(page)
    assert.equal(remaining[0].x, 320)
    assert.deepEqual(remaining[0].groupIds, [])
    await page.keyboard.press('Control+z')
    await page.mouse.click(320, 220)
    assert.equal(await selected(page), 2)
})

for (const {key, nested} of cartesian({
    key: ['Control', 'Meta'],
    nested: [false, true],
})) {
    test(`${key}-click through a locked layer deletes only the covered group member with nested=${nested}`, async t => {
        const page = await group(t, nested)
        const remaining = nested ? [370, 680, 500] : [370, 500]
        await page.keyboard.press('o')
        await drag(page, [370, 170], [470, 270])
        await page.getByRole('button', {name: 'Fill Sky'}).click()
        await page.keyboard.press('Control+Shift+l')
        await page.keyboard.press('Escape')
        await page.locator('#id-canvas').click({position: {x: 420, y: 220}, modifiers: [key]})
        assert.equal(await selected(page), 1)
        await page.keyboard.press('Delete')
        assert.deepEqual((await layers(page)).map(shape => shape.x), remaining)
        await page.keyboard.press('Control+z')
        assert.deepEqual((await layers(page)).map(shape => shape.x), [...remaining, 320])
    })
}

test('duplicates inside a group stay in that group, clipboard copies leave it', async t => {
    const page = await group(t)
    await page.mouse.dblclick(360, 220)
    assert.equal(await selected(page), 1)
    await page.keyboard.press('Control+d')
    assert.equal(await selected(page), 1)
    const duplicated = await layers(page)
    assert.equal(duplicated.length, 3)
    assert.ok(duplicated.every(shape => shape.groupIds[0] === duplicated[0].groupIds[0]))
    await page.evaluate(() => {
        const clipboardData = new DataTransfer()
        for (const type of ['copy', 'paste']) {
            document.body.dispatchEvent(new ClipboardEvent(type, {clipboardData, bubbles: true, cancelable: true}))
        }
    })

    const pasted = await layers(page)
    assert.equal(pasted.length, 4)
    assert.deepEqual(pasted[0].groupIds, [])
    await page.keyboard.press('Escape')
    await page.mouse.click(500, 220)
    assert.equal(await selected(page), 3)
})

test('locking while editing a member protects the entire group across reload and select all', async t => {
    const page = await group(t)
    await page.mouse.dblclick(360, 220)
    await page.keyboard.press('Control+Shift+l')
    assert.equal(await page.locator('[aria-description="Locked"]').count(), 2)
    await page.reload()
    await page.locator('.canvas-objects button').nth(1).waitFor()
    await drag(page, [540, 220], [640, 320])
    await page.keyboard.press('Control+a')
    assert.equal(await selected(page), 0)
    assert.deepEqual((await layers(page)).map(shape => shape.x), [500, 320])
})

test('member reordering stays inside its parent and Escape restores outside moves', async t => {
    const page = await group(t)
    await page.keyboard.press('o')
    await drag(page, [650, 160], [770, 280])
    await page.mouse.dblclick(320, 220)
    const move = page.getByRole('button', {name: 'Bring forward'})
    await move.click()
    assert.deepEqual((await layers(page)).map(shape => shape.x), [650, 320, 500])
    assert.ok(await move.isDisabled())
    await page.keyboard.press('Escape')
    await page.mouse.click(320, 220)
    assert.ok(await move.isEnabled())
    await move.click()
    assert.deepEqual((await layers(page)).map(shape => shape.x), [320, 500, 650])
})

test('deleting text by emptying the editor and removing a redundant group is one undo step', async t => {
    const page = await editor(t)
    await page.mouse.dblclick(340, 200)
    const input = page.locator('#id-text')
    await input.fill('Original')
    await input.press('Escape')
    await page.keyboard.press('r')
    await drag(page, [500, 170], [620, 270])
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Control+g')
    await page.mouse.dblclick(350, 210)
    await page.keyboard.press('Enter')
    await input.fill('')
    await input.press('Escape')
    await page.locator('.canvas-objects button').nth(1).waitFor({state: 'detached'})
    assert.deepEqual((await layers(page))[0].groupIds, [])
    await page.keyboard.press('Control+z')
    assert.equal((await layers(page))[1]?.text, 'Original')
})

test('Alt-double-click over a group creates free text without entering the group', async t => {
    const page = await group(t)
    await page.keyboard.down('Alt')
    await page.mouse.dblclick(360, 220)
    await page.keyboard.up('Alt')
    assert.ok(await page.getByRole('textbox', {name: 'Text', exact: true}).isVisible())
})
