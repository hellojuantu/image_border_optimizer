const {test} = require('node:test')
const assert = require('node:assert/strict')
const {openRuntime} = require('../test-support/runtime.cjs')
const {cartesian} = require('../test-support/cartesian.cjs')

for (const {defaultChecked, option} of cartesian({
    defaultChecked: [true, false],
    option: [{initial: 2, edited: 1}, {initial: 1, edited: 2}],
})) {
    test(`uncontrolled edits and reset with checked=${defaultChecked}, option ${option.initial} to ${option.edited}`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const result = await page.evaluate(async ({defaultChecked, option}) => {
            const {createRoot, h} = await import('/index.js')
            const root = createRoot(document.querySelector('main'))
            const render = (key, text, checked, value) => root.render(h('form', {key},
                h('input', {defaultValue: text}),
                h('input', {type: 'checkbox', defaultChecked: checked}),
                h('textarea', {defaultValue: text}),
                h('select', {defaultValue: value}, h('option', {value: 1}, 'One'), h('option', {value: 2}, 'Two'))
            ))

            render('a', 'Draft', defaultChecked, option.initial)
            const form = document.querySelector('form')
            const [name, box, notes, choice] = form.elements
            const read = ([field, check, area, select]) => [field.value, check.checked, area.value, select.value]
            const initial = read(form.elements)
            name.value = 'Edited'
            box.click()
            notes.value = 'Typing'
            choice.value = String(option.edited)
            render('a', 'Draft', defaultChecked, option.initial)
            const retained = read(form.elements)
            render('a', 'Ignored', !defaultChecked, option.edited)
            const edits = read(form.elements)
            form.reset()
            const reset = read(form.elements)
            render('b', 'New', !defaultChecked, option.edited)
            return {initial, retained, edits, reset, fresh: read(document.querySelector('form').elements)}
        }, {defaultChecked, option})

        assert.deepEqual(result, {
            initial: ['Draft', defaultChecked, 'Draft', String(option.initial)],
            retained: ['Edited', !defaultChecked, 'Typing', String(option.edited)],
            edits: ['Edited', !defaultChecked, 'Typing', String(option.edited)],
            reset: ['Draft', defaultChecked, 'Draft', String(option.initial)],
            fresh: ['New', !defaultChecked, 'New', String(option.edited)],
        })
    })
}

test('multiple selections restore controlled options and preserve uncontrolled edits', async t => {
    const page = await openRuntime(t, '<main></main>')
    const result = await page.evaluate(async () => {
        const {createRoot, h} = await import('/index.js')
        const root = createRoot(document.querySelector('main'))
        const select = (props, ids) => h('select', {multiple: true, ...props},
            ids.map(id => h('option', {key: id, value: id}, 'Item ', id)))

        const view = h('form', null, select({value: [1, '3']}, [1, 2, 3]), select({defaultValue: [1, 3]}, [1, 2, 3]))
        root.render(view)
        const form = document.querySelector('form')
        const read = () => Array.from(form.elements, field => Array.from(field.selectedOptions, option => option.value))
        const initial = read()
        for (const field of form.elements) {
            field.value = '2'
        }

        root.render(view)
        const edited = read()
        form.reset()
        const reset = read()[1]
        root.render(h('form', null, select({value: [4, 2]}, [2, 3, 4])))
        const changed = read()
        root.render(h('form', null, select({value: []}, [2, 3, 4])))
        return {initial, edited, reset, changed, cleared: read()}
    })

    assert.deepEqual(result, {
        initial: [['1', '3'], ['1', '3']],
        edited: [['1', '3'], ['2']],
        reset: ['1', '3'],
        changed: [['2', '4']],
        cleared: [[]],
    })
})

test('enumerated HTML attributes keep explicit false and native flags use presence', async t => {
    const page = await openRuntime(t, '<main></main>')
    const result = await page.evaluate(async () => {
        const {createRoot, h} = await import('/index.js')
        const root = createRoot(document.querySelector('main'))
        const render = flag => root.render(h('a', {href: '#', draggable: flag, spellCheck: flag, contentEditable: flag, hidden: flag}))
        render(false)
        const link = document.querySelector('a')
        const read = () => [link.draggable, link.spellcheck, link.contentEditable, link.hidden]
        const off = read()
        render(true)
        const on = read()
        render(null)
        return [off, on, read()]
    })

    assert.deepEqual(result, [[false, false, 'false', false], [true, true, 'true', true], [true, true, 'inherit', false]])
})
