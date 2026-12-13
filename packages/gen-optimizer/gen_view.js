export function bindView(bindings) {
    const previous = new Map()
    return values => {
        for (const [name, value] of Object.entries(values)) {
            if (previous.has(name) && Object.is(previous.get(name), value)) {
                continue
            }

            bindings[name](value)
            previous.set(name, value)
        }
    }
}
