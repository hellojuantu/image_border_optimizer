import {placeNodes} from './gen_list.js'
import {runAll} from './run_all.js'

export const skipPatch = Symbol('skipPatch')
export const didPatch = Symbol('didPatch')
export const mountView = Symbol('mountView')
export const visitChildren = Symbol('visitChildren')

let effects
let passive

function flushPassive() {
    const batch = passive
    passive = null
    if (batch) {
        runAll([...batch.removals, ...batch.cleanups, ...batch.setups], action => action())
    }
}

export function scheduleEffect(cleanup, setup) {
    if (!passive) {
        passive = {removals: [], cleanups: [], setups: []}
        queueMicrotask(flushPassive)
    }

    if (setup) {
        if (cleanup) {
            passive.cleanups.push(cleanup)
        }

        passive.setups.push(setup)
    } else {
        passive.removals.push(cleanup)
    }
}

export function scheduleLayout(cleanup, setup) {
    if (cleanup) {
        effects.cleanups.push(cleanup)
    }

    afterRender(setup)
}

export function afterRender(effect) {
    if (effects) {
        effects.setups.push(effect)
    } else {
        effect()
    }
}

export function commit(render, isolated = false) {
    const outer = effects
    if (outer && !isolated) {
        return render()
    }

    const queue = effects = {cleanups: [], setups: []}
    if (!outer && passive) {
        rethrowAfterRender(flushPassive)
    }

    let result
    try {
        result = render()
    } catch (error) {
        queue.setups.push(() => {
            throw error
        })
    } finally {
        effects = outer
    }

    runAll(queue.cleanups.length ? queue.cleanups.concat(queue.setups) : queue.setups, effect => effect())
    return result
}

function normalize(children) {
    const result = []
    let keys
    for (const child of children.some(Array.isArray) ? children.flat(Infinity) : children) {
        if (child == null || typeof child === 'boolean') {
            continue
        }

        if (typeof child === 'string' || typeof child === 'number') {
            result.push({type: null, text: String(child)})
            continue
        }

        if ((typeof child.type !== 'string' && typeof child.type !== 'function') || !Array.isArray(child.children)) {
            throw new TypeError('Expected a text or element child')
        }

        if (child.key != null) {
            keys ??= new Set()
            if (keys.has(child.key)) {
                throw new Error('Duplicate sibling key')
            }

            keys.add(child.key)
        }

        result.push(child)
    }

    return result
}

export function createRef() {
    return {current: null}
}

export function host(type, props, children) {
    if (typeof type !== 'string' || !/^[a-z][a-z0-9-]*$/i.test(type)) {
        throw new TypeError('Expected an HTML tag name')
    }

    const {key, ...attributes} = props ?? {}
    const {ref} = attributes
    if (ref != null && typeof ref !== 'function' && !(typeof ref === 'object' && Object.hasOwn(ref, 'current'))) {
        throw new TypeError('Expected a callback or an object ref')
    }

    if (attributes.style != null && typeof attributes.style !== 'object') {
        throw new TypeError('Expected a style object')
    }

    for (const [name, value] of Object.entries(attributes)) {
        if (/^on/i.test(name) && value != null && typeof value !== 'function') {
            throw new TypeError('Expected an event handler')
        }
    }

    return {type, key, props: attributes, children: normalize(children)}
}

function changes(previous, next, apply) {
    for (const key of Object.keys(previous)) {
        if (!Object.hasOwn(next, key)) {
            apply(key, null, previous[key])
        }
    }

    for (const [key, value] of Object.entries(next)) {
        if (!Object.is(previous[key], value)) {
            apply(key, value, previous[key])
        }
    }
}

const handlers = new WeakMap()

function setHandler(node, name, handler) {
    let events = handlers.get(node)
    const current = events?.[name]
    if (current && handler) {
        current.handler = handler
        return
    }

    const capture = name.endsWith('Capture') && name !== 'onGotPointerCapture' && name !== 'onLostPointerCapture'
    const event = capture ? name.slice(0, -7) : name
    const type = event === 'onDoubleClick' ? 'dblclick' : event.slice(2).toLowerCase()
    if (!handler) {
        if (current) {
            node.removeEventListener(type, current, capture)
            delete events[name]
        }

        return
    }

    if (!events) {
        events = Object.create(null)
        handlers.set(node, events)
    }

    const listener = {
        handler,
        handleEvent(event) {
            this.handler.call(node, event)
        },
    }

    events[name] = listener
    node.addEventListener(type, listener, capture)
}

function patchProps(node, previous, next) {
    changes(previous, next, (name, value, old) => {
        if (name === 'ref' || name === 'defaultValue' || name === 'defaultChecked') {
            return
        }

        if (/^on/i.test(name)) {
            setHandler(node, name, value)
        } else if (name === 'style') {
            changes(old ?? {}, value ?? {}, (field, style) => {
                if (field.includes('-')) {
                    node.style.setProperty(field, style ?? '')
                } else {
                    node.style[field] = style ?? ''
                }
            })
        } else if ((name === 'value' || name === 'checked') && name in node) {
            if (old == null) {
                return
            }

            if (value == null && node.localName === 'select' && node.multiple) {
                node.selectedIndex = -1
            } else if (value == null) {
                node[name] = name === 'checked' ? false : ''
            }
        } else {
            let attr = name
            if (name === 'className') {
                attr = 'class'
            } else if (name === 'htmlFor') {
                attr = 'for'
            }

            const flag = typeof value === 'boolean' && !/^(aria-|data-|draggable$|spellcheck$|contenteditable$)/i.test(attr)
            if (value == null || (flag && !value)) {
                node.removeAttribute(attr)
            } else {
                node.setAttribute(attr, flag ? '' : String(value))
            }
        }
    })
}

function setRef(item, ref) {
    const previous = item.ref
    item.ref = null
    if (ref) {
        const binding = item.ref = {}
        afterRender(() => {
            if (item.ref === binding) {
                binding.ref = ref
                if (typeof ref === 'function') {
                    ref(item.node)
                } else {
                    ref.current = item.node
                }
            }
        })
    }

    const old = previous?.ref
    if (typeof old === 'function') {
        old(null)
    } else if (old?.current === item.node) {
        old.current = null
    }
}

export function rethrowAfterRender(action) {
    try {
        action()
    } catch (error) {
        afterRender(() => {
            throw error
        })
    }
}

function release(item) {
    if (item.view.type === createPortal) {
        runAll(item.children, remove)
    } else if (item.component) {
        item.removing = true
        item.anchor?.remove()
        item.component.unmount()
    } else if (item.view.type) {
        for (const name of Object.keys(handlers.get(item.node) ?? {})) {
            setHandler(item.node, name, null)
        }

        runAll([
            () => setRef(item, null),
            () => runAll(item.children, release),
        ], cleanup => cleanup())
    }
}

function remove(item) {
    try {
        release(item)
    } finally {
        if (!item.component) {
            item.node.remove()
        }
    }
}

function visit(item, callback) {
    if (item.component) {
        callback(item.component)
    } else if (item.live) {
        for (const child of item.children) {
            visit(child, callback)
        }
    }
}

function patchComponent(parent, previous, view, owner) {
    if (previous) {
        previous.component.buildWith(view.props)
        previous.view = view
        return previous
    }

    const component = view.create(view.type)
    const item = {
        view,
        component,
        children: [],
        removing: false,
        get node() {
            return this.anchor ?? this.children[0]?.node
        },
    }

    component[mountView]({
        owner,
        get node() {
            return item.node
        },
        [visitChildren](callback) {
            for (const child of item.children) {
                visit(child, callback)
            }
        },
        render(output) {
            const views = normalize([output])
            if (!views.length) {
                views.push({type: null, text: ''})
            }

            item.children = reconcile(parent, item.children, views, component, {nested: true})
            component[didPatch]?.()
        },
        unmount() {
            const first = item.node
            if (!item.removing && first?.parentNode && (first.previousSibling || first.nextSibling)) {
                item.anchor = parent.ownerDocument.createTextNode('')
                first.before(item.anchor)
            }

            runAll(item.children, remove)
        },
    }, view.props)

    return item
}

function selectOptions(node, value, {initial = false} = {}) {
    const selected = new Set(Array.isArray(value) ? value.map(String) : [String(value)])
    for (const option of node.options) {
        const match = selected.has(option.value)
        if (initial) {
            option.defaultSelected = match
        } else if (option.selected !== match) {
            option.selected = match
        }
    }
}

export function createPortal(children, container, key) {
    if (container?.nodeType !== 1 && container?.nodeType !== 11) {
        throw new TypeError('Expected a portal container')
    }

    return {type: createPortal, key, props: {container}, children: normalize([children])}
}

function patchPortal(parent, previous, view, owner) {
    const {container} = view.props
    const sameTarget = previous?.view.props.container === container
    const before = sameTarget ? previous.children : []
    const children = reconcile(container, before, view.children, owner, {nested: true})
    if (!before.length) {
        const nodes = []
        collectNodes(children, nodes)
        placeNodes(container, nodes, null)
    }

    if (previous && !sameTarget) {
        rethrowAfterRender(() => runAll(previous.children, remove))
    }

    const item = previous ?? {node: parent.ownerDocument.createTextNode(''), live: true}
    item.view = view
    item.children = children
    return item
}

function patch(parent, previous, view, owner, transfers) {
    if (view.type === createPortal) {
        return patchPortal(parent, previous, view, owner)
    }

    if (typeof view.type === 'function') {
        return patchComponent(parent, previous, view, owner)
    }

    if (previous?.view === view && !previous.live && previous.ref?.ref === view.props?.ref) {
        return previous
    }

    const doc = parent.ownerDocument
    if (!view.type) {
        const node = previous?.node ?? doc.createTextNode(view.text)
        if (previous && previous.view.text !== view.text) {
            node.data = view.text
        }

        return {view, node}
    }

    const svg = 'http://www.w3.org/2000/svg'
    const isSvg = view.type === 'svg' || (parent.namespaceURI === svg && parent.localName !== 'foreignObject')
    const node = previous?.node ?? (isSvg ? doc.createElementNS(svg, view.type) : doc.createElement(view.type))
    const {props} = view
    const children = reconcile(node, previous?.children ?? [], view.children, owner)
    patchProps(node, previous?.view.props ?? {}, props)
    if (!previous && props.defaultValue != null) {
        if (node.localName === 'select') {
            selectOptions(node, props.defaultValue, {initial: true})
        } else if ('defaultValue' in node) {
            node.defaultValue = props.defaultValue
        }
    }

    if (!previous && props.defaultChecked != null && 'defaultChecked' in node) {
        node.defaultChecked = props.defaultChecked
    }

    if (props.value != null && node.localName === 'select' && node.multiple) {
        selectOptions(node, props.value)
    } else if (props.value != null && 'value' in node && node.value !== String(props.value)) {
        const editingNumber = node.type === 'number' && doc.activeElement === node && node.value !== ''
            && props.value !== '' && node.valueAsNumber === Number(props.value)

        if (!editingNumber) {
            node.value = props.value
        }
    }

    if (props.checked != null && 'checked' in node && node.checked !== props.checked) {
        node.checked = props.checked
    }

    const item = previous ?? {node}
    const oldRef = item.ref?.ref
    item.view = view
    item.children = children
    item.live = props.value != null || props.checked != null || children.some(child => child.component || child.live)
    if (oldRef !== props.ref) {
        if (transfers) {
            transfers.push(item)
        } else {
            rethrowAfterRender(() => setRef(item, props.ref))
        }
    }

    return item
}

function collectNodes(items, nodes) {
    for (const item of items) {
        if (item.component && !item.anchor) {
            collectNodes(item.children, nodes)
        } else {
            nodes.push(item.node)
        }
    }
}

function reconcile(parent, previous, views, owner, {nested = false} = {}) {
    if (!previous.length && !views.length) {
        return previous
    }

    const hasNestedChildren = nested && previous.length > 0
    const anchor = hasNestedChildren ? previous[0].node.previousSibling : null
    if (previous.length === views.length && previous.every(({view, node, component}, i) =>
        view.type === views[i].type && Object.is(view.key, views[i].key) && !component?.signal.aborted
        && (nested || node === (i ? previous[i - 1].node?.nextSibling : parent.firstChild)))) {
        return views.map((view, index) => patch(parent, previous[index], view, owner))
    }

    const keyed = new Map()
    for (const item of previous) {
        if (item.view.key != null) {
            keyed.set(item.view.key, item)
        }
    }

    const transfers = []
    const removed = new Set(previous)
    const next = []
    const added = []
    try {
        for (const [index, view] of views.entries()) {
            const item = view.key != null ? keyed.get(view.key) : previous[index]
            if (item && item.view.type === view.type && (view.key != null || item.view.key == null) && !item.component?.signal.aborted) {
                removed.delete(item)
                next.push(patch(parent, item, view, owner, transfers))
            } else {
                const created = patch(parent, null, view, owner)
                added.push(created)
                next.push(created)
            }
        }
    } catch (error) {
        rethrowAfterRender(() => runAll(added, release))
        throw error
    }

    rethrowAfterRender(() => runAll(removed, remove))
    for (const item of transfers) {
        rethrowAfterRender(() => setRef(item, item.view.props.ref))
    }

    if (!nested || previous.length) {
        const nodes = []
        collectNodes(next, nodes)
        placeNodes(parent, nodes, anchor ? anchor.nextSibling : parent.firstChild)
    }

    return next
}

export function createRoot(container, owner) {
    let items
    return {
        [visitChildren](callback) {
            for (const item of items) {
                visit(item, callback)
            }
        },
        render(view) {
            commit(() => {
                if (items === null) {
                    throw new Error('Cannot render an unmounted root')
                }

                const children = normalize([view])
                if (!items) {
                    container.replaceChildren()
                }

                items = reconcile(container, items ?? [], children, owner)
            })
        },

        unmount() {
            if (items === null) {
                return
            }

            const mounted = items
            items = null
            if (mounted) {
                commit(() => runAll(mounted, remove))
            }
        },
    }
}

export function element(view) {
    if (typeof view?.type !== 'string') {
        throw new TypeError('Expected a host element')
    }

    return commit(() => patch(document.createDocumentFragment(), null, view).node)
}
