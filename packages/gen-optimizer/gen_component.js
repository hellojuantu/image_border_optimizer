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

    #shouldUpdate(props, state, lifetime) {
        this.state = this.#committed.state
        try {
            return this.shouldComponentUpdate(props, state) !== false
        } finally {
            if (this.#lifetime === lifetime) {
                this.state = state
            }
        }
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
        const state = this.state
        let repaint = true
        try {
            if (previous && !pending?.force && this.shouldComponentUpdate) {
                repaint = this.#shouldUpdate(props, state, lifetime)
                if (lifetime.signal.aborted) {
                    return this
                }
            }

            this.#props = props
            if (repaint) {
                this.render?.(props)
            }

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
                    if (pending?.queued) {
                        if (this.#pending) {
                            pending.callbacks.push(...this.#pending.callbacks)
                            pending.force ||= this.#pending.force
                        }

                        this.#pending = pending
                    }
                } else {
                    this.unmount()
                }
            }

            throw error
        }

        if (previous && repaint) {
            this.componentDidUpdate?.(previous.props, previous.state)
        }

        if (pending?.callbacks.length) {
            this.#runCallbacks(pending.callbacks, lifetime)
        }

        return this
    }

    #runCallbacks(callbacks, lifetime) {
        const errors = []
        for (const callback of callbacks) {
            if (lifetime.signal.aborted) {
                break
            }

            try {
                callback.call(this)
            } catch (error) {
                errors.push(error)
            }
        }

        if (errors.length) {
            throw errors.length === 1 ? errors[0] : new AggregateError(errors, 'Update callbacks failed')
        }
    }

    setState(update, callback) {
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
        this.#enqueue(callback)
    }

    forceUpdate(callback) {
        if (this.#lifetime) {
            this.#enqueue(callback, true)
        }
    }

    #enqueue(callback, force = false) {
        if (!this.#pending) {
            const pending = this.#pending = {callbacks: [], force: false, queued: true}
            const render = () => {
                if (this.#pending === pending) {
                    pending.queued = false
                    this.buildWith(this.props)
                }
            }

            if (!updates.length) {
                queueMicrotask(flushUpdates)
            }

            updates.push({order: this.#order, render})
        }

        this.#pending.force ||= force
        if (callback) {
            this.#pending.callbacks.push(callback)
        }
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
