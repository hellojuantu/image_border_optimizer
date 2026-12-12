import GenMessage from "./gen_message";
import {bindAll, log, sel} from "./gen_utils";

export default class GenScene {
    constructor(optimizer) {
        this.optimizer = optimizer
        this.canvas = optimizer.canvas
        this.context = optimizer.context
        this.panels = optimizer.panels
        this.ratio = optimizer.ratio
        this.elements = []
        this.events = {}
        this.pageClass = {}
        this.components = {}
        this.inUsedComponentNames = []
        this.pointInScene = false
        this.clickInScene = false
        this.message = new GenMessage()
        this.setupMouseleave()
        this.pageLoading()
    }

    static new(...args) {
        return new this(...args)
    }

    refreshConfig(tempImages) {

    }

    updateActivePanelSnapshot() {

    }

    pageLoading() {

    }

    setupMouseleave() {
        this.optimizer.resgisterMouse((event, action) => {
            if (action == 'mouseleave') {
                this.pointInScene = false
                log('mouseleave canvas', this.pointInScene)
            } else if (action == 'mouseenter') {
                this.pointInScene = true
                log("mouseenter canvas", this.pointInScene)
            } else if (action == 'clickinscene') {
                this.clickInScene = true
            } else if (action == 'clickoutscene') {
                this.clickInScene = false
            }
        })
    }

    registerPageClass(prop) {
        for (let c of Object.keys(prop)) {
            if (this.pageClass.c !== undefined) {
                throw new Error(`duplicated page class ${c}.`)
            }
            this.pageClass[c] = prop[c]
        }
        return this
    }

    bindComponent(name, component) {
        if (this.components[name] != null) {
            throw new Error(`duplicated component ${name}`)
        }
        this.components[name] = component
    }

    getComponent(name) {
        return this.components[name]
    }

    registerGlobalEvents(sceneEvents) {
        let self = this
        log("scene", sceneEvents)
        for (let event of sceneEvents) {
            let eventName = event.eventName
            let className = event.className
            let selector = sel(className)
            let after = event.after
            let before = event.before
            let useCapture = event.useCapture || false
            let configToEvents = event.configToEvents || {}
            self.bindConfigEvents(className, eventName, configToEvents)
            log("selector, eventName, configToEvents", selector, eventName, configToEvents)
            bindAll(selector, eventName, function (event) {
                let target = event.target
                let bindVar = target.dataset.value
                let eventId = self.eventId(className, eventName, bindVar)
                log("eventId", eventId)
                let eventFunc = self.events[eventId]
                before && before(bindVar, target, event)
                eventFunc && eventFunc(target, event)
                after && after(bindVar, target, event)
                self.optimizer.requestDraw()
            }, useCapture)
        }
    }

    bindConfigEvents(className, eventName, configToEvents) {
        let self = this
        for (let bindVar of Object.keys(configToEvents)) {
            let eventFun = configToEvents[bindVar]
            let eventId = self.eventId(className, eventName, bindVar)
            self.bindEvent(eventId, eventFun)
        }
    }

    eventId(className, eventName, bindVar) {
        return className + "->" + eventName + "->" + bindVar
    }

    bindEvent(eventName, events) {
        this.events[eventName] = events
    }

    addElement(controller) {
        this.elements.push(controller)
    }

    draw() {
        for (let i = 0; i < this.elements.length; i++) {
            let e = this.elements[i]
            e.draw()
        }
    }

    update() {
        for (let i = 0; i < this.elements.length; i++) {
            let e = this.elements[i]
            e.update()
        }
    }
}