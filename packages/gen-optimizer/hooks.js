import GenComponent, {catchError, discardUpdate, parentView, provider, readContext, reuseProps, shallowEqual} from './gen_component.js'
import {didPatch, scheduleEffect, scheduleLayout, skipPatch} from './dom.js'
import {runAll} from './run_all.js'

let current
let nextId = 0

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
    return {index, previous, next}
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
        const queue = next.queue = {actions: [], value: next.value}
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

export function createContext(defaultValue) {
    const context = {defaultValue, Provider, Consumer}
    function Provider({children}) {
        return children
    }

    function Consumer({children}) {
        return children(useContext(context))
    }

    Provider[provider] = context
    return context
}

export function useContext(context) {
    const {next} = slot('context')
    next.value = current[readContext](context)
    return next.value
}

const compareProps = Symbol('compareProps')

export function memo(component, compare = shallowEqual) {
    function Memo(props) {
        return component(props)
    }

    Memo[provider] = component[provider]
    Memo[compareProps] = compare
    return Memo
}

export function useId() {
    const {previous, next} = slot('id')
    next.value = previous?.value ?? 'gen-' + nextId++
    return next.value
}

function unchanged(previous, deps) {
    return deps != null && previous?.deps?.length === deps.length
        && deps.every((value, i) => Object.is(value, previous.deps[i]))
}

function cached(kind, create, deps) {
    const {previous, next} = slot(kind)
    next.value = unchanged(previous, deps) ? previous.value : create()
    next.deps = deps
    return next.value
}

export function useMemo(create, deps) {
    return cached('memo', create, deps)
}

export function useCallback(callback, deps) {
    return cached('callback', () => callback, deps)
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

export function useImperativeHandle(ref, create, deps) {
    effect('imperative', () => {
        if (ref == null) {
            return
        }

        const handle = create()
        if (typeof ref === 'function') {
            const cleanup = ref(handle)
            return typeof cleanup === 'function' ? cleanup : () => ref(null)
        }

        ref.current = handle
        return () => {
            if (Object.is(ref.current, handle)) {
                ref.current = null
            }
        }
    }, deps == null ? deps : [...deps, ref])
}

function subscription(owner, index, subscribe) {
    function check() {
        const {effect, getSnapshot, value} = owner.slots[index]
        if (owner.signal.aborted || effect.check !== check) {
            return
        }

        let snapshot
        try {
            snapshot = getSnapshot()
        } catch {
            return owner.forceUpdate()
        }

        if (!Object.is(value, snapshot)) {
            owner.forceUpdate()
        }
    }

    return {subscribe, check, setup: () => subscribe(check)}
}

export function useSyncExternalStore(subscribe, getSnapshot) {
    const {index, previous, next} = slot('store')
    next.value = getSnapshot()
    next.getSnapshot = getSnapshot
    const reuse = previous && previous.effect.subscribe === subscribe
    next.effect = reuse ? previous.effect : subscription(current, index, subscribe)

    return next.value
}

function release(effect) {
    const cleanup = effect.cleanup
    if (cleanup) {
        effect.cleanup = null
        cleanup()
    }
}

function activate(owner, index, effect) {
    const active = () => !owner.signal.aborted && owner.slots[index].effect === effect
    if (!active()) {
        return
    }

    const cleanup = effect.setup()
    if (typeof cleanup === 'function') {
        if (active()) {
            effect.cleanup = cleanup
        } else {
            cleanup()
        }
    }
}

function guarded(owner, action, parent = owner[parentView]) {
    return () => {
        try {
            action()
        } catch (error) {
            if (!owner[catchError](error, {parent})) {
                throw error
            }
        }
    }
}

export class FunctionView extends GenComponent {
    constructor(type) {
        super()
        this.type = type
        this[provider] = type[provider]
    }

    shouldComponentUpdate(props) {
        return this.type[compareProps]?.(this.committedProps, props) ? reuseProps : true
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
                (!hook.queue && hook.kind !== 'store' && hook.kind !== 'context') || Object.is(hook.value, this.slots[index].value))) {
                this.consumeActions()
                this.next = null
                return skipPatch
            }

            return view
        } finally {
            current = outer
        }
    }

    [discardUpdate]() {
        for (const hook of this.slots) {
            if (hook.queue) {
                hook.queue.actions.length = 0
            }
        }

        this.next = null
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
            this.onCleanup(this.releaseEffects())
        }

        for (const [index, hook] of this.slots.entries()) {
            const old = previous?.[index].effect
            if (hook.effect && hook.effect !== old) {
                const cleanup = old && guarded(this, () => release(old))
                const setup = guarded(this, () => activate(this, index, hook.effect))
                if (hook.kind === 'passive' || hook.kind === 'store') {
                    scheduleEffect(cleanup, setup)
                } else {
                    scheduleLayout(cleanup, setup)
                }
            }

            if (hook.kind === 'store') {
                scheduleEffect(null, hook.effect.check)
            }
        }
    }

    releaseEffects() {
        const parent = this[parentView]
        return () => runAll(this.slots, hook => {
            if (hook.kind === 'passive' || hook.kind === 'store') {
                scheduleEffect(guarded(this, () => release(hook.effect), parent))
            } else if (hook.effect) {
                release(hook.effect)
            }
        })
    }
}
