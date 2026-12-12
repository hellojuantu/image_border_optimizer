import GenControls from "../gen_optimizer/gen_controls"
import {e, selectAll} from "../gen_optimizer/gen_utils"
import {config} from "../config/config"
import GenText, {fontMetrics} from "../gen_optimizer/gen_text"
import {labelBackdrop, labelLayout} from '../gen_optimizer/shape_label'
import '../public/css/text_edit.css'

export default class TextControls extends GenControls {
    constructor(scene, shapeControl) {
        super(scene)
        this.shapeControl = shapeControl
        this.inputOpen = false
        this.inputId = 'id-text'
        this.setupChangeText()
    }

    handleTextEvents(event, x, y) {
        event.preventDefault()
        if (this.inputOpen) {
            this.submit(false)
        } else if (this.scene.tool === 'text') {
            this.editAt(event, x, y)
        }
    }

    submit(selectText) {
        const text = this.closeInputAndAddText()
        const {page} = this.scene
        page.setTool(page.toolLocked ? this.scene.tool : 'select')
        if (selectText && text && this.scene.tool === 'select') {
            this.shapeControl.select(text)
        }
    }

    setupChangeText() {
        this.optimizer.registerAction('Enter', (status, event) => {
            const shape = this.shapeControl.single
            if (status !== 'down' || event.defaultPrevented || event.isComposing || event.keyCode === 229
                || this.inputOpen || this.optimizer.drawing
                || shape?.locked || !(shape?.isText || shape?.labelBox)) {
                return
            }

            if (event.target.matches('body, #id-canvas, .layer-label[aria-pressed=true]')) {
                event.preventDefault()
                this.edit(shape)
            }
        })
        this.optimizer.registerPointer((event, action, {x, y}) => {
            if (action !== 'dblclick' || this.inputOpen || this.scene.tool !== 'select') {
                return
            }

            this.editAt(event, x, y)
        })
    }

    editAt(event, x, y) {
        const free = event.ctrlKey || event.metaKey || event.altKey
        const shape = free ? null : this.shapeControl.pointInShape(x, y)
        if (shape?.locked) {
            return
        }

        if (shape?.isText || shape?.labelBox) {
            this.edit(shape)
        } else if (this.scene.tool === 'text' || !shape) {
            if (this.scene.tool !== 'text') {
                this.scene.page.setTool('text')
            }

            this.insertInput(GenText.new(this.scene, '', x, y))
        }
    }

    edit(shape) {
        this.optimizer.setCursor('default')
        this.shapeControl.selection.clear()
        this.scene.getComponent('layers').highlight(this.shapeControl.selection.items)
        const attribute = this.scene.getComponent('attribute')
        if (shape.labelBox) {
            this.container = shape
            shape.editingLabel = true
            const label = shape.label || {text: '', font: config.textFont.default, color: config.textColor.default}
            config.textFont.value = label.font
            config.textColor.value = label.color
            attribute.buildWith({'config.textFont': config.textFont, 'config.textColor': config.textColor})
            this.insertInput(label)
        } else {
            this.editing = shape
            shape.editing = true
            attribute.buildWith(shape.selected())
            this.insertInput(shape)
        }

        this.optimizer.requestDraw()
    }

    focusInput() {
        const input = e('#' + this.inputId)
        if (!input || document.activeElement === input) {
            return
        }

        input.focus({preventScroll: true})
        if (this.range) {
            const selection = window.getSelection()
            selection.removeAllRanges()
            selection.addRange(this.range)
        }
    }

    updateFloatTextPosition(zoom = config.zoom.value / 100) {
        const input = e('#' + this.inputId)
        if (!input) {
            return
        }

        const {value, font} = input.dataset
        const layout = this.container && labelLayout(this.container, {text: value, font}, this.context)
        const {x, y} = layout || input.dataset
        const {view} = this.panel
        const metrics = layout || fontMetrics(this.context, font)
        const angle = (this.container || this.editing)?.angle
        const rotation = angle ? ` translate(50%, 50%) rotate(${angle}rad) translate(-50%, -50%)` : ''
        input.style.transform = `translate(${(x - view.x) * zoom}px, ${(y - view.y) * zoom}px) scale(${zoom})${rotation}`
        input.style.font = metrics.font
        input.style.lineHeight = metrics.lineHeight + 'px'
        if (layout) {
            input.style.width = layout.w + 'px'
            if (this.container.labelBounds) {
                input.style.setProperty('--backdrop-width', labelBackdrop(layout).w + 'px')
            }
        }
    }

    insertInput(text) {
        const input = document.createElement('div')
        this.inputOpen = true
        input.id = this.inputId
        input.contentEditable = 'plaintext-only'
        input.setAttribute('role', 'textbox')
        input.setAttribute('aria-multiline', 'true')
        input.setAttribute('aria-label', this.container ? 'Shape label' : 'Text')
        input.spellcheck = false
        if (this.container) {
            input.classList.add('shape-text')
        } else {
            input.dataset.x = text.x
            input.dataset.y = text.y
        }

        input.textContent = text.text.replace(/\n$/, '\n\n')
        Object.assign(input.dataset, {value: text.text, font: text.font})
        input.style.color = text.color
        this.optimizer.canvasWrapper.append(input)
        this.updateFloatTextPosition()
        this.focusInput()
        selectAll(this.inputId)
        input.addEventListener('blur', () => {
            const selection = window.getSelection()
            if (selection.rangeCount && input.contains(selection.anchorNode)) {
                this.range = selection.getRangeAt(0).cloneRange()
            }
        })
        input.addEventListener('keydown', event => {
            if (event.isComposing || event.keyCode === 229) {
                return
            }

            if (event.key === 'Escape' || (event.key === 'Enter' && (event.metaKey || event.ctrlKey))) {
                event.preventDefault()
                event.stopPropagation()
                this.submit(true)
            }
        })
        input.addEventListener('input', () => {
            input.dataset.value = input.innerText.replace(/\n$/, '')
            if (this.container) {
                this.updateFloatTextPosition()
            }
        })
    }

    pendingLabel() {
        const input = e('#' + this.inputId)
        if (!this.container || !input?.dataset.value.trim()) {
            return null
        }

        const {value, font} = input.dataset
        return {text: value, font, color: config.textColor.value}
    }

    closeInputAndAddText() {
        if (this.container) {
            const shape = this.container
            const label = this.pendingLabel()
            this.closeInput()
            if (label) {
                shape.label = label
            } else {
                delete shape.label
            }

            this.shapeControl.refreshLayers()
            this.shapeControl.showProperties()
            return shape
        }

        const editing = this.editing
        const {value, font, x, y} = this.closeInput().dataset
        if (!value.trim()) {
            editing?.deleted()
            return
        }

        const text = editing || GenText.new(this.scene, value, Number(x), Number(y))
        text.moveTo(Number(x), Number(y))
        text.text = value
        text.font = font
        text.color = config.textColor.value
        text.update()
        if (editing) {
            this.shapeControl.refreshLayers()
        } else {
            text.idle()
            this.shapeControl.addLayer(text)
        }

        return text
    }

    closeInput() {
        this.inputOpen = false
        if (this.container) {
            delete this.container.editingLabel
            this.container = null
        }

        if (this.editing) {
            this.editing.editing = false
        }

        this.editing = null
        const input = e("#" + this.inputId)
        input?.remove()
        this.range = null
        return input
    }

}
