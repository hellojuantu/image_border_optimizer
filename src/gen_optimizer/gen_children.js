export function childSlot(parent, create) {
    const {signal} = parent
    let current
    let revision = 0

    function clear() {
        const previous = current
        current = null
        previous?.child.unmount()
    }

    parent.onCleanup(clear)
    return (key, ...props) => {
        if (signal.aborted) {
            return
        }

        const request = ++revision
        if (current && Object.is(current.key, key)) {
            return current.child.buildWith(...props)
        }

        clear()
        if (key == null || signal.aborted || request !== revision) {
            return
        }

        const child = create(key)
        if (signal.aborted || request !== revision) {
            child.unmount()
            return
        }

        current = {key, child}
        return child.buildWith(...props)
    }
}
