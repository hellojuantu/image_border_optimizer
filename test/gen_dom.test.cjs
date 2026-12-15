const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {openRuntime} = require('../test-support/runtime.cjs')

test('a root owns its content and updates text, styles and attributes only when changed', async t => {
    const page = await openRuntime(t, '<main>Loading</main>')
    const result = await page.evaluate(async () => {
        const {createRoot, h} = await import('/index.js')
        const container = document.querySelector('main')
        const root = createRoot(container)
        const view = count => h('button', {
            className: 'counter',
            disabled: true,
            'aria-pressed': false,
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
        unchanged: 0,
        changes: ['characterData'],
        updated: ['Ready', '', false, false, 'blue', ''],
        empty: true,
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

test('a nested editor keeps its instance but resets a keyed input for a new record', async t => {
    const page = await openRuntime(t, '<main></main>')
    const result = await page.evaluate(async () => {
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
        root.render(h(Editor, {id: 1}))
        main.firstChild.value = 'draft'
        root.render(h(Editor, {id: 1}))
        log.push(main.firstChild.value)
        root.render(h(Editor, {id: 2}))
        log.push(main.firstChild.value)
        root.unmount()
        return log
    })

    assert.deepEqual(result, [true, 'draft', '', ''])
})

test('nested mount failures release listeners and allow a fresh mount', async t => {
    const page = await openRuntime(t, '<main></main>')
    const result = await page.evaluate(async () => {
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
                this.listen(window, 'click', () => clicks++)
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
    })

    assert.deepEqual(result, {mounts: 3, clicks: 1, empty: true, errors: ['mount', 'detach']})
})

test('a sibling render failure does not swallow completed updates and callbacks', async t => {
    const page = await openRuntime(t, '<main></main>')
    const result = await page.evaluate(async () => {
        const {GenComponent, h, createRoot} = await import('/index.js')
        const main = document.querySelector('main')
        const root = createRoot(main)
        const log = []
        class Counter extends GenComponent {
            state = {count: 0}

            render({label}) {
                const increment = () => this.setState({count: 1}, () => log.push('callback'))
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
            root.render([h(Counter, {label: 'B'}), h(Other, {fail: true})])
        } catch (error) {
            log.push(error.message)
        }

        await Promise.resolve()
        root.unmount()
        return log
    })

    assert.deepEqual(result, ['B1', 'callback', 'sibling'])
})

test('a reused view keeps controlled fields and nested components live', async t => {
    const page = await openRuntime(t, '<main></main>')
    const result = await page.evaluate(async () => {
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
        const form = h('form', null, h('label', null, h('input', {value: 'Saved'})))
        const view = h('div', null, fixed, form, h(Counter))
        root.render(view)
        const input = document.querySelector('input')
        const span = document.querySelector('span')
        input.value = 'Edited'
        counter.setState({value: 1})
        root.render(view)
        return [input.value, document.querySelector('output').textContent, span === document.querySelector('span')]
    })

    assert.deepEqual(result, ['Saved', '1', true])
})

test('capture and bubble handlers coexist, update independently and detach on unmount', async t => {
    const page = await openRuntime(t, '<main></main>')
    const calls = await page.evaluate(async () => {
        const {createRoot, h} = await import('/index.js')
        const root = createRoot(document.querySelector('main'))
        const log = []
        const render = (capture, stop) => root.render(h('div', {
            onClickCapture: capture && (event => log.push(capture + event.currentTarget.localName)),
            onClick: () => log.push('bubble'),
            onDoubleClickCapture: () => log.push('double'),
            onGotPointerCapture: () => log.push('pointer'),
        }, h('button', {
            onClickCapture: () => log.push('target capture'),
            onClick: event => {
                log.push('target')
                if (stop) {
                    event.stopPropagation()
                }
            },
        })))

        render('first ', false)
        const button = document.querySelector('button')
        button.click()
        render('second ', true)
        button.click()
        render(null, false)
        button.click()
        button.dispatchEvent(new MouseEvent('dblclick', {bubbles: true}))
        button.dispatchEvent(new PointerEvent('gotpointercapture', {bubbles: true}))
        render('last ', false)
        root.unmount()
        button.click()
        return log
    })

    assert.deepEqual(calls, [
        'first div', 'target capture', 'target', 'bubble',
        'second div', 'target capture', 'target',
        'target capture', 'target', 'bubble', 'double', 'pointer',
    ])
})

test('object refs follow the committed host across reuse, replacement and cleanup', async t => {
    const page = await openRuntime(t, '<main></main>')
    const result = await page.evaluate(async () => {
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
        render('input', field)
        const first = field.current
        render('input', field)
        log.push(field.current === first)
        render('textarea', field)
        log.push(first.isConnected, field.current.tagName)
        const other = createRef()
        render('textarea', other)
        log.push(field.current, other.current.tagName)
        root.unmount()
        log.push(other.current)
        return log
    })

    assert.deepEqual(result, [null, true, true, false, 'TEXTAREA', null, 'TEXTAREA', null])
})

test('releasing an older root cannot clear a ref already attached to a new host', async t => {
    const page = await openRuntime(t, '<main></main><aside></aside>')
    const result = await page.evaluate(async () => {
        const {h, createRef, createRoot} = await import('/index.js')
        const ref = createRef()
        const a = createRoot(document.querySelector('main'))
        const b = createRoot(document.querySelector('aside'))
        a.render(h('input', {ref}))
        b.render(h('button', {ref}))
        a.unmount()
        const tag = ref.current.tagName
        b.unmount()
        return [tag, ref.current]
    })

    assert.deepEqual(result, ['BUTTON', null])
})
