const {test} = require('node:test')
const assert = require('node:assert/strict')
const {openRuntime} = require('../test-support/runtime.cjs')
const {bindView} = require('@inktack/gen-optimizer')
const {editor, drag, command} = require('../test-support/editor.cjs')

test('a view applies initial and changed fields independently, even when reusing the input object', () => {
    const writes = []
    const render = bindView({
        name: value => writes.push(['name', value]),
        selected: value => writes.push(['selected', value]),
    })

    const values = {name: undefined, selected: false}
    render(values)
    render({selected: true})
    values.name = 'Draft'
    values.selected = true
    render(values)
    render(values)
    assert.deepEqual(writes, [
        ['name', undefined], ['selected', false], ['selected', true], ['name', 'Draft'],
    ])
})

test('selection and locking only write to changed layer fields', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [340, 160], [460, 270])
    await page.keyboard.press('o')
    await drag(page, [600, 190], [720, 320])

    const result = await page.locator('.layer-list').evaluate(list => {
        const [first, last] = list.children
        const label = first.querySelector('.layer-label')
        const move = last.querySelector('.layer-move')
        const changes = []
        for (const method of ['addEventListener', 'removeEventListener']) {
            const original = move[method]
            move[method] = function (...args) {
                changes.push(args[0])
                return original.apply(this, args)
            }
        }

        label.click()
        label.focus()
        const observer = new MutationObserver(() => {})
        observer.observe(list.parentElement, {subtree: true, attributes: true, childList: true})
        label.click()
        const repeatedSelection = observer.takeRecords().map(record => record.attributeName)
        first.querySelector('.layer-lock').click()
        const unrelatedWrites = observer.takeRecords().filter(record =>
            !first.contains(record.target) || label.contains(record.target))

        observer.disconnect()
        return {
            repeatedSelection,
            unrelatedWrites: unrelatedWrites.map(record => record.attributeName),
            changes,
            locked: first.classList.contains('locked'),
            focused: document.activeElement === first.querySelector('.layer-lock'),
        }
    })

    assert.deepEqual(result, {
        repeatedSelection: [],
        unrelatedWrites: [],
        changes: [],
        locked: true,
        focused: true,
    })
})

test('reordering a focused row keeps its input when moveBefore is unavailable', async t => {
    const page = await openRuntime(t)
    const result = await page.evaluate(async () => {
        const {GenList} = await import('/index.js')
        const parent = document.createElement('div')
        document.body.append(parent)
        parent.moveBefore = undefined
        const list = new GenList(parent, {
            create: () => {
                const row = document.createElement('div')
                row.append(document.createElement('input'))
                return row
            },
            update: (row, key) => row.title = key,
        })

        list.render(['first', 'second'])
        const input = parent.lastChild.firstChild
        input.value = 'Draft'
        input.focus()
        list.render(['second', 'first'])
        return {
            focused: document.activeElement === input,
            moved: parent.firstChild.firstChild === input,
            value: input.value,
        }
    })

    assert.deepEqual(result, {focused: true, moved: true, value: 'Draft'})
})

test('removed rows cannot change the selection on a new board or after teardown', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [340, 160], [460, 270])
    const lock = await page.locator('.layer-lock').elementHandle()
    await command(page, 'New canvas')
    await page.keyboard.press('o')
    await drag(page, [600, 190], [720, 320])
    await lock.evaluate(button => button.click())
    assert.deepEqual(await page.locator('.layer-label[aria-pressed=true]').allInnerTexts(), ['Ellipse'])
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')))
    await lock.evaluate(button => button.click())
})
