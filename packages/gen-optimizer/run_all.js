export function runAll(items, run) {
    const errors = []
    for (const item of items) {
        try {
            run(item)
        } catch (error) {
            errors.push(error)
        }
    }

    if (errors.length) {
        throw errors.length === 1 ? errors[0] : new AggregateError(errors, 'Multiple callbacks failed')
    }
}
