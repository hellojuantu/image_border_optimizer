import GenMessage from "./gen_message"
import {es, sel} from "./gen_utils"

export default class GenScene {
    constructor(optimizer) {
        this.optimizer = optimizer
        this.canvas = optimizer.canvas
        this.context = optimizer.context
        this.elements = []
        this.pageClass = {}
        this.components = new Map()
        this.message = new GenMessage()
        this.lifetime = new AbortController()
    }

    static new(...args) {
        return new this(...args)
    }

    registerPageClass(prop) {
        for (let c of Object.keys(prop)) {
            if (Object.hasOwn(this.pageClass, c)) {
                throw new Error(`duplicated page class ${c}.`)
            }

            this.pageClass[c] = prop[c]
        }

        return this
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
        for (const name of this.components.keys()) {
            this.unbindComponent(name)
        }

        this.message.stack.remove()
    }

    registerGlobalEvents(sceneEvents, signal = this.lifetime.signal) {
        for (const entry of sceneEvents) {
            const {eventName, className, configToEvents, before, after, useCapture = false} = entry
            for (const element of es(sel(className))) {
                element.addEventListener(eventName, event => {
                    const target = event.target.closest('[data-value]')
                    if (!target || !element.contains(target)) {
                        return
                    }

                    const key = target.dataset.value
                    before?.(key, target, event)
                    configToEvents[key]?.(target, event)
                    after?.(key, target, event)
                    this.optimizer.requestDraw()
                }, {capture: useCapture, signal})
            }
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
