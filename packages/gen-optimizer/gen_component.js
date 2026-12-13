let nextOrder = 0
let updates = []

function flushUpdates() {
    const batch = updates
    updates = []
    batch.sort((a, b) => a.order - b.order)
    for (const {render} of batch) {
        try {
            render()
        } catch (error) {
            queueMicrotask(() => {
                throw error
            })
        }
    }
}

export default class GenComponent {
    state = {}
    #lifetime
    #order
    #props
    #committed
    #pending

    constructor(scene) {
        this.scene = scene
    }

    get props() {
        return this.#props
    }

    get signal() {
        return this.#lifetime?.signal ?? AbortSignal.abort()
    }

    listen(target, type, handler, options = {}) {
        const settings = typeof options === 'boolean' ? {capture: options} : options
        target.addEventListener(type, handler, {...settings, signal: this.signal})
    }

    onCleanup(callback) {
        this.signal.addEventListener('abort', callback, {once: true})
    }

    buildWith(props) {
        if (!this.#lifetime) {
            this.#lifetime = new AbortController()
            this.#order = nextOrder++
        }

        const lifetime = this.#lifetime
        const previous = this.#committed
        const pending = this.#pending
        this.#pending = null
        this.#props = props
        const state = this.state
        try {
            this.render?.(props)
            if (lifetime.signal.aborted) {
                return this
            }

            this.#committed = {props, state}
            if (!previous) {
                this.componentDidMount?.()
            }
        } catch (error) {
            if (this.#lifetime === lifetime) {
                if (previous) {
                    this.#props = previous.props
                    this.#pending ??= pending
                } else {
                    this.unmount()
                }
            }

            throw error
        }

        if (previous) {
            this.componentDidUpdate?.(previous.props, previous.state)
        }

        return this
    }

    setState(update) {
        const lifetime = this.#lifetime
        if (!lifetime) {
            return
        }

        const patch = typeof update === 'function' ? update(this.state, this.props) : update
        if (lifetime.signal.aborted || patch == null) {
            return
        }

        if (!Object.keys(patch).some(key => !Object.is(this.state[key], patch[key]))) {
            return
        }

        this.state = {...this.state, ...patch}
        if (this.#pending) {
            return
        }

        const render = () => {
            if (this.#pending === render) {
                this.#pending = null
                this.buildWith(this.props)
            }
        }

        this.#pending = render
        if (!updates.length) {
            queueMicrotask(flushUpdates)
        }

        updates.push({order: this.#order, render})
    }

    unmount() {
        const lifetime = this.#lifetime
        if (!lifetime) {
            return
        }

        const committed = this.#committed
        this.#pending = null
        this.#committed = null
        this.#lifetime = null
        this.#props = committed?.props
        try {
            if (committed) {
                this.componentWillUnmount?.()
            }
        } finally {
            if (!this.#lifetime) {
                this.#props = undefined
            }

            lifetime.abort()
        }
    }
}
