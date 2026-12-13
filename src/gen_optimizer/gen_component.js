export default class GenComponent {
    state = {}
    #lifetime
    #props
    #pending

    constructor(scene) {
        this.scene = scene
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

    buildWith(...props) {
        const mounting = !this.#lifetime
        const lifetime = this.#lifetime ??= new AbortController()
        const pending = this.#pending
        this.#pending = null
        try {
            this.builder?.(...props)
            if (lifetime.signal.aborted) {
                return this
            }

            this.#props = props
            if (mounting) {
                this.setupEvents?.()
            }
        } catch (error) {
            if (this.#lifetime === lifetime) {
                if (mounting) {
                    this.unmount()
                } else {
                    this.#pending ??= pending
                }
            }

            throw error
        }

        return this
    }

    setState(update) {
        const lifetime = this.#lifetime
        if (!lifetime) {
            return
        }

        const patch = typeof update === 'function' ? update(this.state) : update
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
                this.buildWith(...this.#props)
            }
        }

        this.#pending = render
        queueMicrotask(render)
    }

    unmount() {
        const lifetime = this.#lifetime
        this.#pending = null
        this.#props = null
        this.#lifetime = null
        lifetime?.abort()
    }
}
