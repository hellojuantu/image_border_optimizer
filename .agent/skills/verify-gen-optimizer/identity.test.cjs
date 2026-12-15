const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../../../test-support/cartesian.cjs')
const {openRuntime} = require('../../../test-support/runtime.cjs')

for (const {fieldType, direction} of cartesian({
    fieldType: ['input', 'textarea'],
    direction: ['backward', 'forward'],
})) {
    test(`moving a keyed ${fieldType} without moveBefore preserves its ${direction} selection and caret`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const result = await page.evaluate(async ({fieldType, direction}) => {
            const {createRoot, h} = await import('/index.js')
            const host = document.querySelector('main')
            host.moveBefore = undefined
            const root = createRoot(host)
            const render = keys => root.render(keys.map(key => h(fieldType, {key})))
            render(['a', 'b', 'c'])
            const field = host.firstChild
            field.value = 'Draft'
            field.focus()
            function read(node) {
                return [node === field, document.activeElement === field, node.value, node.selectionStart, node.selectionEnd]
            }

            field.setSelectionRange(1, 4, direction)
            render(['b', 'c', 'a'])
            const selection = [...read(host.lastChild), field.selectionDirection]
            field.setSelectionRange(2, 2)
            render(['a', 'b', 'c'])
            return [selection, read(host.firstChild)]
        }, {fieldType, direction})

        assert.deepEqual(result, [
            [true, true, 'Draft', 1, 4, direction],
            [true, true, 'Draft', 2, 2],
        ])
    })
}

test('an object ref stays with its committed input until a failed keyed transfer succeeds', async t => {
    const page = await openRuntime(t, '<main></main>')
    const result = await page.evaluate(async () => {
        const {createRef, createRoot, h} = await import('/index.js')
        const host = document.querySelector('main')
        const root = createRoot(host)
        const ref = createRef()
        function Broken() {
            throw new Error('sibling failed')
        }

        root.render([h('input', {key: 'a', ref}), h('input', {key: 'b'})])
        const [a, b] = host.children
        const mounted = ref.current === a
        const next = h('input', {key: 'b', ref})
        let failure
        try {
            root.render([next, h(Broken)])
        } catch (error) {
            failure = error.message
        }

        const retained = ref.current === a && a.isConnected
        root.render(next)
        const transferred = ref.current === b && b.isConnected && !a.isConnected
        root.unmount()
        return {mounted, failure, retained, transferred, released: ref.current === null}
    })

    assert.deepEqual(result, {mounted: true, failure: 'sibling failed', retained: true, transferred: true, released: true})
})

test('batched reducer actions append digits in dispatch order with the incoming radix', async t => {
    const page = await openRuntime(t, '<main></main>')
    const result = await page.evaluate(async () => {
        const {createRoot, h, useReducer, useState} = await import('/index.js')
        const host = document.querySelector('main')
        function Digits({radix, setRadix}) {
            const [value, append] = useReducer((n, digit) => n * radix + digit, 4)
            function click() {
                append(3)
                setRadix(10)
                append(1)
                append(2)
            }

            return h('button', {onClick: click}, value)
        }

        function App() {
            const [radix, setRadix] = useState(8)
            return h(Digits, {radix, setRadix})
        }

        createRoot(host).render(h(App))
        host.firstChild.click()
        await Promise.resolve()
        return host.textContent
    })

    assert.equal(result, '4312')
})
