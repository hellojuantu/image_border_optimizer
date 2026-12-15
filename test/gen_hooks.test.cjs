const {test} = require('node:test')
const assert = require('node:assert/strict')
const {openRuntime} = require('../test-support/runtime.cjs')
const {cartesian} = require('../test-support/cartesian.cjs')

test('JSX waits for mount, batches state replacement and uses the incoming reducer', async t => {
    const page = await openRuntime(t, '<main></main>')
    const log = await page.evaluate(async () => {
        const {h, createRoot, useState, useReducer, useLayoutEffect} = await import('/index.js')
        const host = document.querySelector('main')
        const root = createRoot(host)
        const events = []
        function Child({step, change}) {
            const [total, add] = useReducer(function (n, action) {
                events.push([arguments.length, step])
                return n + action * step
            }, 3, n => n * 2)

            useLayoutEffect(() => {
                events.push(host.textContent)
            })

            function click() {
                add(1)
                change({step: 2})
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
    })

    assert.deepEqual(log, ['before mount', 'init', '6', [2, 3], [2, 3], '15'])
})

test('keyed sibling ranges keep input identity across reorder, empty output and local updates', async t => {
    const page = await openRuntime(t, '<main></main>')
    const result = await page.evaluate(async () => {
        const {h, createRoot, useState} = await import('/index.js')
        const host = document.querySelector('main')
        const root = createRoot(host)
        const setters = {}
        function Pair({id}) {
            const [visible, set] = useState(true)
            setters[id] = set
            return visible ? [h('input', {defaultValue: id}), id] : null
        }

        function render(ids) {
            root.render(['start', ids.map(id => h(Pair, {id, key: id})), 'end'])
        }

        render(['a', 'b'])
        const field = host.querySelector('input')
        field.value = 'edited'
        field.focus()
        render(['b', 'a'])
        const events = [document.activeElement === field, host.textContent]
        setters.b(false)
        await Promise.resolve()
        events.push(host.textContent)
        setters.b(true)
        await Promise.resolve()
        events.push(host.textContent, host.lastElementChild === field, field.value)
        const stale = setters.a
        render(['b'])
        render(['a', 'b'])
        stale(false)
        await Promise.resolve()
        events.push(host.textContent, host.firstElementChild.value)
        root.unmount()
        return events
    })

    assert.deepEqual(result, [true, 'startbaend', 'startaend', 'startbaend', true, 'edited', 'startabend', 'a'])
})

test('effects commit in phases, reuse stable refs and clean up even with pending work', async t => {
    const page = await openRuntime(t, '<main></main>')
    const log = await page.evaluate(async () => {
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

            useEffect(() => {
                events.push(['passive', n])
                return () => events.push(['dispose', n, ref.current?.textContent ?? null])
            }, [n])

            return h('button', {ref, onClick: increment}, n)
        }

        root.render(h(Counter))
        await Promise.resolve()
        const button = document.querySelector('button')
        button.click()
        await Promise.resolve()
        await Promise.resolve()
        button.click()
        root.unmount()
        await Promise.resolve()
        return events
    })

    assert.deepEqual(log, [
        ['layout', '0', true, true], ['passive', 0], ['release', 0, true], ['layout', '1', true, true],
        ['dispose', 0, '1'], ['passive', 1], ['release', 1, true], ['dispose', 1, null],
    ])
})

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

test('a throwing passive effect cannot prevent immediate root cleanup', async t => {
    const page = await openRuntime(t, '<main></main>')
    const log = await page.evaluate(async () => {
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

        root.render(h(Panel))
        try {
            root.unmount()
        } catch (error) {
            events.push(error.message)
        }

        return [events, host.childNodes.length]
    })

    assert.deepEqual(log, [['cleanup', 'failed effect'], 0])
})
