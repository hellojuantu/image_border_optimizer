const {test} = require('node:test')
const assert = require('node:assert/strict')
const {openRuntime} = require('../test-support/runtime.cjs')
const {cartesian} = require('../test-support/cartesian.cjs')

for (const {initial, replacement} of cartesian({
    initial: [3, 0],
    replacement: [2, -2],
})) {
    test(`JSX waits for mount, batches state replacement and uses the incoming reducer [initial ${initial}, replacement ${replacement}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const log = await page.evaluate(async ({initial, replacement}) => {
            const {h, createRoot, useState, useReducer, useLayoutEffect} = await import('/index.js')
            const host = document.querySelector('main')
            const root = createRoot(host)
            const events = []
            function Child({step, change}) {
                const [total, add] = useReducer(function (n, action) {
                    events.push([arguments.length, step])
                    return n + action * step
                }, initial, n => n * 2)

                useLayoutEffect(() => {
                    events.push(host.textContent)
                })

                function click() {
                    add(1)
                    change({step: replacement})
                    change(value => ({step: value.step + 1}))
                    add(2)
                }

                return h('button', {onClick: click}, total)
            }

            function Parent() {
                const [value, change] = useState(() => {
                    events.push('init')
                    return {step: 1, old: true}
                })

                return h(Child, {step: value.old ? 1 : value.step, change})
            }

            const view = h(Parent)
            events.push('before mount')
            root.render(view)
            host.firstChild.click()
            await Promise.resolve()
            root.unmount()
            return events
        }, {initial, replacement})

        const total = initial * 2
        const step = replacement + 1
        assert.deepEqual(log, ['before mount', 'init', String(total), [2, step], [2, step], String(total + step * 3)])
    })
}

for (const {siblings, order} of cartesian({
    siblings: [
        {ids: ['a', 'b'], reordered: 'startbaend', hidden: 'startaend', restored: 'startabend'},
        {ids: ['a', 'b', 'c'], reordered: 'startcbaend', hidden: 'startcaend', restored: 'startabcend'},
    ],
    order: ['input-first', 'text-first'],
})) {
    test(`keyed sibling ranges keep input identity across reorder, empty output and local updates [${siblings.ids.length} siblings, ${order}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const {ids, reordered, hidden, restored} = siblings
        const result = await page.evaluate(async ({ids, order}) => {
            const {h, createRoot, useState} = await import('/index.js')
            const host = document.querySelector('main')
            const root = createRoot(host)
            const setters = {}
            function Pair({id}) {
                const [visible, set] = useState(true)
                setters[id] = set
                if (!visible) {
                    return null
                }

                const input = h('input', {defaultValue: id})
                const inputFirst = order === 'input-first'
                return inputFirst ? [input, id] : [id, input]
            }

            function render(ids) {
                root.render(['start', ids.map(id => h(Pair, {id, key: id})), 'end'])
            }

            render(ids)
            const field = host.querySelector('input')
            field.value = 'edited'
            field.focus()
            render([...ids].reverse())
            const events = [document.activeElement === field, host.textContent]
            setters.b(false)
            await Promise.resolve()
            events.push(host.textContent)
            setters.b(true)
            await Promise.resolve()
            events.push(host.textContent, host.lastElementChild === field, field.value)
            const stale = setters.a
            render(ids.slice(1))
            render(ids)
            stale(false)
            await Promise.resolve()
            events.push(host.textContent, host.firstElementChild.value)
            root.unmount()
            return events
        }, {ids, order})

        assert.deepEqual(result, [true, reordered, hidden, reordered, true, 'edited', restored, 'a'])
    })
}

for (const {clicks, passive} of cartesian({
    clicks: [1, 2],
    passive: ['on-change', 'on-mount'],
})) {
    test(`effects commit in phases, reuse stable refs and clean up even with pending work [${clicks} clicks, ${passive}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const log = await page.evaluate(async ({clicks, passive}) => {
            const {h, createRoot, useRef, useState, useLayoutEffect, useEffect, useCallback, useMemo} = await import('/index.js')
            const root = createRoot(document.querySelector('main'))
            const events = []
            function Counter() {
                const ref = useRef(null)
                const [n, set] = useState(0)
                const increment = useCallback(() => set(value => value + 1), [])
                const stable = useMemo(() => ({ref, increment}), [])
                useLayoutEffect(() => {
                    events.push(['layout', ref.current.textContent, stable.ref === ref, stable.increment === increment])
                    return () => events.push(['release', n, ref.current.isConnected])
                })

                const onChange = passive === 'on-change'
                useEffect(() => {
                    events.push(['passive', n])
                    return () => events.push(['dispose', n, ref.current?.textContent ?? null])
                }, onChange ? [n] : [])

                return h('button', {ref, onClick: increment}, n)
            }

            root.render(h(Counter))
            await Promise.resolve()
            const button = document.querySelector('button')
            for (let i = 0; i < clicks; i++) {
                button.click()
            }

            await Promise.resolve()
            await Promise.resolve()
            button.click()
            root.unmount()
            await Promise.resolve()
            return events
        }, {clicks, passive})

        const expected = [
            ['layout', '0', true, true], ['passive', 0], ['release', 0, true], ['layout', String(clicks), true, true],
        ]

        const onChange = passive === 'on-change'
        if (onChange) {
            expected.push(['dispose', 0, String(clicks)], ['passive', clicks])
        }

        expected.push(['release', clicks, true], ['dispose', onChange ? clicks : 0, null])
        assert.deepEqual(log, expected)
    })
}

for (const {effect, index} of cartesian({
    effect: ['useEffect', 'useLayoutEffect'],
    index: [1, 0],
})) {
    test(`failed renders preserve hook order and discard draft ${effect} at index ${index} on retry`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const log = await page.evaluate(async ({effect, index}) => {
            const {h, createRoot, useState, useRef, [effect]: useCommit} = await import('/index.js')
            const events = []
            const root = createRoot(document.querySelector('main'))
            function View({mode}) {
                const n = index ? useState(7)[0] : 7
                if (mode === 'short') {
                    return null
                }

                if (mode === 'swap') {
                    useRef()
                }

                useCommit(() => {
                    events.push(mode)
                }, [mode])

                if (mode === 'fail') {
                    throw new Error(mode)
                }

                return h('span', null, n)
            }

            for (const mode of ['initial', 'short', 'swap', 'fail', 'retry']) {
                try {
                    root.render(h(View, {mode}))
                } catch (error) {
                    events.push(error.message)
                }
            }

            root.unmount()
            try {
                useState(0)
            } catch (error) {
                events.push(error.message)
            }

            return events
        }, {effect, index})

        assert.deepEqual(log, ['initial', 'Rendered fewer hooks than expected', 'Hook order changed at index ' + index,
            'fail', 'retry', 'Hooks must run inside a function component'])
    })
}

for (const {nested, sibling} of cartesian({
    nested: [false, true],
    sibling: [false, true],
})) {
    test(`a throwing passive effect cannot prevent immediate root cleanup [nested ${nested}, sibling ${sibling}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const log = await page.evaluate(async ({nested, sibling}) => {
            const {h, createRoot, useEffect, useLayoutEffect} = await import('/index.js')
            const host = document.querySelector('main')
            const root = createRoot(host)
            const events = []
            function Panel() {
                useLayoutEffect(() => () => events.push('cleanup'), [])
                useEffect(() => {
                    throw new Error('failed effect')
                }, [])

                return h('span', null, 'mounted')
            }

            function Sibling() {
                useLayoutEffect(() => () => events.push('sibling cleanup'), [])
                return h('span', null, 'sibling')
            }

            const view = sibling ? [h(Panel), h(Sibling)] : h(Panel)
            root.render(nested ? h('section', null, view) : view)
            try {
                root.unmount()
            } catch (error) {
                events.push(error.message)
            }

            return [events, host.childNodes.length]
        }, {nested, sibling})

        const cleanups = sibling ? ['cleanup', 'sibling cleanup'] : ['cleanup']
        assert.deepEqual(log, [[...cleanups, 'failed effect'], 0])
    })
}
