import {afterRender, commit, createRoot, deferError, mountView, skipPatch, visitChildren} from './dom.js'
import {runAll} from './run_all.js'

export const discardUpdate = Symbol('discardUpdate')

let nextOrder = 0
let updates = []
let activeBatch

function compareUpdates(a, b) {
    const left = a.root?.node
    const right = b.root?.node
    if (left && right && left !== right) {
        const position = left.compareDocumentPosition(right)
        if (!(position & Node.DOCUMENT_POSITION_DISCONNECTED)) {
            return position & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
        }
    }

    return a.order - b.order
}

function flushUpdates() {
    const batch = updates
    updates = []
    batch.sort(compareUpdates)
    commit(() => {
        try {
            activeBatch = batch.length > 1 ? new Set(batch) : null
            runAll(batch, job => job.render())
        } finally {
            activeBatch = null
        }
    })
}

export default class GenComponent {
    state = {}
    #lifetime
    #props
    #pending

    constructor(scene) {
        this.scene = scene
    }

    get props() {
        return this.#props
    }

    get signal() {
        return this.#lifetime?.controller.signal ?? AbortSignal.abort()
    }

    listen(target, type, handler, options = {}) {
        const settings = typeof options === 'boolean' ? {capture: options} : options
        target.addEventListener(type, handler, {...settings, signal: this.signal})
    }

    onCleanup(callback) {
        this.#lifetime?.cleanup.push(callback)
    }

    mount(container, props) {
        return this[mountView](createRoot(container), props)
    }

    [mountView](root, props) {
        if (this.#lifetime) {
            throw new Error('Component already mounted')
        }

        return this.#commit(props, true, root)
    }

    buildWith(props) {
        return this.#commit(props, true)
    }

    #commit(props, explicit, root) {
        // Manual parents can use updated refs to supply props to a queued child in componentDidUpdate.
        const isolated = !explicit && !this.#lifetime.root
        return commit(() => this.#render(props, explicit, root), isolated)
    }

    #flushChildren() {
        this.#lifetime?.root?.[visitChildren](child => {
            if (activeBatch.has(child.#pending)) {
                deferError(child.#pending.render)
            } else {
                child.#flushChildren()
            }
        })
    }

    #render(props, explicit, root) {
        const mounting = !this.#lifetime
        const lifetime = this.#lifetime ??= {
            order: nextOrder++, controller: new AbortController(), cleanup: [], root,
        }

        if (lifetime.rendering) {
            throw new Error('Component is already rendering')
        }

        const pending = this.#pending
        this.#pending = null
        const oldProps = this.props
        const oldState = this.state
        let nextState = oldState
        let repaint = explicit || pending?.force
        lifetime.rendering = true
        try {
            for (const update of pending?.patches ?? []) {
                const patch = typeof update === 'function' ? update.call(this, nextState, props) : update
                if (this.#lifetime !== lifetime) {
                    return this
                }

                if (patch != null) {
                    nextState = {...nextState, ...patch}
                    repaint = true
                }
            }

            if (repaint && !mounting && !pending?.force) {
                repaint = this.shouldComponentUpdate?.(props, nextState) !== false
                if (this.#lifetime !== lifetime) {
                    return this
                }
            }

            this.#props = props
            this.state = nextState
            if (repaint) {
                const view = this.render?.(props)
                if (this.#lifetime !== lifetime) {
                    return this
                }

                repaint = view !== skipPatch
                if (repaint) {
                    lifetime.root?.render(view)
                }
            }

            if (!repaint && activeBatch) {
                this.#flushChildren()
            }

            lifetime.rendering = false
            if (mounting && this.#lifetime === lifetime) {
                afterRender(() => {
                    if (this.#lifetime === lifetime) {
                        lifetime.mounted = true
                        try {
                            this.componentDidMount?.()
                        } catch (error) {
                            this.#failedMount(error)
                        }
                    }
                })
            }
        } catch (error) {
            if (this.#lifetime === lifetime) {
                if (mounting) {
                    this.#failedMount(error)
                } else {
                    this.state = oldState
                    this.#props = oldProps
                    if (explicit && pending) {
                        this.#restore(pending)
                    } else {
                        this[discardUpdate]?.()
                    }
                }
            }

            throw error
        } finally {
            lifetime.rendering = false
        }

        if (!mounting && repaint && this.#lifetime === lifetime) {
            afterRender(() => {
                if (this.#lifetime === lifetime) {
                    this.componentDidUpdate?.(oldProps, oldState)
                }
            })
        }

        if (pending?.callbacks.length) {
            afterRender(() => runAll(pending.callbacks, callback => {
                if (this.#lifetime === lifetime) {
                    callback.call(this)
                }
            }))
        }

        return this
    }

    #failedMount(error) {
        try {
            this.unmount()
        } catch (cleanup) {
            throw new AggregateError([error, cleanup], 'Mount and cleanup failed')
        }

        throw error
    }

    #restore(pending) {
        if (this.#pending) {
            pending.patches.push(...this.#pending.patches)
            pending.callbacks.push(...this.#pending.callbacks)
            pending.force ||= this.#pending.force
        }

        this.#pending = pending
    }

    setState(update, callback) {
        if (this.#lifetime && (update != null || callback)) {
            this.#enqueue(callback).patches.push(update)
        }
    }

    forceUpdate(callback) {
        if (this.#lifetime) {
            this.#enqueue(callback).force = true
        }
    }

    #enqueue(callback) {
        if (!this.#pending) {
            const pending = this.#pending = {patches: [], callbacks: [], force: false}
            pending.order = this.#lifetime.order
            pending.root = this.#lifetime.root
            pending.render = () => {
                if (this.#pending === pending) {
                    this.#commit(this.props, false)
                }
            }

            if (!updates.length) {
                queueMicrotask(flushUpdates)
            }

            updates.push(pending)
        }

        if (callback) {
            this.#pending.callbacks.push(callback)
        }

        return this.#pending
    }

    unmount() {
        const lifetime = this.#lifetime
        if (!lifetime) {
            return
        }

        this.#pending = null
        this.#lifetime = null
        const release = () => {
            if (lifetime.mounted) {
                this.componentWillUnmount?.()
            }
        }

        const detach = () => {
            if (!this.#lifetime) {
                this.#props = undefined
            }

            lifetime.controller.abort()
        }

        runAll([release, detach, ...lifetime.cleanup, () => lifetime.root?.unmount()], callback => callback())
    }
}
