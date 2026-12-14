import {afterRender, commit, createRoot, rethrowAfterRender, mountView, skipPatch, visitChildren} from './dom.js'
import {listen} from './listen.js'
import {runAll} from './run_all.js'

export const discardUpdate = Symbol('discardUpdate')

let nextOrder = 0
let updates = []
let activeBatch
let changingProviders = 0

export const reuseProps = Symbol('reuseProps')
export const catchError = Symbol('catchError')
export const parentView = Symbol('parentView')
export const readContext = Symbol('readContext')
export const provider = Symbol('provider')

export function shallowEqual(left, right) {
    if (Object.is(left, right)) {
        return true
    }

    if (!left || !right || typeof left !== 'object' || typeof right !== 'object') {
        return false
    }

    const keys = Object.keys(left)
    return keys.length === Object.keys(right).length
        && keys.every(key => Object.hasOwn(right, key) && Object.is(left[key], right[key]))
}

function compareUpdates(a, b) {
    let first = a.lifetime
    let second = b.lifetime
    while (first.depth > second.depth) {
        first = first.parent
    }

    while (second.depth > first.depth) {
        second = second.parent
    }

    if (first === second) {
        return a.lifetime.depth - b.lifetime.depth
    }

    while (first.parent !== second.parent) {
        first = first.parent
        second = second.parent
    }

    const left = first.root?.node
    const right = second.root?.node
    if (left && right && left !== right) {
        const position = left.compareDocumentPosition(right)
        if (!(position & Node.DOCUMENT_POSITION_DISCONNECTED)) {
            return position & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
        }
    }

    return first.order - second.order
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

    #lookup(context) {
        for (let parent = this[parentView]; parent; parent = parent.parent) {
            if (parent.component[provider] === context) {
                return parent.component.props.value
            }
        }

        return context.defaultValue
    }

    [readContext](context) {
        const value = this.#lookup(context)
        const dependencies = this.#lifetime.contexts ??= new Map()
        dependencies.set(context, value)
        return value
    }

    #contextChanged() {
        for (const [context, value] of this.#lifetime?.contexts ?? []) {
            if (!Object.is(this.#lookup(context), value)) {
                return true
            }
        }

        return false
    }

    get signal() {
        return this.#lifetime?.controller.signal ?? AbortSignal.abort()
    }

    listen(target, type, handler, options) {
        listen(this.signal, target, type, handler, options)
    }

    onCleanup(callback) {
        this.#lifetime?.cleanup.push(callback)
    }

    mount(container, props) {
        return this[mountView](createRoot(container, this), props)
    }

    [mountView](root, props) {
        if (this.#lifetime) {
            throw new Error('Component already mounted')
        }

        return this.#commit(props, {root})
    }

    buildWith(props) {
        return this.#commit(props)
    }

    #commit(props, {explicit = true, root} = {}) {
        const queuedManualUpdate = !explicit && !this.#lifetime.root
        return commit(() => this.#render(props, explicit, root), queuedManualUpdate)
    }

    get [parentView]() {
        return this.#lifetime?.parent
    }

    [catchError](error, {parent = this[parentView], duringRender = false} = {}) {
        const stack = ['    at ' + (this.type?.name || this.constructor.name)]
        for (let lifetime = parent; lifetime; lifetime = lifetime.parent) {
            const node = lifetime.component
            stack.push('    at ' + (node.type?.name || node.constructor.name))
            if (node.#lifetime !== lifetime || lifetime.recovering || !(node.constructor.getDerivedStateFromError || node.componentDidCatch)) {
                continue
            }

            const failure = {error, info: {componentStack: stack.join('\n')}}
            if (duringRender && lifetime.patching) {
                lifetime.failure ??= failure
                return false
            }

            const pending = node.#enqueue()
            pending.failure ??= failure
            pending.force = true
            return true
        }

        return false
    }

    #patch(lifetime, view) {
        lifetime.patching = true
        try {
            lifetime.root?.render(view)
        } catch (error) {
            if (lifetime.recovering || !(this.constructor.getDerivedStateFromError || this.componentDidCatch)) {
                throw error
            }

            this.#recover(lifetime, lifetime.failure ?? {error, info: {componentStack: '    at ' + this.constructor.name}})
        } finally {
            lifetime.patching = false
        }
    }

    #recover(lifetime, failure) {
        const {error, info} = failure
        lifetime.recovering = true
        lifetime.failure = null
        lifetime.root.render(null)
        const derive = this.constructor.getDerivedStateFromError
        if (derive) {
            this.state = {...this.state, ...derive(error)}
            lifetime.root.render(this.render(this.props))
        }

        afterRender(() => {
            if (this.#lifetime === lifetime) {
                try {
                    this.componentDidCatch?.(error, info)
                    if (this.#pending) {
                        this.#pending.recovering = true
                    }
                } catch (cause) {
                    if (!this[catchError](cause)) {
                        throw cause
                    }
                }
            }
        })
    }

    #flushChildren() {
        this.#lifetime?.root?.[visitChildren](child => {
            if (changingProviders && child.#contextChanged()) {
                child.buildWith(child.props)
            } else if (activeBatch?.has(child.#pending)) {
                rethrowAfterRender(child.#pending.render)
            } else {
                child.#flushChildren()
            }
        })
    }

    #render(props, explicit, root) {
        const mounting = !this.#lifetime
        if (mounting) {
            const owner = root?.owner
            const parent = owner ? owner.#lifetime : undefined
            this.#lifetime = {
                component: this,
                parent,
                depth: parent ? parent.depth + 1 : 0,
                order: nextOrder++,
                controller: new AbortController(),
                cleanup: [],
                root,
            }
        }

        const lifetime = this.#lifetime

        if (lifetime.rendering) {
            throw new Error('Component is already rendering')
        }

        const pending = this.#pending
        this.#pending = null
        const oldProps = this.props
        const oldState = this.state
        const oldContexts = lifetime.contexts
        const changing = this[provider] && !mounting && !Object.is(oldProps.value, props.value)
        if (changing) {
            changingProviders++
        }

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
                const decision = this.#contextChanged() || this.shouldComponentUpdate?.(props, nextState)
                if (decision === reuseProps) {
                    props = oldProps
                }

                repaint = decision !== false && decision !== reuseProps
                if (this.#lifetime !== lifetime) {
                    return this
                }
            }

            this.#props = props
            this.state = nextState
            if (pending?.failure) {
                this.#recover(lifetime, pending.failure)
            } else if (repaint) {
                lifetime.recovering = !!pending?.recovering
                lifetime.contexts = null
                if (this.constructor.contextType) {
                    this.context = this[readContext](this.constructor.contextType)
                }

                const view = this.render?.(props)
                if (this.#lifetime !== lifetime) {
                    return this
                }

                repaint = view !== skipPatch
                if (repaint) {
                    this.#patch(lifetime, view)
                }
            }

            if (!repaint && (activeBatch || changingProviders)) {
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
                            if (!this[catchError](error)) {
                                this.#failedMount(error)
                            }
                        }
                    }
                })
            }
        } catch (error) {
            if (this.#lifetime === lifetime) {
                if (mounting) {
                    this[catchError](error, {duringRender: true})
                    this.#failedMount(error)
                } else {
                    lifetime.contexts = oldContexts
                    if (this.constructor.contextType) {
                        this.context = oldContexts.get(this.constructor.contextType)
                    }

                    this.state = oldState
                    this.#props = oldProps
                    if (explicit && pending) {
                        this.#restore(pending)
                    } else {
                        this[discardUpdate]?.()
                    }
                }
            }

            if (!this[catchError](error, {duringRender: true})) {
                throw error
            }

            return this
        } finally {
            lifetime.failure = null
            if (changing) {
                changingProviders--
            }

            lifetime.rendering = false
        }

        if (!mounting && repaint && this.#lifetime === lifetime) {
            afterRender(() => {
                if (this.#lifetime === lifetime) {
                    try {
                        this.componentDidUpdate?.(oldProps, oldState)
                    } catch (error) {
                        if (!this[catchError](error)) {
                            throw error
                        }
                    }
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
            throw new AggregateError([error, cleanup], 'Mount and cleanup failed', {cause: cleanup})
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
            pending.lifetime = this.#lifetime
            pending.render = () => {
                if (this.#pending === pending) {
                    this.#commit(this.props, {explicit: false})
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

        try {
            runAll([release, detach, ...lifetime.cleanup, () => lifetime.root?.unmount()], callback => callback())
        } catch (error) {
            if (!this[catchError](error, {parent: lifetime.parent})) {
                throw error
            }
        }
    }
}

export class PureComponent extends GenComponent {
    shouldComponentUpdate(props, state) {
        return !shallowEqual(this.props, props) || !shallowEqual(this.state, state)
    }
}
