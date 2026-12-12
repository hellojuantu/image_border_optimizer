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
        this.#lifetime ??= new AbortController()
        this.#props = props
        this.#pending = null
        try {
            this.builder?.(...props)
            if (mounting) {
                this.setupEvents?.()
            }
        } catch (error) {
            if (mounting) {
                this.unmount()
            }

            throw error
        }

        return this
    }

    setState(patch) {
        if (!this.#lifetime || !Object.keys(patch).some(key => !Object.is(this.state[key], patch[key]))) {
            return
        }

        this.state = {...this.state, ...patch}
        if (this.#pending) {
            return
        }

        const render = () => {
            if (this.#pending === render) {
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
