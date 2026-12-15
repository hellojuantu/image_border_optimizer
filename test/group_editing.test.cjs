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

for (const {member, label} of cartesian({
    member: [
        {x: 360, index: 2, positions: [180, 180, 310]},
        {x: 540, index: 1, positions: [180, 310, 180]},
    ],
    label: ['Member', 'Two\nlines'],
})) {
    test(`double-click enters one group level at a time before editing a label [${member.x}, ${JSON.stringify(label)}]`, async t => {
        const page = await group(t, true)
        await page.mouse.dblclick(member.x, 220)
        assert.equal(await selected(page), 2)
        await page.mouse.dblclick(member.x, 220)
        assert.equal(await selected(page), 1)
        assert.ok(await page.locator('#id-text').isHidden())
        await drag(page, [member.x, 220], [member.x, 350])
        const original = await layers(page)
        assert.deepEqual(original.map(shape => shape.y), member.positions)
        await page.mouse.dblclick(member.x, 350)
        await page.locator('#id-text').fill(label)
        await page.keyboard.press('Escape')
        assert.equal(await selected(page), 1)
        await page.keyboard.press('Escape')
        await page.mouse.click(member.x, 350)
        assert.equal(await selected(page), 3)
        const saved = await layers(page)
        assert.equal(saved[member.index].label.text, label)
        assert.deepEqual(saved.map(shape => shape.groupIds), original.map(shape => shape.groupIds))
    })
}

for (const {outline, grouped} of cartesian({
    outline: ['r', 'o'],
    grouped: [false, true],
})) {
    test(`double-click edits visible text through a hollow group [outline=${outline}, grouped=${grouped}]`, async t => {
        const page = await editor(t)
        const input = page.locator('#id-text')
        await page.mouse.dblclick(340, 220)
        await input.fill('Visible')
        await input.press('Escape')
        if (grouped) {
            await page.keyboard.press('r')
            await drag(page, [875, 180], [975, 260])
            await page.keyboard.press('Control+a')
            await page.keyboard.press('Control+g')
        }

        await page.keyboard.press(outline)
        await drag(page, [300, 160], [500, 300])
        await page.keyboard.press('r')
        await drag(page, [600, 160], [800, 300])
        await page.locator('#id-canvas').click({position: {x: 300, y: 230}, modifiers: ['Shift']})
        await page.keyboard.press('Control+g')
        await page.keyboard.press('Escape')
        await page.mouse.click(360, 230)
        const before = await layers(page)
        if (grouped) {
            await page.mouse.dblclick(360, 230)
            assert.ok(await input.isHidden())
            assert.deepEqual(await page.locator('.canvas-objects button[aria-pressed=true]').allTextContents(), ['Visible'])
        }

        await page.mouse.dblclick(360, 230)
        assert.equal(await input.innerText(), 'Visible')
        await input.fill('Edited')
        await input.press('Escape')
        before.at(-1).text = 'Edited'
        assert.deepEqual(await layers(page), before)
    })
}

const members = [
    {left: 320, sibling: 500, siblingIndex: 0},
    {left: 500, sibling: 320, siblingIndex: 1},
]

for (const {member, key} of cartesian({
    member: members,
    key: ['Delete', 'Backspace'],
})) {
    test(`group editing permits sibling selection and deletes only the chosen member [${member.sibling}, ${key}]`, async t => {
        const page = await group(t)
        await page.mouse.dblclick(member.left + 40, 220)
        assert.equal(await selected(page), 1)
        await page.mouse.click(member.sibling, 220)
        assert.equal(await page.locator('.canvas-objects button').nth(member.siblingIndex).getAttribute('aria-pressed'), 'true')
        assert.equal(await selected(page), 1)
        await page.keyboard.press(key)
        await page.locator('.canvas-objects button').nth(1).waitFor({state: 'detached'})
        const remaining = await layers(page)
        assert.equal(remaining[0].x, member.left)
        assert.deepEqual(remaining[0].groupIds, [])
        await page.keyboard.press('Control+z')
        await page.mouse.click(member.left, 220)
        assert.equal(await selected(page), 2)
    })
}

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

for (const {member, key} of cartesian({
    member: members,
    key: ['Control', 'Meta'],
})) {
    test(`duplicates inside a group stay in that group, clipboard copies leave it [${member.left}, ${key}]`, async t => {
        const page = await group(t)
        await page.mouse.dblclick(member.left + 40, 220)
        assert.equal(await selected(page), 1)
        await page.keyboard.press(`${key}+d`)
        assert.equal(await selected(page), 1)
        const duplicated = await layers(page)
        assert.equal(duplicated.length, 3)
        assert.equal(duplicated[0].x, member.left + 16)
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
        await page.mouse.click(member.sibling, 220)
        assert.equal(await selected(page), 3)
    })
}

for (const {member, nested} of cartesian({
    member: members,
    nested: [false, true],
})) {
    test(`locking while editing a member protects the entire group across reload and select all [${member.left}, nested=${nested}]`, async t => {
        const page = await group(t, nested)
        const positions = nested ? [680, 500, 320] : [500, 320]
        await page.mouse.dblclick(member.left + 40, 220)
        if (nested) {
            await page.mouse.dblclick(member.left + 40, 220)
        }

        assert.equal(await selected(page), 1)
        await page.keyboard.press('Control+Shift+l')
        assert.equal(await page.locator('[aria-description="Locked"]').count(), positions.length)
        await page.reload()
        await page.locator('.canvas-objects button').nth(1).waitFor()
        await drag(page, [member.sibling + 40, 220], [member.sibling + 140, 320])
        await page.keyboard.press('Control+a')
        assert.equal(await selected(page), 0)
        assert.deepEqual((await layers(page)).map(shape => shape.x), positions)
    })
}

for (const {outside, action} of cartesian({
    outside: [[650], [650, 820]],
    action: ['Bring forward', 'Bring to front'],
})) {
    test(`member reordering stays inside its parent and Escape restores outside moves [${outside.length} outside, ${action}]`, async t => {
        const page = await group(t)
        for (const x of outside) {
            await page.keyboard.press('o')
            await drag(page, [x, 160], [x + 120, 280])
        }

        const front = outside.toReversed()
        await page.mouse.dblclick(320, 220)
        const move = page.getByRole('button', {name: action})
        await move.click()
        assert.deepEqual((await layers(page)).map(shape => shape.x), [...front, 320, 500])
        await move.click()
        assert.deepEqual((await layers(page)).map(shape => shape.x), [...front, 320, 500])
        await page.keyboard.press('Escape')
        await page.mouse.click(320, 220)
        assert.ok(await move.isEnabled())
        await move.click()
        const toEdge = action === 'Bring to front'
        const expected = [...front]
        expected.splice(toEdge ? 0 : front.length - 1, 0, 320, 500)
        assert.deepEqual((await layers(page)).map(shape => shape.x), expected)
    })
}

for (const {original, cleared} of cartesian({
    original: ['Original', 'Original\nLine'],
    cleared: ['', '   '],
})) {
    test(`deleting text by emptying the editor and removing a redundant group is one undo step [${JSON.stringify(original)}, ${JSON.stringify(cleared)}]`, async t => {
        const page = await editor(t)
        await page.mouse.dblclick(340, 200)
        const input = page.locator('#id-text')
        await input.fill(original)
        await input.press('Escape')
        await page.keyboard.press('r')
        await drag(page, [500, 170], [620, 270])
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        await page.mouse.dblclick(350, 210)
        await page.keyboard.press('Enter')
        await input.fill(cleared)
        await input.press('Escape')
        await page.locator('.canvas-objects button').nth(1).waitFor({state: 'detached'})
        assert.deepEqual((await layers(page))[0].groupIds, [])
        await page.keyboard.press('Control+z')
        assert.equal((await layers(page))[1]?.text, original)
    })
}

for (const {nested, x} of cartesian({
    nested: [false, true],
    x: [360, 320],
})) {
    test(`Alt-double-click over a group creates free text without entering the group [nested=${nested}, x=${x}]`, async t => {
        const page = await group(t, nested)
        await page.keyboard.down('Alt')
        await page.mouse.dblclick(x, 220)
        await page.keyboard.up('Alt')
        assert.ok(await page.getByRole('textbox', {name: 'Text', exact: true}).isVisible())
    })
}
