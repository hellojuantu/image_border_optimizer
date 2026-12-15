const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {openRuntime} = require('../test-support/runtime.cjs')

for (const {keys, fallback} of cartesian({
    keys: [
        {name: '1 to 2', initial: 1, next: 2},
        {name: '0 to string 0', initial: 0, next: '0'},
    ],
    fallback: ['text', 'element'],
})) {
    test(`a boundary reports the committed fallback once and a new key resets its state [${keys.name}, ${fallback}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const events = await page.evaluate(async ({keys, fallback}) => {
            const {GenComponent, createRoot, h} = await import('/index.js')
            const host = document.querySelector('main')
            const root = createRoot(host)
            const log = []
            const failure = new Error('offline')
            class Boundary extends GenComponent {
                static getDerivedStateFromError(error) {
                    const message = error.message
                    return {message: fallback === 'text' ? message : h('strong', {}, message)}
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

            render(keys.initial, false)
            render(keys.initial, true)
            render(keys.initial, false)
            render(keys.next, false)
            root.unmount()
            log.push(host.childNodes.length)
            return log
        }, {keys, fallback})

        assert.deepEqual(events, ['[ready]', true, true, '[offline]', '[offline]', '[offline]', '[ready]', 0])
    })
}

for (const {position, handler} of cartesian({
    position: ['first', 'last'],
    handler: ['onClick', 'onClickCapture'],
})) {
    test(`a portal state error releases only the failed subtree and its handlers [${position}, ${handler}]`, async t => {
        const page = await openRuntime(t, '<main></main><aside>keep</aside>')
        const events = await page.evaluate(async ({position, handler}) => {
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

                return h('button', {ref, [handler]() {
                    log.push('click')
                    setFailed(true)
                }}, 'panel')
            }

            const panel = h(Boundary, {}, createPortal(h(Panel), target))
            const sibling = createPortal(h('input'), target)
            root.render(position === 'first' ? [panel, sibling] : [sibling, panel])
            const field = target.querySelector('input')
            const button = ref.current
            button.click()
            await new Promise(resolve => setTimeout(resolve, 0))
            button.click()
            log.push(host.textContent, target.textContent, ref.current === null, button.isConnected, field.isConnected)
            root.unmount()
            log.push(target.childNodes.length, field.isConnected)
            return log
        }, {position, handler})

        assert.deepEqual(events, ['click', 'release', 'closed', 'keep', true, false, true, 1, false])
    })
}

for (const {sequence, placement} of cartesian({
    sequence: [
        {
            phases: ['mount', 'update', 'layout', 'passive'],
            expected: ['mount', 'update', 'release', 'layout', 'release', 'passive'],
        },
        {
            phases: ['passive', 'mount', 'layout', 'update'],
            expected: ['release', 'passive', 'mount', 'release', 'layout', 'update'],
        },
    ],
    placement: ['direct', 'nested'],
})) {
    test(`failed mounts and updates release subscriptions after lifecycle and effect errors [${sequence.phases.join(' → ')}, ${placement}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const events = await page.evaluate(async ({phases, placement}) => {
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

            for (const phase of phases) {
                function render(child) {
                    const content = placement === 'direct' ? child : h('section', {}, child)
                    root.render(h(Boundary, {key: phase}, content))
                }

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
        }, {phases: sequence.phases, placement})

        assert.deepEqual(events, sequence.expected)
    })
}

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

for (const {first, placement} of cartesian({
    first: ['boundary', 'child'],
    placement: ['direct', 'nested'],
})) {
    test(`a skipped boundary still catches a failed child update in the same batch [${first} first, ${placement}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const result = await page.evaluate(async ({first, placement}) => {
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

            const child = placement === 'direct' ? h(Child) : h('section', {}, h(Child))
            root.render(h(Boundary, {}, child))
            const queueBoundary = () => boundary.setState({queued: true})
            const queueChild = () => host.querySelector('button').click()
            if (first === 'boundary') {
                queueBoundary()
                queueChild()
            } else {
                queueChild()
                queueBoundary()
            }

            await new Promise(resolve => setTimeout(resolve, 0))
            const text = host.textContent
            root.unmount()
            return text
        }, {first, placement})

        assert.equal(result, 'failed')
    })
}

for (const {placement, count} of cartesian({
    placement: ['portal', 'inline'],
    count: [1, 2],
})) {
    test(`a boundary catches a direct child constructor error and abandons uncommitted siblings [${placement}, ${count} panels]`, async t => {
        const page = await openRuntime(t, '<main></main><aside>keep</aside>')
        const events = await page.evaluate(async ({placement, count}) => {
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

            const panels = Array.from({length: count}, () => h(Panel))
            const siblings = placement === 'portal' ? createPortal(panels, target) : panels
            root.render(h(Boundary, {}, siblings, h(Child)))
            log.push(host.textContent, target.childNodes.length, target.textContent)
            root.unmount()
            log.push(host.childNodes.length)
            return log
        }, {placement, count})

        assert.deepEqual(events, ['constructor', 1, 'keep', 0])
    })
}

for (const {phase, replacement} of cartesian({
    phase: ['unmount', 'layout', 'passive'],
    replacement: ['replacement', null],
})) {
    test(`a surviving boundary catches ${phase} cleanup errors and releases the subtree [${replacement}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const events = await page.evaluate(async ({phase, replacement}) => {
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
            root.render(h(Boundary, {}, replacement))
            await new Promise(resolve => setTimeout(resolve, 0))
            log.push(host.textContent)
            root.unmount()
            return log
        }, {phase, replacement})

        assert.deepEqual(events, ['released', phase])
    })
}

for (const {failure, fallback} of cartesian({
    failure: ['mount', 'update'],
    fallback: ['render', 'constructor'],
})) {
    test(`a fallback scheduled by componentDidCatch cannot retry its own failure [${failure}, ${fallback}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const result = await page.evaluate(async ({failure, fallback}) => {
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

            class BrokenFallback extends GenComponent {
                constructor() {
                    super()
                    throw new Error('fallback')
                }
            }

            class Inner extends GenComponent {
                componentDidCatch(error) {
                    caught.push(error.message)
                    if (caught.length < 3) {
                        this.setState({failed: true})
                    }
                }

                render({fail}) {
                    if (!fail) {
                        return 'ready'
                    }

                    if (this.state.failed && fallback === 'constructor') {
                        return h(BrokenFallback)
                    }

                    return h(Broken, {message: this.state.failed ? 'fallback' : 'initial'})
                }
            }

            const render = fail => root.render(h(Outer, {}, h(Inner, {fail})))
            if (failure === 'update') {
                render(false)
            }

            render(true)
            await new Promise(resolve => setTimeout(resolve, 0))
            const text = host.textContent
            root.unmount()
            return {text, caught}
        }, {failure, fallback})

        assert.deepEqual(result, {text: 'fallback', caught: ['initial']})
    })
}
