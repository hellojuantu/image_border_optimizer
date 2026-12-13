import {moveNode} from './gen_list.js'

function normalize(children) {
    const result = []
    const keys = new Set()
    for (const child of children.flat(Infinity)) {
        if (child == null || typeof child === 'boolean') {
            continue
        }

        if (typeof child === 'string' || typeof child === 'number') {
            result.push({type: null, text: String(child)})
            continue
        }

        if (typeof child.type !== 'string' || !Array.isArray(child.children)) {
            throw new TypeError('Expected a text or element child')
        }

        if (child.key != null) {
            if (keys.has(child.key)) {
                throw new Error('Duplicate sibling key')
            }

            keys.add(child.key)
        }

        result.push(child)
    }

    return result
}

export function h(type, props, ...children) {
    if (typeof type !== 'string' || !/^[a-z][a-z0-9-]*$/i.test(type)) {
        throw new TypeError('Expected an HTML tag name')
    }

    const {key, ...attributes} = props ?? {}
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

function eventType(name) {
    return name === 'onDoubleClick' ? 'dblclick' : name.slice(2).toLowerCase()
}

function patchProps(node, previous, next) {
    changes(previous, next, (name, value, old) => {
        if (/^on/i.test(name)) {
            const type = eventType(name)
            if (old) {
                node.removeEventListener(type, old)
            }

            if (value) {
                node.addEventListener(type, value)
            }
        } else if (name === 'style') {
            changes(old ?? {}, value ?? {}, (field, style) => {
                if (field.includes('-')) {
                    node.style.setProperty(field, style ?? '')
                } else {
                    node.style[field] = style ?? ''
                }
            })
        } else if ((name === 'value' || name === 'checked') && name in node) {
            if (value == null) {
                node[name] = name === 'checked' ? false : ''
            }
        } else {
            const attr = name === 'className' ? 'class' : name
            const flag = typeof value === 'boolean' && !/^(aria|data)-/.test(attr)
            if (value == null || (flag && !value)) {
                node.removeAttribute(attr)
            } else {
                node.setAttribute(attr, flag ? '' : String(value))
            }
        }
    })
}

function release(item) {
    if (item.view.type) {
        for (const [name, handler] of Object.entries(item.view.props)) {
            if (/^on/i.test(name) && handler) {
                item.node.removeEventListener(eventType(name), handler)
            }
        }

        item.children.forEach(release)
    }
}

function patch(parent, previous, view) {
    const doc = parent.ownerDocument
    if (!view.type) {
        const node = previous?.node ?? doc.createTextNode(view.text)
        if (previous && previous.view.text !== view.text) {
            node.data = view.text
        }

        return {view, node}
    }

    const node = previous?.node ?? doc.createElement(view.type)
    const {props} = view
    patchProps(node, previous?.view.props ?? {}, props)
    const children = reconcile(node, previous?.children ?? [], view.children)
    if (props.value != null && 'value' in node && node.value !== String(props.value)) {
        node.value = props.value
    }

    if (props.checked != null && 'checked' in node && node.checked !== props.checked) {
        node.checked = props.checked
    }

    return {view, node, children}
}

function reconcile(parent, previous, views) {
    if (!previous.length && !views.length) {
        return previous
    }

    const keyed = new Map()
    for (const item of previous) {
        if (item.view.key != null) {
            keyed.set(item.view.key, item)
        }
    }

    const removed = new Set(previous)
    const next = views.map((view, index) => {
        const item = view.key != null ? keyed.get(view.key) : previous[index]
        if (item && item.view.type === view.type && (view.key != null || item.view.key == null)) {
            removed.delete(item)
            return patch(parent, item, view)
        }

        return patch(parent, null, view)
    })

    for (const item of removed) {
        item.node.remove()
        release(item)
    }

    let cursor = parent.firstChild
    for (const {node} of next) {
        if (node !== cursor && node !== cursor?.nextSibling) {
            moveNode(parent, node, cursor)
        }

        cursor = node.nextSibling
    }

    return next
}

export function createRoot(container) {
    let items
    return {
        render(view) {
            if (items === null) {
                throw new Error('Cannot render an unmounted root')
            }

            const children = normalize([view])
            if (!items) {
                container.replaceChildren()
            }

            items = reconcile(container, items ?? [], children)
        },

        unmount() {
            if (items === null) {
                return
            }

            const mounted = items
            items = null
            if (mounted) {
                mounted.forEach(release)
                container.replaceChildren()
            }
        },
    }
}
