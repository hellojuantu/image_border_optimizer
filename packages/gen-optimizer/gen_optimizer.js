import {runAll} from './run_all.js'

export default class GenOptimizer {
    #lifetime = new AbortController()
    #ready = false
    #viewOnly = false

    constructor(canvas, {area = canvas.parentElement, wrapper, keyboardTarget = canvas, pixelRatio = () => 1} = {}) {
        this.canvas = canvas
        this.canvasArea = area
        this.canvasWrapper = wrapper
        this.context = canvas.getContext('2d')
        this.pixelRatio = pixelRatio
        this.applyResolution()
        window.addEventListener('resize', () => this.applyResolution(), {signal: this.#lifetime.signal})
        this.#watchDisplay()
        this.setupKeys(keyboardTarget)
        this.setupMouse(keyboardTarget)
    }

    destroy() {
        this.#ready = false
        this.#lifetime.abort()
        const scene = this.scene
        this.scene = null
        cancelAnimationFrame(this.frame)
        this.frame = null
        this.actions.clear()
        this.mouseActions.length = 0
        scene?.unmount?.()
    }

    updateCanvasHW(h, w) {
        const width = Math.round(w * this.ratio)
        const height = Math.round(h * this.ratio)
        if (this.canvas.width !== width || this.canvas.height !== height) {
            this.canvas.width = width
            this.canvas.height = height
            this.context.setTransform(this.ratio, 0, 0, this.ratio, 0, 0)
        }

        this.canvas.style.width = w + 'px'
        this.canvas.style.height = h + 'px'
        if (this.canvasWrapper) {
            this.canvasWrapper.style.width = this.canvas.style.width
            this.canvasWrapper.style.height = this.canvas.style.height
        }
    }

    #watchDisplay() {
        const display = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
        display.addEventListener('change', () => {
            this.#watchDisplay()
            this.applyResolution()
        }, {once: true, signal: this.#lifetime.signal})
    }

    #syncResolution() {
        const ratio = this.pixelRatio()
        if (ratio === this.ratio) {
            return false
        }

        this.ratio = ratio
        this.context.setTransform(ratio, 0, 0, ratio, 0, 0)
        if (this.#ready) {
            this.scene.onResolutionChange?.()
        }

        return true
    }

    applyResolution() {
        if (this.#syncResolution() && this.#ready) {
            this.#drawFrame()
        }
    }

    setCursor(cursor) {
        this.canvas.style.cursor = cursor
    }

    #listenInput(target, type, handler) {
        target.addEventListener(type, event => {
            if (this.#ready) {
                handler(event)
            }
        }, {signal: this.#lifetime.signal})
    }

    setupKeys(target) {
        this.actions = new Map()
        if (target === this.canvas && !target.hasAttribute('tabindex')) {
            target.tabIndex = 0
            this.#lifetime.signal.addEventListener('abort', () => {
                if (target.getAttribute('tabindex') === '0') {
                    target.removeAttribute('tabindex')
                }
            }, {once: true})
        }

        const held = target === this.canvas ? new Map() : null
        if (held) {
            this.#listenInput(target, 'blur', () => {
                const released = [...held.values()]
                held.clear()
                runAll(released, ({action, key, code}) => {
                    if (!this.#ready) {
                        return
                    }

                    action('up', new KeyboardEvent('keyup', {key, code}))
                    this.requestDraw()
                })
            })
        }

        for (const type of ['keydown', 'keyup']) {
            this.#listenInput(target, type, event => {
                const id = event.code || event.key
                const release = type === 'keyup'
                let action
                if (held && (release || event.repeat)) {
                    action = held.get(id)?.action
                } else {
                    action = this.actions.get(event.key) || this.actions.get(event.key.toLowerCase())
                }

                if (!action || event.composedPath().some(node => node.matches?.('input, textarea, select, dialog, [contenteditable]'))) {
                    return
                }

                if (held) {
                    if (release) {
                        held.delete(id)
                    } else {
                        held.set(id, {action, key: event.key, code: event.code})
                    }
                }

                action(release ? 'up' : 'down', event)
                this.requestDraw()
            })
        }
    }

    canvasPoint(event) {
        if (event.target === this.canvas) {
            return {x: event.offsetX, y: event.offsetY}
        }

        const rect = this.canvas.getBoundingClientRect()
        return {x: event.clientX - rect.left, y: event.clientY - rect.top}
    }

    setupMouse(keyboardTarget) {
        this.mouseActions = []
        let pointerId
        let mouseDrag
        let penReleaseTime
        let restoreMouseCapture
        let pendingLoss
        const clearLoss = () => {
            clearTimeout(pendingLoss)
            pendingLoss = null
        }

        this.#lifetime.signal.addEventListener('abort', () => {
            clearLoss()
            if (pointerId != null && this.canvas.hasPointerCapture(pointerId)) {
                this.canvas.releasePointerCapture(pointerId)
            }

            this.drawing = false
        }, {once: true})

        const dispatch = (event, action) => {
            const point = this.scene.coordinates?.(event) ?? this.canvasPoint(event)
            for (const listener of this.mouseActions) {
                listener(event, action, point)
            }

            if (action !== 'overmove') {
                this.requestDraw()
            }
        }

        const listen = (type, handler) => this.#listenInput(this.canvas, type, handler)
        listen('pointerdown', event => {
            if (this.drawing && mouseDrag && event.pointerType === 'pen') {
                // Suppress the pen's compatibility mouseup during a mouse drag.
                event.preventDefault()
                return
            }

            if (this.drawing || this.scene.blocksDrawing?.() || !event.isPrimary || event.button !== 0) {
                return
            }

            if (keyboardTarget === this.canvas) {
                this.canvas.focus({preventScroll: true})
            } else {
                document.activeElement?.blur()
            }

            if (!this.#ready) {
                return
            }

            clearLoss()
            this.canvas.setPointerCapture(event.pointerId)
            pointerId = event.pointerId
            mouseDrag = event.pointerType === 'mouse'
            penReleaseTime = null
            restoreMouseCapture = false
            this.drawing = true
            dispatch(event, 'down')
        })

        listen('pointermove', event => {
            if (event.isPrimary && (!this.drawing || pointerId === event.pointerId)) {
                restoreMouseCapture = false
                dispatch(event, this.drawing ? 'move' : 'overmove')
            }
        })

        const finish = event => {
            if (!this.drawing || (event.type !== 'mouseup' && event.pointerId !== pointerId)) {
                return
            }

            clearLoss()
            this.drawing = false
            dispatch(event, 'up')
        }

        // A mouse release can land on an overlay after capture loss. Chrome
        // also sends mouseup if pointerup was intercepted before the canvas.
        const release = event => {
            if (!this.drawing || !mouseDrag || event.button !== 0) {
                return
            }

            if (event.pointerType === 'pen') {
                // Chrome gives the pen's compatibility mouseup the same timestamp, even over an overlay.
                penReleaseTime = event.timeStamp
                // A second pen tap can arrive before Chrome reports the first capture loss.
                restoreMouseCapture ||= this.canvas.hasPointerCapture(pointerId)
                return
            }

            if (event.type === 'mouseup' && (event.timeStamp === penReleaseTime || event.sourceCapabilities?.firesTouchEvents)) {
                return
            }

            finish(event)
        }

        const view = this.canvas.ownerDocument.defaultView
        for (const type of ['pointerup', 'mouseup']) {
            view?.addEventListener(type, release, {capture: true, signal: this.#lifetime.signal})
        }

        listen('pointerup', finish)
        listen('pointercancel', finish)
        listen('lostpointercapture', event => {
            // Chrome can deliver capture loss immediately before the same mouse
            // release. Give pointerup this turn, otherwise cancel the gesture.
            if (this.drawing && event.pointerId === pointerId && mouseDrag && !this.canvas.hasPointerCapture(pointerId)) {
                if (!event.buttons) {
                    pendingLoss ??= setTimeout(() => finish(event), 0)
                    return
                }

                // Chrome can drop mouse capture on the first move after a pen tap.
                if (restoreMouseCapture && (event.buttons & 1)) {
                    restoreMouseCapture = false
                    this.canvas.setPointerCapture(pointerId)
                    return
                }
            }

            finish(event)
        })

        for (const action of ['dblclick', 'mouseenter', 'mouseleave']) {
            listen(action, event => dispatch(event, action))
        }
    }

    #assertLive() {
        if (this.#lifetime.signal.aborted) {
            throw new Error('Engine destroyed')
        }
    }

    registerAction(key, callback) {
        this.#assertLive()
        this.actions.set(key, callback)
    }

    registerPointer(callback) {
        this.#assertLive()
        this.mouseActions.push(callback)
    }

    async runWithScene(scene) {
        this.#assertLive()
        if (this.scene) {
            throw new Error('Scene already started')
        }

        this.scene = scene
        const ratio = this.ratio
        try {
            await scene.restore?.()
            if (this.#lifetime.signal.aborted) {
                return
            }

            this.#syncResolution()
            this.#ready = true
            if (this.ratio !== ratio) {
                scene.onResolutionChange?.()
            }

            this.#drawFrame()
        } catch (error) {
            try {
                this.destroy()
            } catch (cleanup) {
                throw new AggregateError([error, cleanup], 'Scene startup and cleanup failed', {cause: cleanup})
            }

            throw error
        }
    }

    draw() {
        if (!this.#ready) {
            return
        }

        this.scene.draw()
        if (this.#ready) {
            this.context.setTransform(this.ratio, 0, 0, this.ratio, 0, 0)
            this.scene.afterDraw?.()
        }
    }

    update() {
        if (this.#ready) {
            this.scene.update()
        }
    }

    requestDraw({viewOnly = false} = {}) {
        if (!this.#ready) {
            return
        }

        if (this.frame != null) {
            this.#viewOnly &&= viewOnly
            return
        }

        this.#viewOnly = viewOnly
        this.frame = requestAnimationFrame(() => {
            const frame = {viewOnly: this.#viewOnly}
            this.frame = null
            this.updateAndDraw()
            if (this.#ready) {
                this.scene.afterFrame?.(frame)
            }
        })
    }

    updateAndDraw() {
        if (this.#ready) {
            this.#syncResolution()
            this.#drawFrame()
        }
    }

    #drawFrame() {
        this.update()
        if (!this.#ready) {
            return
        }

        this.context.clearRect(0, 0, this.canvas.width / this.ratio, this.canvas.height / this.ratio)
        this.draw()
    }
}
