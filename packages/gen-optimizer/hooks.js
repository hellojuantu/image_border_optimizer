import GenComponent from './gen_component.js'
import {afterRender, deferError, didPatch, scheduleEffect, skipPatch} from './dom.js'
import {runAll} from './run_all.js'

let current

function slot(kind) {
    if (!current) {
        throw new Error('Hooks must run inside a function component')
    }

    const index = current.next.length
    const previous = current.slots?.[index]
    if (current.slots && previous?.kind !== kind) {
        throw new Error('Hook order changed at index ' + index)
    }

    const next = {kind}
    current.next.push(next)
    return {previous, next}
}

function updateState(value, action) {
    return typeof action === 'function' ? action(value) : action
}

function state(kind, reducer, initial, init) {
    const {previous, next} = slot(kind)
    if (previous) {
        next.queue = previous.queue
        next.value = previous.value
        for (const action of previous.queue.actions) {
            next.value = reducer(next.value, action)
        }
    } else {
        const owner = current
        next.value = init ? init(initial) : initial
        const queue = next.queue = {actions: []}
        queue.dispatch = action => {
            if (owner.signal.aborted) {
                return
            }

            if (current) {
                throw new Error('Cannot update state during render')
            }

            if (kind === 'state' && !queue.actions.length && typeof action !== 'function' && Object.is(action, queue.value)) {
                return
            }

            queue.actions.push(action)
            owner.forceUpdate()
        }
    }

    next.consumed = next.queue.actions.length
    return [next.value, next.queue.dispatch]
}

export function useState(initial) {
    return state('state', updateState, initial, value => typeof value === 'function' ? value() : value)
}

export function useReducer(reducer, initial, init) {
    return state('reducer', reducer, initial, init)
}

export function useRef(initial) {
    const {previous, next} = slot('ref')
    next.value = previous?.value ?? {current: initial}
    return next.value
}

function unchanged(previous, deps) {
    return deps != null && previous?.deps?.length === deps.length
        && deps.every((value, i) => Object.is(value, previous.deps[i]))
}

function memo(kind, create, deps) {
    const {previous, next} = slot(kind)
    next.value = unchanged(previous, deps) ? previous.value : create()
    next.deps = deps
    return next.value
}

export function useMemo(create, deps) {
    return memo('memo', create, deps)
}

export function useCallback(callback, deps) {
    return memo('callback', () => callback, deps)
}

function effect(kind, setup, deps) {
    const {previous, next} = slot(kind)
    next.deps = deps
    next.effect = unchanged(previous, deps) ? previous.effect : {setup}
}

export function useLayoutEffect(setup, deps) {
    effect('layout', setup, deps)
}

export function useEffect(setup, deps) {
    effect('passive', setup, deps)
}

function release(effect) {
    const cleanup = effect?.cleanup
    if (cleanup) {
        effect.cleanup = null
        cleanup()
    }
}

function activate(owner, effect) {
    if (owner.signal.aborted) {
        return
    }

    const cleanup = effect.setup()
    if (typeof cleanup === 'function') {
        if (owner.signal.aborted) {
            cleanup()
        } else {
            effect.cleanup = cleanup
        }
    }
}

export class FunctionView extends GenComponent {
    constructor(type) {
        super()
        this.type = type
    }

    render(props) {
        const outer = current
        current = this
        this.next = []
        try {
            const {type} = this
            const view = type(props)
            if (this.slots && this.next.length !== this.slots.length) {
                throw new Error('Rendered fewer hooks than expected')
            }

            if (props === this.committedProps && this.next.some(hook => hook.consumed) && this.next.every((hook, index) =>
                !hook.queue || Object.is(hook.value, this.slots[index].value))) {
                this.consumeActions()
                this.next = null
                return skipPatch
            }

            return view
        } catch (error) {
            for (const hook of this.slots ?? []) {
                if (hook.queue) {
                    hook.queue.actions.length = 0
                }
            }

            throw error
        } finally {
            current = outer
        }
    }

    consumeActions() {
        for (const hook of this.next) {
            if (hook.queue) {
                hook.queue.value = hook.value
                hook.queue.actions.splice(0, hook.consumed)
            }
        }
    }

    [didPatch]() {
        this.consumeActions()
        this.committedProps = this.props
        const previous = this.slots
        this.slots = this.next
        this.next = null
        if (!previous && this.slots.some(hook => hook.effect)) {
            this.onCleanup(() => this.releaseEffects())
        }

        for (const [index, hook] of this.slots.entries()) {
            const old = previous?.[index].effect
            if (hook.effect && hook.effect !== old) {
                const cleanup = () => release(old)
                const setup = () => activate(this, hook.effect)
                if (hook.kind === 'layout') {
                    deferError(cleanup)
                    afterRender(setup)
                } else {
                    scheduleEffect(cleanup, setup)
                }
            }
        }
    }

    releaseEffects() {
        runAll(this.slots, hook => {
            if (hook.kind === 'layout') {
                release(hook.effect)
            } else if (hook.kind === 'passive') {
                scheduleEffect(() => release(hook.effect))
            }
        })
    }
}
