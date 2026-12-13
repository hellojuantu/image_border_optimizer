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

    listen(target, type, callback, capture = false) {
        target.addEventListener(type, callback, {signal: this.lifetime.signal, capture})
    }

    unmount() {
        this.lifetime.abort()
        const errors = []
        for (const name of this.components.keys()) {
            try {
                this.unbindComponent(name)
            } catch (error) {
                errors.push(error)
            }
        }

        if (errors.length) {
            throw errors.length === 1 ? errors[0] : new AggregateError(errors, 'Component cleanup failed')
        }
    }

    draw() {
        for (const element of this.elements) {
            element.draw()
        }
    }

    update() {
        for (const element of this.elements) {
            element.update()
        }
    }
}
