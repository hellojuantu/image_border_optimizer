const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {openRuntime} = require('../test-support/runtime.cjs')

test('a throwing unmount leaves the replacement connected and owned by the root', async t => {
    const page = await openRuntime(t, '<main></main>')
    const events = await page.evaluate(async () => {
        const {createRoot, GenComponent, h} = await import('/index.js')
        const root = createRoot(document.querySelector('main'))
        const log = []
        class Broken extends GenComponent {
            render() {
                return h('div')
            }

            componentWillUnmount() {
                throw new Error('cleanup')
            }
        }

        class Replacement extends GenComponent {
            render() {
                return h('input', {ref: node => this.field = node})
            }

            componentDidMount() {
                log.push(this.field.isConnected)
                this.listen(window, 'ping', () => log.push('event'))
            }

            componentWillUnmount() {
                log.push('released')
            }
        }

        root.render(h(Broken))
        try {
            root.render(h(Replacement))
        } catch (error) {
            log.push(error.message)
        }

        window.dispatchEvent(new Event('ping'))
        root.unmount()
        window.dispatchEvent(new Event('ping'))
        return log
    })

    assert.deepEqual(events, [true, 'cleanup', 'event', 'released'])
})

test('refs never attach or detach for nodes discarded during a failed render', async t => {
    const page = await openRuntime(t, '<main></main>')
    const events = await page.evaluate(async () => {
        const {createRoot, GenComponent, h} = await import('/index.js')
        const root = createRoot(document.querySelector('main'))
        const log = []
        const ref = node => log.push(node ? node.isConnected : 'detach')
        class Broken extends GenComponent {
            render() {
                throw new Error('render')
            }
        }

        try {
            root.render(h('section', {ref}, h('input', {ref}), h(Broken)))
        } catch (error) {
            log.push(error.message)
        }

        root.render(h('input', {ref}))
        root.unmount()
        return log
    })

    assert.deepEqual(events, ['render', true, 'detach'])
})

test('a completed sibling keeps ownership of its new descendants after a render error', async t => {
    const page = await openRuntime(t, '<main></main>')
    const events = await page.evaluate(async () => {
        const {createRoot, GenComponent, h} = await import('/index.js')
        const root = createRoot(document.querySelector('main'))
        const log = []
        class Child extends GenComponent {
            render() {
                return h('button')
            }

            componentDidMount() {
                this.listen(window, 'ping', () => log.push('event'))
            }
        }

        class Sibling extends GenComponent {
            render({fail}) {
                if (fail) {
                    throw new Error('sibling')
                }

                return h('span')
            }
        }

        root.render([h('section'), h(Sibling)])
        try {
            root.render([h('section', null, h(Child)), h(Sibling, {fail: true})])
        } catch (error) {
            log.push(error.message)
        }

        window.dispatchEvent(new Event('ping'))
        root.unmount()
        window.dispatchEvent(new Event('ping'))
        return log
    })

    assert.deepEqual(events, ['sibling', 'event'])
})

test('abandoned mount retries and partially updated handlers are released', async t => {
    const page = await openRuntime(t, '<main></main>')
    const events = await page.evaluate(async () => {
        const {createRoot, GenComponent, h} = await import('/index.js')
        const root = createRoot(document.querySelector('main'))
        const log = []
        class Retry extends GenComponent {
            render() {
                return h('span')
            }

            componentDidMount() {
                this.listen(window, 'ping', () => log.push('leaked'))
                if (this.props.fail) {
                    throw new Error('mount')
                }
            }
        }

        class Broken extends GenComponent {
            render() {
                throw new Error('render')
            }
        }

        try {
            root.render(h('div', null, h(Retry, {fail: true})))
        } catch (error) {
            log.push(error.message)
        }

        const host = document.querySelector('main div')
        try {
            root.render(h('div', {onClick: () => log.push('click')}, h(Retry), h(Broken)))
        } catch (error) {
            log.push(error.message)
        }

        root.unmount()
        host.click()
        window.dispatchEvent(new Event('ping'))
        return log
    })

    assert.deepEqual(events, ['mount', 'render'])
})

for (const {placement, refType} of cartesian({
    placement: ['inline', 'portal'],
    refType: ['callback', 'object'],
})) {
    test(`unmount hooks see live ${placement} nodes via ${refType} refs before removal, replacement and root disposal`, async t => {
        const page = await openRuntime(t, '<main></main><aside></aside>')
        const events = await page.evaluate(async ({placement, refType}) => {
            const {createRoot, createPortal, createRef, GenComponent, h} = await import('/index.js')
            const root = createRoot(document.querySelector('main'))
            const target = document.querySelector('aside')
            const log = []
            class Field extends GenComponent {
                input = createRef()

                render() {
                    const attach = node => this.input.current = node
                    const callback = refType === 'callback'
                    return h('input', {ref: callback ? attach : this.input})
                }

                componentWillUnmount() {
                    log.push(this.input.current.isConnected)
                }
            }

            const portal = placement === 'portal'
            const field = () => portal ? createPortal(h(Field), target) : h(Field)
            root.render(field())
            root.render(null)
            root.render(h('div', null, field()))
            root.render(h('span'))
            root.render(field())
            root.unmount()
            log.push(document.querySelectorAll('input').length)
            return log
        }, {placement, refType})

        assert.deepEqual(events, [true, true, true, 0])
    })
}

test('a replacement root mounted during cleanup retains its own nodes', async t => {
    const page = await openRuntime(t, '<main></main>')
    const result = await page.evaluate(async () => {
        const {createRoot, h} = await import('/index.js')
        const host = document.querySelector('main')
        const root = createRoot(host)
        root.render(h('div', {ref: node => {
            if (!node) {
                createRoot(host).render(h('p', null, 'new root'))
            }
        }}))

        root.unmount()
        return host.textContent
    })

    assert.equal(result, 'new root')
})
