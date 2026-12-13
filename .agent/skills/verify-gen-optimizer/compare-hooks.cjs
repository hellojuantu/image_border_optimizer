const assert = require('node:assert/strict')
const path = require('node:path')
const {test} = require('node:test')
const {openRuntime} = require('../../../test-support/runtime.cjs')

async function compare(name) {
    const {React, ReactDOM} = window
    const gen = await import('/index.js')

    async function run(api) {
        const {createElement: h, useState, useReducer, useRef, useMemo, useCallback, useLayoutEffect, useEffect} = api
        const host = document.createElement('main')
        document.body.append(host)
        const root = (api === React ? ReactDOM : api).createRoot(host)
        const trace = []
        const log = (...entry) => {
            trace.push(entry)
        }

        const tick = () => new Promise(resolve => setTimeout(resolve, 0))
        async function render(Component, props, settled) {
            const mount = () => root.render(h(Component, props))
            if (api === React) {
                ReactDOM.flushSync(mount)
            } else {
                mount()
            }

            await (settled ?? tick())
            log('rendered', host.textContent)
        }

        async function click() {
            host.querySelector('button').click()
            await tick()
            log('clicked', host.textContent)
        }

        if (name === 'state batching') {
            let first
            function Counter() {
                const [n, set] = useState(() => {
                    log('init')
                    return 2
                })

                first ??= set
                log('render', n, set === first)
                function update() {
                    set(n + 1)
                    set(n + 1)
                    set(value => value * 2)
                    set(value => value + 1)
                    log('inside', n, host.textContent)
                }

                return h('button', {onClick: update}, n)
            }

            await render(Counter)
            await click()
            await click()
        } else if (name === 'replacement and function values') {
            function Value() {
                const [info, setInfo] = useState({old: true})
                const [format, setFormat] = useState(() => JSON.stringify)
                const count = useRef(0)
                function update() {
                    count.current++
                    setInfo({value: count.current})
                    setFormat(() => data => JSON.stringify(Object.keys(data)))
                }

                return h('button', {onClick: update}, count.current, format(info))
            }

            await render(Value)
            await click()
            await click()
        } else if (name === 'reducer and incoming props') {
            let first
            function Child({step, change}) {
                function add(n, action) {
                    log('reduce', arguments.length, n, action, step)
                    return n + action * step
                }

                const [total, dispatch] = useReducer(add, 3, seed => {
                    log('init', seed)
                    return seed * 2
                })

                first ??= dispatch
                log('render', step, total, dispatch === first)
                function update() {
                    dispatch(1)
                    change(step + 1)
                    dispatch(2)
                    log('inside', total, host.textContent)
                }

                return h('button', {onClick: update}, total)
            }

            function Parent() {
                const [step, change] = useState(1)
                return h('section', null, h(Child, {step, change}))
            }

            await render(Parent)
            await click()
            await click()
        } else if (name === 'ref, memo and callback identity') {
            let last
            function Value({dep, label}) {
                const ref = useRef(label)
                const memo = useMemo(() => {
                    log('compute', label)
                    return {value: String(1 / dep)}
                }, [dep])

                const callback = useCallback(() => String(1 / dep), [dep])
                log('identity', ref === last?.ref, memo === last?.memo, callback === last?.callback)
                last = {ref, memo, callback}
                return h('span', null, ref.current, memo.value, callback())
            }

            for (const [label, dep] of [NaN, NaN, 0, -0, -0].entries()) {
                await render(Value, {label, dep})
            }
        } else if (name === 'equal state') {
            let next
            function Value() {
                const [n, set] = useState(NaN)
                useLayoutEffect(() => log('commit', String(1 / n)))
                return h('button', {onClick: () => set(next)}, String(1 / n))
            }

            await render(Value)
            for (next of [NaN, 0, -0, -0, n => n]) {
                await click()
            }
        } else if (name === 'effect dependencies and ref cleanup') {
            function Value({value, label}) {
                const ref = useRef(null)
                const record = phase => log(phase, label, ref.current?.textContent, ref.current?.isConnected)
                useLayoutEffect(() => {
                    record('layout')
                    return () => record('layout cleanup')
                }, [value])

                useEffect(() => {
                    record('passive')
                    return () => record('passive cleanup')
                }, [value])

                useEffect(() => {
                    record('once')
                    return () => record('once cleanup')
                }, [])

                useEffect(() => {
                    record('always')
                    return () => record('always cleanup')
                })

                return h('span', {ref}, label)
            }

            await render(Value, {value: 1, label: 'first'})
            await render(Value, {value: 1, label: 'second'})
            await render(Value, {value: 2, label: 'third'})
        } else if (name === 'parent and sibling effects') {
            function useTrace(id, n) {
                useLayoutEffect(() => {
                    log('layout', id, n, host.textContent)
                    return () => log('layout cleanup', id, n)
                }, [n])

                useEffect(() => {
                    log('passive', id, n, host.textContent)
                    return () => log('passive cleanup', id, n)
                }, [n])
            }

            function Child({id, n}) {
                useTrace(id, n)
                return h('span', null, id, n)
            }

            function Parent({n}) {
                useTrace('parent', n)
                return h('div', null, h(Child, {id: 'a', n}), h(Child, {id: 'b', n}))
            }

            await render(Parent, {n: 0})
            await render(Parent, {n: 1})
        } else if (name === 'updates from effects') {
            const done = Promise.withResolvers()
            function Counter() {
                const [n, set] = useState(0)
                useLayoutEffect(() => {
                    log('layout', n, host.textContent)
                    if (n === 0) {
                        set(1)
                    }
                }, [n])

                useEffect(() => {
                    log('passive', n, host.textContent)
                    if (n === 1) {
                        set(value => value + 1)
                        set(value => value + 1)
                    } else if (n === 3) {
                        done.resolve()
                    }
                }, [n])

                return h('span', null, n)
            }

            const timer = setTimeout(() => done.reject(new Error('Missing final effect')), 2000)
            try {
                await render(Counter, {}, done.promise)
            } finally {
                clearTimeout(timer)
            }
        } else if (name === 'effects after reorder and deletion') {
            const setters = {}
            function Row({id, version}) {
                const [n, set] = useState(0)
                setters[id] = set
                useLayoutEffect(() => {
                    log('layout', id)
                    return () => log('layout cleanup', id)
                }, [n, version])

                useEffect(() => {
                    log('passive', id)
                    return () => log('passive cleanup', id)
                }, [n, version])

                return id + n
            }

            function List({ids}) {
                return [...ids].map(id => h(Row, {key: id, id, version: ids.length}))
            }

            await render(List, {ids: 'ab'})
            await render(List, {ids: 'ba'})
            const update = () => {
                setters.b(1)
                setters.a(1)
            }

            if (api === React) {
                ReactDOM.flushSync(update)
            } else {
                update()
            }

            await tick()
            log('updated', host.textContent)
            await render(List, {ids: 'b'})
        } else if (name === 'keyed reorder and remount') {
            const setters = {}
            function Row({id}) {
                const [n, set] = useState(0)
                useEffect(() => {
                    setters[id] = set
                    log('mount', id)
                    return () => log('unmount', id)
                }, [])

                return h('button', {onClick: () => set(n + 1)}, id, n)
            }

            function List({ids}) {
                return h('section', null, ids.map(id => h(Row, {key: id, id})))
            }

            await render(List, {ids: ['a', 'b']})
            const a = host.querySelector('button')
            const stale = setters.a
            await click()
            await render(List, {ids: ['b', 'a']})
            log('moved', a === host.querySelector('button:last-child'))
            await render(List, {ids: ['b']})
            await render(List, {ids: ['a', 'b']})
            stale(99)
            await tick()
            log('remounted', a !== host.querySelector('button'), host.textContent)
        } else {
            throw new Error(name)
        }

        root.unmount()
        await tick()
        log('unmounted', host.textContent)
        host.remove()
        return trace
    }

    return {react: await run(React), gen: await run(gen)}
}

test('GenOptimizer Hooks match React DOM 18.3.1 in Chrome', async t => {
    const modules = path.resolve(process.argv[2] || '.cache/react/node_modules')
    const page = await openRuntime(t, '<body></body>')
    for (const name of ['react', 'react-dom']) {
        assert.equal(require(path.join(modules, name, 'package.json')).version, '18.3.1')
        await page.addScriptTag({path: path.join(modules, name, 'umd', name + '.production.min.js')})
    }

    for (const name of ['state batching', 'replacement and function values', 'reducer and incoming props', 'ref, memo and callback identity',
        'equal state', 'effect dependencies and ref cleanup', 'parent and sibling effects', 'updates from effects',
        'keyed reorder and remount', 'effects after reorder and deletion']) {
        await t.test(name, async () => {
            const {react, gen} = await page.evaluate(compare, name)
            assert.deepEqual(gen, react)
        })
    }
})
