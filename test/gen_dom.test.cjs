const {test} = require('node:test')
const assert = require('node:assert/strict')
const {openRuntime} = require('../test-support/runtime.cjs')

test('a root owns its content and updates text, styles and attributes only when changed', async t => {
    const page = await openRuntime(t, '<main>Loading</main>')
    const result = await page.evaluate(async () => {
        const {createRoot, h} = await import('/index.js')
        const container = document.querySelector('main')
        const root = createRoot(container)
        const view = count => h('button', {
            className: 'counter', disabled: true, 'aria-pressed': false,
            style: {color: 'red', '--size': '12px'},
        }, 'Count ', [[count], null, false], ' <b>')

        root.render(view(0))
        const button = container.firstChild
        const initial = [button.textContent, button.className, button.disabled, button.getAttribute('aria-pressed'), button.style.getPropertyValue('--size')]
        const observer = new MutationObserver(() => {})
        observer.observe(container, {attributes: true, subtree: true, childList: true, characterData: true})
        root.render(view(0))
        const unchanged = observer.takeRecords().length
        root.render(view(2))
        const changes = observer.takeRecords().map(record => record.type)
        root.render(h('button', {style: {color: 'blue'}}, 'Ready'))
        const updated = [button.textContent, button.className, button.disabled, button.hasAttribute('aria-pressed'), button.style.color, button.style.getPropertyValue('--size')]
        root.render(null)
        return {initial, unchanged, changes, updated, empty: !container.firstChild}
    })

    assert.deepEqual(result, {
        initial: ['Count 0 <b>', 'counter', true, 'false', '12px'],
        unchanged: 0, changes: ['characterData'],
        updated: ['Ready', '', false, false, 'blue', ''], empty: true,
    })
})

test('reordering keyed siblings keeps focus, input state and identity while replacing changed tags', async t => {
    const page = await openRuntime(t, '<main></main>')
    const result = await page.evaluate(async () => {
        const {createRoot, h} = await import('/index.js')
        const container = document.querySelector('main')
        const root = createRoot(container)
        const row = key => h('label', {key}, 'Name ', h('input'))
        root.render([row(0), row(1), row(2)])
        const original = container.firstChild
        const input = original.lastChild
        input.focus()
        input.value = 'Draft'
        root.render([row(1), row(2), row(0)])
        const retained = container.lastChild === original && document.activeElement === input
        const first = container.firstChild
        let error
        try {
            root.render([row(0), row(0)])
        } catch (failure) {
            error = failure.message
        }

        const intact = container.firstChild === first && container.lastChild === original
        root.render([h('button', {key: 1}, 'Replace'), row(0)])
        return {retained, text: input.value, intact, error, replaced: !first.isConnected, length: container.children.length}
    })

    assert.deepEqual(result, {retained: true, text: 'Draft', intact: true, error: 'Duplicate sibling key', replaced: true, length: 2})
})

test('detached nodes lose their handlers on removal, replacement and unmount', async t => {
    const page = await openRuntime(t, '<main></main>')
    const result = await page.evaluate(async () => {
        const {createRoot, h} = await import('/index.js')
        const log = []
        const container = document.querySelector('main')
        const root = createRoot(container)
        const view = onClick => h('div', null, h('button', {onClick}, 'Run'))
        root.render(view(() => log.push('initial')))
        const first = container.querySelector('button')
        first.click()
        root.render(view(() => log.push('updated')))
        first.click()
        root.render(view(null))
        first.click()
        root.render(view(() => log.push('detached')))
        root.render('Loading')
        first.click()
        root.render(view(() => log.push('unmounted')))
        const last = container.querySelector('button')
        root.unmount()
        root.unmount()
        last.click()
        return {log, empty: !container.firstChild}
    })

    assert.deepEqual(result, {log: ['initial', 'updated'], empty: true})
})

test('controlled form fields follow the render value after user edits', async t => {
    const page = await openRuntime(t, '<main></main>')
    const result = await page.evaluate(async () => {
        const {createRoot, h} = await import('/index.js')
        const root = createRoot(document.querySelector('main'))
        const render = () => root.render([h('input', {value: 42}), h('input', {type: 'checkbox', checked: true})])
        render()
        const [field, box] = document.querySelectorAll('input')
        field.value = '100'
        box.click()
        render()
        return [field.value, box.checked]
    })

    assert.deepEqual(result, ['42', true])
})

test('mixed text nodes and numeric keys keep distinct positions during edits', async t => {
    const page = await openRuntime(t, '<main></main>')
    const result = await page.evaluate(async () => {
        const {createRoot, h} = await import('/index.js')
        const main = document.querySelector('main')
        const root = createRoot(main)
        root.render(['prefix', h('span', {key: 0}, 'one'), h('span', null, 'two')])
        const one = main.children[0]
        const two = main.children[1]
        root.render([h('span', null, 'new'), ' / ', h('span', null, 'second'), h('span', {key: 0}, 'first')])
        const reordered = main.lastChild === one && main.children[1] === two && main.firstChild !== one
        const text = main.textContent
        root.unmount()
        let error
        try {
            root.render('stale')
        } catch (failure) {
            error = failure.message
        }

        return {text, reordered, error, empty: !main.firstChild}
    })

    assert.deepEqual(result, {text: 'new / secondfirst', reordered: true, error: 'Cannot render an unmounted root', empty: true})
})
