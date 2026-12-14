import {listen} from './listen.js'
import {runAll} from './run_all.js'

export default class GenScene {
    constructor(optimizer) {
        this.optimizer = optimizer
        this.canvas = optimizer.canvas
        this.context = optimizer.context
        this.elements = []
        this.components = new Map()
        this.lifetime = new AbortController()
    }

    bindComponent(name, component) {
        if (this.components.has(name)) {
            throw new Error(`duplicated component ${name}`)
        }

        this.components.set(name, component)
        return component
    }

    getComponent(name) {
        return this.components.get(name)
    }

    unbindComponent(name) {
        const component = this.components.get(name)
        this.components.delete(name)
        component?.unmount()
    }

    listen(target, type, handler, options) {
        listen(this.lifetime.signal, target, type, handler, options)
    }

    unmount() {
        this.lifetime.abort()
        runAll(this.components.keys(), name => this.unbindComponent(name))
    }

    draw() {
        this.#visit('draw')
    }

    update() {
        this.#visit('update')
    }

    #visit(method) {
        for (const element of this.elements) {
            if (this.lifetime.signal.aborted) {
                break
            }

            element[method]()
        }
    }
}
