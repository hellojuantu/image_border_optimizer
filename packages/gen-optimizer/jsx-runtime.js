import {host, mountView} from './dom.js'
import {FunctionView} from './hooks.js'

export function Fragment({children}) {
    return children
}

function create(type) {
    return type.prototype?.[mountView] ? new type() : new FunctionView(type)
}

export function h(type, props, ...children) {
    if (typeof type !== 'function') {
        return host(type, props, children)
    }

    const {key, ...input} = props ?? {}
    if (children.length) {
        input.children = children.length === 1 ? children[0] : children
    }

    if (type === Fragment && key == null) {
        return input.children
    }

    return {type, key, props: input, children: [], create}
}

export function jsx(type, props, explicitKey) {
    const {key = explicitKey} = props
    if (typeof type === 'function') {
        return h(type, {...props, key})
    }

    const {children, ...attributes} = props
    return host(type, {...attributes, key}, [children])
}

export {jsx as jsxs}
