const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {openRuntime} = require('../test-support/runtime.cjs')
const {bindView} = require('@inktack/gen-optimizer')
const {editor, drag, command} = require('../test-support/editor.cjs')

for (const {reuse, selected} of cartesian({
    reuse: [true, false],
    selected: [true, false],
})) {
    test(`a view applies initial and changed fields independently, reuse=${reuse} selected=${selected}`, () => {
        const writes = []
        const render = bindView({
            name: value => writes.push(['name', value]),
            selected: value => writes.push(['selected', value]),
        })

        const values = {name: undefined, selected: false}
        render(values)
        render({selected: true})
        const next = reuse ? values : {}
        next.name = 'Draft'
        next.selected = selected
        render(next)
        render(next)
        const expected = [['name', undefined], ['selected', false], ['selected', true], ['name', 'Draft']]
        if (!selected) {
            expected.push(['selected', false])
        }

        assert.deepEqual(writes, expected)
    })
}

for (const {tool, index} of cartesian({
    tool: ['o', 'd'],
    index: [0, 1],
})) {
    test(`selection and locking only write to changed layer fields [${tool}, row=${index}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [340, 160], [460, 270])
        await page.keyboard.press(tool)
        await drag(page, [600, 190], [720, 320])

        const changes = await page.locator('.canvas-objects').evaluate((list, index) => {
            const selected = list.children[index]
            const sibling = list.children[1 - index]
            if (index) {
                selected.click()
            }

            const observer = new MutationObserver(() => {})
            observer.observe(list, {subtree: true, attributes: true, childList: true})
            selected.click()
            const repeated = observer.takeRecords().length
            document.querySelector('[aria-label="Lock"]').click()
            const writes = observer.takeRecords().map(record => [record.target === selected, record.attributeName])
            observer.disconnect()
            return {repeated, writes, sibling: sibling.getAttribute('aria-pressed')}
        }, index)

        assert.deepEqual(changes, {repeated: 0, writes: [[true, 'aria-description']], sibling: 'false'})
    })
}

for (const {field, rows} of cartesian({
    field: ['input', 'textarea'],
    rows: [['first', 'second'], ['first', 'second', 'third']],
})) {
    test(`reordering a focused row keeps its input when moveBefore is unavailable [${field}, ${rows.length} rows]`, async t => {
        const page = await openRuntime(t)
        const result = await page.evaluate(async ({field, rows}) => {
            const {GenList} = await import('/index.js')
            const parent = document.createElement('div')
            document.body.append(parent)
            parent.moveBefore = undefined
            const list = new GenList(parent, {
                create: () => {
                    const row = document.createElement('div')
                    row.append(document.createElement(field))
                    return row
                },
                update: (row, key) => row.title = key,
            })

            list.render(rows)
            const input = parent.lastChild.firstChild
            input.value = 'Draft'
            input.focus()
            list.render([rows.at(-1), ...rows.slice(0, -1)])
            return {
                focused: document.activeElement === input,
                moved: parent.firstChild.firstChild === input,
                value: input.value,
            }
        }, {field, rows})

        assert.deepEqual(result, {focused: true, moved: true, value: 'Draft'})
    })
}

for (const {removed, replacement} of cartesian({
    removed: ['r', 'd'],
    replacement: [{key: 'o', label: 'Ellipse'}, {key: 'r', label: 'Rectangle'}],
})) {
    test(`removed objects cannot change selection after Clear or after teardown [${removed}, ${replacement.key}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press(removed)
        await drag(page, [340, 160], [460, 270])
        const old = await page.locator('.canvas-objects button').elementHandle()
        await command(page, 'Clear')
        await page.keyboard.press(replacement.key)
        await drag(page, [600, 190], [720, 320])
        await old.evaluate(button => button.click())
        assert.deepEqual(await page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts(), [replacement.label])
        await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
        await old.evaluate(button => button.click())
    })
}
