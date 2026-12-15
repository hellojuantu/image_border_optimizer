const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {openRuntime} = require('../test-support/runtime.cjs')

for (const {start, pressed} of cartesian({
    start: [0, -1],
    pressed: [false, true],
})) {
    test(`a root owns its content and updates text, styles and attributes only when changed [start=${start}, pressed=${pressed}]`, async t => {
        const page = await openRuntime(t, '<main>Loading</main>')
        const result = await page.evaluate(async ({start, pressed}) => {
            const {createRoot, h} = await import('/index.js')
            const container = document.querySelector('main')
            const root = createRoot(container)
            const view = count => h('button', {
                className: 'counter',
                disabled: true,
                'aria-pressed': pressed,
                style: {color: 'red', '--size': '12px'},
            }, 'Count ', [[count], null, false], ' <b>')

            root.render(view(start))
            const button = container.firstChild
            const initial = [button.textContent, button.className, button.disabled, button.getAttribute('aria-pressed'), button.style.getPropertyValue('--size')]
            const observer = new MutationObserver(() => {})
            observer.observe(container, {attributes: true, subtree: true, childList: true, characterData: true})
            root.render(view(start))
            const unchanged = observer.takeRecords().length
            root.render(view(2))
            const changes = observer.takeRecords().map(record => record.type)
            root.render(h('button', {style: {color: 'blue'}}, 'Ready'))
            const updated = [button.textContent, button.className, button.disabled, button.hasAttribute('aria-pressed'), button.style.color, button.style.getPropertyValue('--size')]
            root.render(null)
            return {initial, unchanged, changes, updated, empty: !container.firstChild}
        }, {start, pressed})

        assert.deepEqual(result, {
            initial: [`Count ${start} <b>`, 'counter', true, String(pressed), '12px'],
            unchanged: 0,
            changes: ['characterData'],
            updated: ['Ready', '', false, false, 'blue', ''],
            empty: true,
        })
    })
}

for (const {order, field} of cartesian({
    order: [[1, 2, 0], [2, 1, 0]],
    field: ['input', 'textarea'],
})) {
    test(`reordering keyed siblings keeps focus, input state and identity while replacing changed tags [order=${order}, field=${field}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const result = await page.evaluate(async ({order, field}) => {
            const {createRoot, h} = await import('/index.js')
            const container = document.querySelector('main')
            const root = createRoot(container)
            const row = key => h('label', {key}, 'Name ', h(field))
            root.render([row(0), row(1), row(2)])
            const rows = [...container.children]
            const original = rows[0]
            const input = original.lastChild
            input.focus()
            input.value = 'Draft'
            root.render(order.map(row))
            const ordered = order.every((key, index) => container.children[index] === rows[key])
            const retained = container.lastChild === original && document.activeElement === input
            const first = container.firstChild
            let error
            try {
                root.render([row(0), row(0)])
            } catch (failure) {
                error = failure.message
            }

            const intact = container.firstChild === first && container.lastChild === original
            root.render([h('button', {key: order[0]}, 'Replace'), row(0)])
            return {ordered, retained, text: input.value, intact, error, replaced: !first.isConnected, length: container.children.length}
        }, {order, field})

        assert.deepEqual(result, {ordered: true, retained: true, text: 'Draft', intact: true, error: 'Duplicate sibling key', replaced: true, length: 2})
    })
}

for (const {handler, replacement} of cartesian({
    handler: ['onClick', 'onClickCapture'],
    replacement: ['text', 'element'],
})) {
    test(`detached nodes lose their handlers on removal, replacement and unmount [handler=${handler}, replacement=${replacement}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const result = await page.evaluate(async ({handler, replacement}) => {
            const {createRoot, h} = await import('/index.js')
            const log = []
            const container = document.querySelector('main')
            const root = createRoot(container)
            const view = onClick => h('div', null, h('button', {[handler]: onClick}, 'Run'))
            root.render(view(() => log.push('initial')))
            const first = container.querySelector('button')
            first.click()
            root.render(view(() => log.push('updated')))
            first.click()
            root.render(view(null))
            first.click()
            root.render(view(() => log.push('detached')))
            const asText = replacement === 'text'
            root.render(asText ? 'Loading' : h('span', null, 'Loading'))
            first.click()
            root.render(view(() => log.push('unmounted')))
            const last = container.querySelector('button')
            root.unmount()
            root.unmount()
            last.click()
            return {log, empty: !container.firstChild}
        }, {handler, replacement})

        assert.deepEqual(result, {log: ['initial', 'updated'], empty: true})
    })
}

for (const {value, checked} of cartesian({
    value: [42, 0],
    checked: [true, false],
})) {
    test(`controlled fields restore value=${value} and checked=${checked} after user edits`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const result = await page.evaluate(async ({value, checked}) => {
            const {createRoot, h} = await import('/index.js')
            const root = createRoot(document.querySelector('main'))
            const render = () => root.render([h('input', {value}), h('input', {type: 'checkbox', checked})])
            render()
            const [field, box] = document.querySelectorAll('input')
            field.value = '100'
            box.click()
            const edited = [field.value, box.checked]
            render()
            return {edited, restored: [field.value, box.checked]}
        }, {value, checked})

        assert.deepEqual(result.edited, ['100', !checked])
        assert.deepEqual(result.restored, [String(value), checked])
    })
}

for (const {key, separator} of cartesian({
    key: [0, 2],
    separator: [' / ', 0],
})) {
    test(`mixed text nodes and numeric keys keep distinct positions during edits [key=${key}, separator=${JSON.stringify(separator)}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const result = await page.evaluate(async ({key, separator}) => {
            const {createRoot, h} = await import('/index.js')
            const main = document.querySelector('main')
            const root = createRoot(main)
            root.render(['prefix', h('span', {key}, 'one'), h('span', null, 'two')])
            const one = main.children[0]
            const two = main.children[1]
            root.render([h('span', null, 'new'), separator, h('span', null, 'second'), h('span', {key}, 'first')])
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
        }, {key, separator})

        assert.deepEqual(result, {text: `new${separator}secondfirst`, reordered: true, error: 'Cannot render an unmounted root', empty: true})
    })
}

for (const {record, next} of cartesian({
    record: [1, 0],
    next: [2, '1'],
})) {
    test(`a nested editor keeps its instance but resets a keyed input for a new record [record=${record}, next=${JSON.stringify(next)}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const result = await page.evaluate(async ({record, next}) => {
            const {GenComponent, h, createRoot} = await import('/index.js')
            const log = []
            class Editor extends GenComponent {
                render({id}) {
                    return h('input', {key: id, ref: input => this.input = input})
                }

                componentDidMount() {
                    log.push(this.input.isConnected)
                }

                componentWillUnmount() {
                    log.push(this.input.value)
                }
            }

            const main = document.querySelector('main')
            const root = createRoot(main)
            root.render(h(Editor, {id: record}))
            main.firstChild.value = 'draft'
            root.render(h(Editor, {id: record}))
            log.push(main.firstChild.value)
            root.render(h(Editor, {id: next}))
            log.push(main.firstChild.value)
            root.unmount()
            return log
        }, {record, next})

        assert.deepEqual(result, [true, 'draft', '', ''])
    })
}

for (const {listener, capture} of cartesian({
    listener: ['window', 'main'],
    capture: [false, true],
})) {
    test(`nested mount failures release listeners and allow a fresh mount [listener=${listener}, capture=${capture}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const result = await page.evaluate(async ({listener, capture}) => {
            const {GenComponent, createRoot, h} = await import('/index.js')
            const main = document.querySelector('main')
            const root = createRoot(main)
            let clicks = 0
            let mounts = 0
            class Child extends GenComponent {
                render() {
                    return h('button', null, 'Run')
                }

                componentDidMount() {
                    const onWindow = listener === 'window'
                    this.listen(onWindow ? window : main, 'click', () => clicks++, {capture})
                    if (++mounts === 1) {
                        throw new Error('mount')
                    }
                }
            }

            const ref = node => {
                if (!node) {
                    throw new Error('detach')
                }
            }

            const errors = []
            try {
                root.render(h(Child))
            } catch (error) {
                errors.push(error.message)
            }

            const empty = !main.firstChild
            main.click()
            root.render(h(Child))
            main.firstChild.click()
            root.render(h('div', {ref}, h(Child)))
            try {
                root.unmount()
            } catch (error) {
                errors.push(error.message)
            }

            main.click()
            return {mounts, clicks, empty, errors}
        }, {listener, capture})

        assert.deepEqual(result, {mounts: 3, clicks: 1, empty: true, errors: ['mount', 'detach']})
    })
}

for (const {update, sibling} of cartesian({
    update: ['object', 'function'],
    sibling: ['reuse', 'replace'],
})) {
    test(`a sibling render failure does not swallow completed updates and callbacks [update=${update}, sibling=${sibling}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const result = await page.evaluate(async ({update, sibling}) => {
            const {GenComponent, h, createRoot} = await import('/index.js')
            const main = document.querySelector('main')
            const root = createRoot(main)
            const log = []
            class Counter extends GenComponent {
                state = {count: 0}

                render({label}) {
                    const functional = update === 'function'
                    const patch = functional ? state => ({count: state.count + 1}) : {count: 1}
                    const increment = () => this.setState(patch, () => log.push('callback'))
                    return h('button', {onClick: increment}, label, this.state.count)
                }

                componentDidUpdate() {
                    log.push(main.firstChild.textContent)
                }
            }

            class Other extends GenComponent {
                render({fail}) {
                    if (fail) {
                        throw new Error('sibling')
                    }

                    return h('span')
                }
            }

            root.render([h(Counter, {label: 'A'}), h(Other, {fail: false})])
            main.firstChild.click()
            try {
                const replace = sibling === 'replace'
                const key = replace ? 'new' : undefined
                root.render([h(Counter, {label: 'B'}), h(Other, {key, fail: true})])
            } catch (error) {
                log.push(error.message)
            }

            await Promise.resolve()
            root.unmount()
            return log
        }, {update, sibling})

        assert.deepEqual(result, ['B1', 'callback', 'sibling'])
    })
}

for (const {field, value} of cartesian({
    field: ['input', 'textarea'],
    value: ['Saved', 0],
})) {
    test(`a reused view keeps controlled fields and nested components live [field=${field}, value=${value}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const result = await page.evaluate(async ({field, value}) => {
            const {createRoot, h, GenComponent} = await import('/index.js')
            const root = createRoot(document.querySelector('main'))
            let counter
            class Counter extends GenComponent {
                state = {value: 0}
                render() {
                    counter = this
                    return h('output', null, this.state.value)
                }
            }

            const fixed = h('section', null, h('span', null, 'Note'))
            const form = h('form', null, h('label', null, h(field, {value})))
            const view = h('div', null, fixed, form, h(Counter))
            root.render(view)
            const input = document.querySelector(field)
            const span = document.querySelector('span')
            input.value = 'Edited'
            counter.setState({value: 1})
            root.render(view)
            return [input.value, document.querySelector('output').textContent, span === document.querySelector('span')]
        }, {field, value})

        assert.deepEqual(result, [String(value), '1', true])
    })
}

for (const {stopFirst, pointer} of cartesian({
    stopFirst: [false, true],
    pointer: ['GotPointerCapture', 'LostPointerCapture'],
})) {
    test(`capture and bubble handlers coexist, update independently and detach on unmount [stopFirst=${stopFirst}, pointer=${pointer}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const calls = await page.evaluate(async ({stopFirst, pointer}) => {
            const {createRoot, h} = await import('/index.js')
            const root = createRoot(document.querySelector('main'))
            const log = []
            const render = (capture, stop) => root.render(h('div', {
                onClickCapture: capture && (event => log.push(capture + event.currentTarget.localName)),
                onClick: () => log.push('bubble'),
                onDoubleClickCapture: () => log.push('double'),
                ['on' + pointer]: () => log.push('pointer'),
            }, h('button', {
                onClickCapture: () => log.push('target capture'),
                onClick: event => {
                    log.push('target')
                    if (stop) {
                        event.stopPropagation()
                    }
                },
            })))

            render('first ', stopFirst)
            const button = document.querySelector('button')
            button.click()
            render('second ', true)
            button.click()
            render(null, false)
            button.click()
            button.dispatchEvent(new MouseEvent('dblclick', {bubbles: true}))
            button.dispatchEvent(new PointerEvent(pointer.toLowerCase(), {bubbles: true}))
            render('last ', false)
            root.unmount()
            button.click()
            return log
        }, {stopFirst, pointer})

        assert.deepEqual(calls, [
            'first div', 'target capture', 'target', ...(stopFirst ? [] : ['bubble']),
            'second div', 'target capture', 'target',
            'target capture', 'target', 'bubble', 'double', 'pointer',
        ])
    })
}

for (const {original, replacement} of cartesian({
    original: ['input', 'select'],
    replacement: ['textarea', 'button'],
})) {
    test(`object refs follow the committed host across reuse, replacement and cleanup [original=${original}, replacement=${replacement}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const result = await page.evaluate(async ({original, replacement}) => {
            const {h, createRef, createRoot, GenComponent} = await import('/index.js')
            const root = createRoot(document.querySelector('main'))
            const field = createRef()
            const log = [field.current]
            class Field extends GenComponent {
                render({tag, target}) {
                    return h(tag, {ref: target})
                }

                componentDidMount() {
                    log.push(field.current.isConnected)
                }
            }

            const render = (tag, target) => root.render(h(Field, {tag, target}))
            render(original, field)
            const first = field.current
            render(original, field)
            log.push(field.current === first)
            render(replacement, field)
            log.push(first.isConnected, field.current.tagName)
            const other = createRef()
            render(replacement, other)
            log.push(field.current, other.current.tagName)
            root.unmount()
            log.push(other.current)
            return log
        }, {original, replacement})

        assert.deepEqual(result, [null, true, true, false, replacement.toUpperCase(), null, replacement.toUpperCase(), null])
    })
}

for (const {older, newer} of cartesian({
    older: ['input', 'button'],
    newer: ['button', 'input'],
})) {
    test(`releasing an older root cannot clear a ref already attached to a new host [older=${older}, newer=${newer}]`, async t => {
        const page = await openRuntime(t, '<main></main><aside></aside>')
        const result = await page.evaluate(async ({older, newer}) => {
            const {h, createRef, createRoot} = await import('/index.js')
            const ref = createRef()
            const a = createRoot(document.querySelector('main'))
            const b = createRoot(document.querySelector('aside'))
            a.render(h(older, {ref}))
            b.render(h(newer, {ref}))
            a.unmount()
            const tag = ref.current.tagName
            const attached = ref.current === document.querySelector('aside').firstChild
            b.unmount()
            return [tag, attached, ref.current]
        }, {older, newer})

        assert.deepEqual(result, [newer.toUpperCase(), true, null])
    })
}
