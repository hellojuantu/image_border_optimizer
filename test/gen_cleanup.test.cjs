const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {openRuntime} = require('../test-support/runtime.cjs')

for (const {nested, placement} of cartesian({
    nested: [false, true],
    placement: ['inline', 'portal'],
})) {
    test(`a throwing unmount leaves the replacement connected and owned by the root [nested=${nested}, ${placement}]`, async t => {
        const page = await openRuntime(t, '<main></main><aside></aside>')
        const events = await page.evaluate(async ({nested, placement}) => {
            const {createRoot, createPortal, GenComponent, h} = await import('/index.js')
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

            const render = child => root.render(nested ? h('section', null, child) : child)
            const target = document.querySelector('aside')
            const replacement = h(Replacement)
            const portal = placement === 'portal'
            render(h(Broken))
            try {
                render(portal ? createPortal(replacement, target) : replacement)
            } catch (error) {
                log.push(error.message)
            }

            window.dispatchEvent(new Event('ping'))
            root.unmount()
            window.dispatchEvent(new Event('ping'))
            return log
        }, {nested, placement})

        assert.deepEqual(events, [true, 'cleanup', 'event', 'released'])
    })
}

for (const {updating, subtree} of cartesian({
    updating: [false, true],
    subtree: [false, true],
})) {
    test(`refs never attach or detach for nodes discarded during a failed render [updating=${updating}, subtree=${subtree}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const events = await page.evaluate(async ({updating, subtree}) => {
            const {createRoot, GenComponent, h} = await import('/index.js')
            const root = createRoot(document.querySelector('main'))
            const log = []
            const ref = node => log.push(node ? node.isConnected : 'detach')
            class Broken extends GenComponent {
                render() {
                    throw new Error('render')
                }
            }

            if (updating) {
                root.render(h('div'))
            }

            const input = h('input', {ref})
            const child = subtree ? h('label', {ref}, input) : input
            try {
                root.render(h('section', {ref}, child, h(Broken)))
            } catch (error) {
                log.push(error.message)
            }

            root.render(h('input', {ref}))
            root.unmount()
            return log
        }, {updating, subtree})

        assert.deepEqual(events, ['render', true, 'detach'])
    })
}

for (const {reorder, count} of cartesian({
    reorder: [false, true],
    count: [1, 2],
})) {
    test(`a completed sibling keeps ownership of its new descendants after a render error [reorder=${reorder}, children=${count}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const events = await page.evaluate(async ({reorder, count}) => {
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

            const section = reorder ? {key: 'section'} : null
            const sibling = reorder ? {key: 'sibling'} : null
            const initial = [h('section', section), h(Sibling, sibling)]
            root.render(reorder ? initial.reverse() : initial)
            const children = Array.from({length: count}, () => h(Child))
            try {
                root.render([h('section', section, ...children), h(Sibling, {...sibling, fail: true})])
            } catch (error) {
                log.push(error.message)
            }

            window.dispatchEvent(new Event('ping'))
            root.unmount()
            window.dispatchEvent(new Event('ping'))
            return log
        }, {reorder, count})

        assert.deepEqual(events, ['sibling', ...Array(count).fill('event')])
    })
}

for (const {prebound, retries} of cartesian({
    prebound: [false, true],
    retries: [1, 2],
})) {
    test(`abandoned mount retries and partially updated handlers are released [prebound=${prebound}, retries=${retries}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const events = await page.evaluate(async ({prebound, retries}) => {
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

            const initial = prebound ? {onClick: () => log.push('initial')} : null
            try {
                root.render(h('div', initial, h(Retry, {fail: true})))
            } catch (error) {
                log.push(error.message)
            }

            const host = document.querySelector('main div')
            const children = Array.from({length: retries}, () => h(Retry))
            try {
                root.render(h('div', {onClick: () => log.push('click')}, ...children, h(Broken)))
            } catch (error) {
                log.push(error.message)
            }

            root.unmount()
            host.click()
            window.dispatchEvent(new Event('ping'))
            return log
        }, {prebound, retries})

        assert.deepEqual(events, ['mount', 'render'])
    })
}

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

for (const {nested, multiple} of cartesian({
    nested: [false, true],
    multiple: [false, true],
})) {
    test(`a replacement root mounted during cleanup retains its own nodes [nested=${nested}, multiple=${multiple}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const result = await page.evaluate(async ({nested, multiple}) => {
            const {createRoot, h} = await import('/index.js')
            const host = document.querySelector('main')
            const root = createRoot(host)
            const child = h('div', {ref: node => {
                if (!node) {
                    const replacement = multiple ? ['new ', h('em', null, 'root')] : h('p', null, 'new root')
                    createRoot(host).render(replacement)
                }
            }})

            root.render(nested ? h('section', null, child) : child)
            root.unmount()
            return host.textContent
        }, {nested, multiple})

        assert.equal(result, 'new root')
    })
}
