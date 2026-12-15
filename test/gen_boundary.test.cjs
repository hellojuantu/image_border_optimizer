const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {openRuntime} = require('../test-support/runtime.cjs')

test('a boundary reports the committed fallback once and a new key resets its state', async t => {
    const page = await openRuntime(t, '<main></main>')
    const events = await page.evaluate(async () => {
        const {GenComponent, createRoot, h} = await import('/index.js')
        const host = document.querySelector('main')
        const root = createRoot(host)
        const log = []
        const failure = new Error('offline')
        class Boundary extends GenComponent {
            static getDerivedStateFromError(error) {
                return {message: error.message}
            }

            componentDidCatch(error, info) {
                log.push(error === failure, info.componentStack.includes('Child'), host.textContent)
            }

            render({children}) {
                return this.state.message ?? children
            }
        }

        function Child({fail}) {
            if (fail) {
                throw failure
            }

            return 'ready'
        }

        function render(key, fail) {
            root.render(['[', h(Boundary, {key}, h(Child, {fail})), ']'])
            log.push(host.textContent)
        }

        render(1, false)
        render(1, true)
        render(1, false)
        render(2, false)
        root.unmount()
        log.push(host.childNodes.length)
        return log
    })

    assert.deepEqual(events, ['[ready]', true, true, '[offline]', '[offline]', '[offline]', '[ready]', 0])
})

test('a portal state error releases only the failed subtree and its handlers', async t => {
    const page = await openRuntime(t, '<main></main><aside>keep</aside>')
    const events = await page.evaluate(async () => {
        const {GenComponent, createRoot, createPortal, createRef, h, useLayoutEffect, useState} = await import('/index.js')
        const host = document.querySelector('main')
        const target = document.querySelector('aside')
        const root = createRoot(host)
        const ref = createRef()
        const log = []
        class Boundary extends GenComponent {
            componentDidCatch(error) {
                this.setState({fallback: error.message})
            }

            render({children}) {
                return this.state.fallback ?? children
            }
        }

        function Panel() {
            const [failed, setFailed] = useState(false)
            useLayoutEffect(() => () => log.push('release'), [])
            if (failed) {
                throw new Error('closed')
            }

            return h('button', {ref, onClick() {
                log.push('click')
                setFailed(true)
            }}, 'panel')
        }

        root.render([h(Boundary, {}, createPortal(h(Panel), target)), createPortal(h('input'), target)])
        const field = target.querySelector('input')
        const button = ref.current
        button.click()
        await new Promise(resolve => setTimeout(resolve, 0))
        button.click()
        log.push(host.textContent, target.textContent, ref.current === null, button.isConnected, field.isConnected)
        root.unmount()
        log.push(target.childNodes.length, field.isConnected)
        return log
    })

    assert.deepEqual(events, ['click', 'release', 'closed', 'keep', true, false, true, 1, false])
})

test('failed mounts and updates release subscriptions after lifecycle and effect errors', async t => {
    const page = await openRuntime(t, '<main></main>')
    const events = await page.evaluate(async () => {
        const {GenComponent, createRoot, h, useEffect, useLayoutEffect} = await import('/index.js')
        const host = document.querySelector('main')
        const root = createRoot(host)
        const log = []
        class Boundary extends GenComponent {
            static getDerivedStateFromError(error) {
                return {message: error.message}
            }

            render({children}) {
                return this.state.message ?? children
            }
        }

        class Child extends GenComponent {
            render() {
                return 'child'
            }

            componentDidMount() {
                this.listen(window, 'ping', () => log.push('leaked listener'))
                if (this.props.fail) {
                    throw new Error('mount')
                }
            }

            componentDidUpdate() {
                throw new Error('update')
            }
        }

        function Effects({useHook, phase}) {
            useLayoutEffect(() => () => log.push('release'), [])
            useHook(() => {
                throw new Error(phase)
            }, [])

            return 'effects'
        }

        for (const phase of ['mount', 'update', 'layout', 'passive']) {
            const render = child => root.render(h(Boundary, {key: phase}, child))
            if (phase === 'update') {
                render(h(Child))
            }

            if (phase === 'mount' || phase === 'update') {
                render(h(Child, {fail: true}))
            } else {
                render(h(Effects, {phase, useHook: phase === 'layout' ? useLayoutEffect : useEffect}))
            }

            await new Promise(resolve => setTimeout(resolve, 0))
            window.dispatchEvent(new Event('ping'))
            log.push(host.textContent)
        }

        root.unmount()
        return log
    })

    assert.deepEqual(events, ['mount', 'update', 'release', 'layout', 'release', 'passive'])
})

for (const {phase, failure} of cartesian({
    phase: ['render', 'layout', 'passive', 'catch'],
    failure: ['mount', 'update'],
})) {
    test(`an outer boundary handles a ${phase} error during recovery from a child ${failure} failure`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const events = await page.evaluate(async ({phase, failure}) => {
            const {GenComponent, createRoot, h, useEffect, useLayoutEffect} = await import('/index.js')
            const host = document.querySelector('main')
            const root = createRoot(host)
            const log = []
            class Boundary extends GenComponent {
                static getDerivedStateFromError(error) {
                    return {message: error.message}
                }

                componentDidCatch() {
                    if (phase === 'catch' && this.props.fallback) {
                        throw new Error('catch')
                    }
                }

                render({children, fallback}) {
                    if (!this.state.message) {
                        return children
                    }

                    return fallback ?? this.state.message
                }
            }

            function Child({fail}) {
                if (fail) {
                    throw new Error('child')
                }

                return 'ready'
            }

            let attempted = false
            function Fallback() {
                const useHook = phase === 'passive' ? useEffect : useLayoutEffect
                useHook(() => {
                    if (phase !== 'catch' && !attempted) {
                        attempted = true
                        throw new Error(phase)
                    }
                }, [])

                if (phase === 'render') {
                    throw new Error('render')
                }

                return 'inner'
            }

            const fallback = h(Fallback)
            const render = fail => root.render(h(Boundary, {}, h(Boundary, {fallback}, h(Child, {fail}))))
            if (failure === 'update') {
                render(false)
                log.push(host.textContent)
            }

            render(true)
            await new Promise(resolve => setTimeout(resolve, 0))
            log.push(host.textContent)
            root.unmount()
            log.push(host.childNodes.length)
            return log
        }, {phase, failure})

        const updating = failure === 'update'
        assert.deepEqual(events, updating ? ['ready', phase, 0] : [phase, 0])
    })
}

test('a skipped boundary still catches a failed child update in the same batch', async t => {
    const page = await openRuntime(t, '<main></main>')
    const result = await page.evaluate(async () => {
        const {GenComponent, createRoot, h, useState} = await import('/index.js')
        const host = document.querySelector('main')
        const root = createRoot(host)
        let boundary
        class Boundary extends GenComponent {
            static getDerivedStateFromError(error) {
                return {message: error.message}
            }

            componentDidMount() {
                boundary = this
            }

            shouldComponentUpdate() {
                return false
            }

            render({children}) {
                return this.state.message ?? children
            }
        }

        function Child() {
            const [failed, setFailed] = useState(false)
            if (failed) {
                throw new Error('failed')
            }

            return h('button', {onClick: () => setFailed(true)}, 'ready')
        }

        root.render(h(Boundary, {}, h(Child)))
        boundary.setState({queued: true})
        host.querySelector('button').click()
        await new Promise(resolve => setTimeout(resolve, 0))
        const text = host.textContent
        root.unmount()
        return text
    })

    assert.equal(result, 'failed')
})

test('a boundary catches a direct child constructor error and abandons uncommitted siblings', async t => {
    const page = await openRuntime(t, '<main></main><aside>keep</aside>')
    const events = await page.evaluate(async () => {
        const {GenComponent, createRoot, createPortal, h, useLayoutEffect} = await import('/index.js')
        const host = document.querySelector('main')
        const target = document.querySelector('aside')
        const root = createRoot(host)
        const log = []
        class Boundary extends GenComponent {
            static getDerivedStateFromError(error) {
                return {message: error.message}
            }

            render({children}) {
                return this.state.message ?? children
            }
        }

        class Child extends GenComponent {
            constructor() {
                super()
                throw new Error('constructor')
            }
        }

        function Panel() {
            useLayoutEffect(() => log.push('mounted'), [])
            return h('input', {ref: () => log.push('ref')})
        }

        root.render(h(Boundary, {}, createPortal(h(Panel), target), h(Child)))
        log.push(host.textContent, target.childNodes.length, target.textContent)
        root.unmount()
        log.push(host.childNodes.length)
        return log
    })

    assert.deepEqual(events, ['constructor', 1, 'keep', 0])
})

for (const phase of ['unmount', 'layout', 'passive']) {
    test(`a surviving boundary catches ${phase} cleanup errors and releases the subtree`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const events = await page.evaluate(async phase => {
            const {GenComponent, createRoot, h, useEffect, useLayoutEffect} = await import('/index.js')
            const host = document.querySelector('main')
            const root = createRoot(host)
            const log = []
            class Boundary extends GenComponent {
                static getDerivedStateFromError(error) {
                    return {message: error.message}
                }

                render({children}) {
                    return this.state.message ?? children
                }
            }

            class Child extends GenComponent {
                componentDidMount() {
                    this.onCleanup(() => log.push('released'))
                }

                componentWillUnmount() {
                    throw new Error('unmount')
                }

                render() {
                    return 'child'
                }
            }

            function Effects() {
                const useHook = phase === 'layout' ? useLayoutEffect : useEffect
                useHook(() => () => {
                    throw new Error(phase)
                }, [])

                useHook(() => () => log.push('released'), [])
                return 'effects'
            }

            const child = phase === 'unmount' ? h(Child) : h(Effects)
            root.render(h(Boundary, {}, h(() => child)))
            await Promise.resolve()
            root.render(h(Boundary, {}, 'replacement'))
            await new Promise(resolve => setTimeout(resolve, 0))
            log.push(host.textContent)
            root.unmount()
            return log
        }, phase)

        assert.deepEqual(events, ['released', phase])
    })
}

test('a fallback scheduled by componentDidCatch cannot retry its own failure', async t => {
    const page = await openRuntime(t, '<main></main>')
    const result = await page.evaluate(async () => {
        const {GenComponent, createRoot, h} = await import('/index.js')
        const host = document.querySelector('main')
        const root = createRoot(host)
        const caught = []
        class Outer extends GenComponent {
            static getDerivedStateFromError(error) {
                return {message: error.message}
            }

            render({children}) {
                return this.state.message ?? children
            }
        }

        function Broken({message}) {
            throw new Error(message)
        }

        class Inner extends GenComponent {
            componentDidCatch(error) {
                caught.push(error.message)
                if (caught.length < 3) {
                    this.setState({failed: true})
                }
            }

            render() {
                return h(Broken, {message: this.state.failed ? 'fallback' : 'initial'})
            }
        }

        root.render(h(Outer, {}, h(Inner)))
        await new Promise(resolve => setTimeout(resolve, 0))
        const text = host.textContent
        root.unmount()
        return {text, caught}
    })

    assert.deepEqual(result, {text: 'fallback', caught: ['initial']})
})
