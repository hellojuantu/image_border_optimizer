const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {openRuntime} = require('../test-support/runtime.cjs')

test('keyed portals share a target without moving unrelated siblings or losing input focus', async t => {
    const page = await openRuntime(t, '<main></main><aside><b>before</b></aside>')
    const result = await page.evaluate(async () => {
        const {h, createPortal, createRoot} = await import('/index.js')
        const host = document.querySelector('main')
        const target = document.querySelector('aside')
        const before = target.firstChild
        const root = createRoot(host)
        function Pair({id}) {
            return [id, h('input', {defaultValue: id})]
        }

        function render(ids) {
            root.render(['start', ids && createPortal([...ids].map(id => h(Pair, {id, key: id})), target, 'fields'),
                createPortal(['other', h('button', {}, 'range')], target, 'actions'), 'end'])
        }

        render('ab')
        const field = target.querySelector('input')
        const button = target.querySelector('button')
        const after = document.createTextNode('after')
        target.append(after)
        field.value = 'edited'
        field.focus()
        render('bca')
        const events = [host.textContent, target.textContent, field === button.previousElementSibling,
            document.activeElement === field, field.value]

        render(null)
        events.push(target.textContent, target.querySelector('button') === button)
        root.unmount()
        events.push(host.childNodes.length, target.childNodes.length, target.firstChild === before, target.lastChild === after)
        return events
    })

    assert.deepEqual(result, ['startend', 'beforebcaotherrangeafter', true, true, 'edited',
        'beforeotherrangeafter', true, 0, 2, true, true])
})

test('portal children read context through memo and remount when the target changes', async t => {
    const page = await openRuntime(t, '<main></main><aside>left</aside><aside>right</aside>')
    const result = await page.evaluate(async () => {
        const {h, createRoot, createPortal, createContext, useContext, useState, useLayoutEffect, memo} = await import('/index.js')
        const root = createRoot(document.querySelector('main'))
        const [left, right] = document.querySelectorAll('aside')
        const Theme = createContext('default')
        const events = []
        function Panel() {
            const theme = useContext(Theme)
            const [count, set] = useState(0)
            useLayoutEffect(() => () => events.push('release'), [])
            return h('button', {onClick() {
                events.push('click')
                set(count + 1)
            }}, theme, count)
        }

        const Overlay = memo(({target}) => createPortal(h(Panel), target))
        function render(target, value) {
            root.render(h(Theme.Provider, {value}, h(Overlay, {target})))
        }

        render(left, 'light')
        const button = left.querySelector('button')
        button.click()
        await Promise.resolve()
        render(left, 'dark')
        events.push(left.textContent, left.querySelector('button') === button)
        render(right, 'dark')
        button.click()
        events.push(left.textContent, right.textContent, button.isConnected)
        root.unmount()
        events.push(right.textContent)
        return events
    })

    assert.deepEqual(result, ['click', 'leftdark1', true, 'release', 'left', 'rightdark0', false, 'release', 'right'])
})

test('portal children inherit source context while clicks follow the target DOM', async t => {
    const page = await openRuntime(t, '<main></main><aside></aside>')
    const events = await page.evaluate(async () => {
        const {createContext, createPortal, createRoot, h, useContext} = await import('/index.js')
        const Theme = createContext('default')
        const root = createRoot(document.querySelector('main'))
        const target = document.querySelector('aside')
        const events = []
        target.addEventListener('click', () => events.push('capture'), true)
        target.addEventListener('click', () => events.push('bubble'))

        function Button() {
            const theme = useContext(Theme)
            return h('button', {onClick: () => events.push(theme)}, 'Open')
        }

        root.render(h(Theme.Provider, {value: 'dark'},
            h('section', {onClick: () => events.push('source')}, createPortal(h(Button), target))))

        target.querySelector('button').click()
        root.unmount()
        return events
    })

    assert.deepEqual(events, ['capture', 'dark', 'bubble'])
})

test('a failed portal mount leaves unrelated target content intact and can be retried', async t => {
    const page = await openRuntime(t, '<aside>keep</aside>')
    const result = await page.evaluate(async () => {
        const {h, createRoot, createPortal, createRef} = await import('/index.js')
        const root = createRoot(document.createDocumentFragment())
        const target = document.querySelector('aside')
        const ref = createRef()
        function Fail() {
            throw new Error('failed')
        }

        const portal = createPortal(h('button', {ref}, 'ok'), target)
        const events = []
        try {
            root.render([portal, h(Fail)])
        } catch (error) {
            events.push(error.message, target.textContent, ref.current === null)
        }

        root.render(portal)
        events.push(ref.current.isConnected, target.textContent)
        root.unmount()
        events.push(ref.current === null, target.textContent)
        return events
    })

    assert.deepEqual(result, ['failed', 'keep', true, true, 'keepok', true, 'keep'])
})

for (const {destination, keyed} of cartesian({
    destination: ['left', 'right'],
    keyed: [false, true],
})) {
    test(`unmount releases a replaced portal after a sibling throws, target=${destination} keyed=${keyed}`, async t => {
        const page = await openRuntime(t, '<main></main><aside>left</aside><aside>right</aside>')
        const result = await page.evaluate(async ({destination, keyed}) => {
            const {h, createRoot, createPortal, createRef} = await import('/index.js')
            const [left, right] = document.querySelectorAll('aside')
            const events = []
            function Peer({fail}) {
                if (fail) {
                    throw new Error('peer')
                }

                return 'ready'
            }

            const root = createRoot(document.querySelector('main'))
            const ref = createRef()
            const key = keyed ? 'panel' : undefined
            const target = {left, right}[destination]
            root.render([createPortal('old', left, key), h(Peer)])
            try {
                root.render([createPortal(h('button', {ref}, 'new'), target, key), h(Peer, {fail: true})])
            } catch (error) {
                events.push(error.message)
            }

            root.unmount()
            events.push(left.textContent, right.textContent, ref.current === null)
            return events
        }, {destination, keyed})

        assert.deepEqual(result, ['peer', 'left', 'right', true])
    })
}

test('a portal before its parent in the document still receives new props before queued state', async t => {
    const page = await openRuntime(t, '<aside></aside><main></main>')
    const result = await page.evaluate(async () => {
        const {GenComponent, createRoot, createPortal, h, useState} = await import('/index.js')
        const host = document.querySelector('main')
        const target = document.querySelector('aside')
        const root = createRoot(host)
        let nextStep, counter
        class Counter extends GenComponent {
            state = {n: 0}

            render({step}) {
                counter = this
                return [step, '/', this.state.n]
            }
        }

        function Panel() {
            const [step, setStep] = useState(1)
            nextStep = setStep
            return createPortal(h(Counter, {step}), target)
        }

        root.render(h(Panel))
        counter.setState(({n}, {step}) => ({n: n + step}))
        nextStep(2)
        await Promise.resolve()
        const text = target.textContent
        root.unmount()
        return text
    })

    assert.equal(result, '2/2')
})
