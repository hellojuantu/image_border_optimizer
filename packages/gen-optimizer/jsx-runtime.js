import {h} from './dom.js'

export function Fragment({children}) {
    return children
}

export function jsx(type, props, key = props.key) {
    if (typeof type === 'function') {
        return h(type, {...props, key})
    }

    const {children, ...attributes} = props
    return h(type, {...attributes, key}, children)
}

export {jsx as jsxs}
