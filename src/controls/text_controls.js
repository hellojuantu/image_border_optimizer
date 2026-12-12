import GenControls from "../gen_optimizer/gen_controls"
import {calHeightLine, e, selectAll} from "../gen_optimizer/gen_utils"
import {config} from "../config/config"
import GenText from "../gen_optimizer/gen_text"
import {labelBackdrop, labelLayout} from '../gen_optimizer/shape_label'
import '../public/css/shape_text.css'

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
            this.addFloatInput(x, y)
        }
    }

    submit(selectText) {
        const text = this.closeInputAndAddText()
        const {page} = this.scene
        page.setTool(page.toolLocked ? this.scene.tool : 'select')
        if (selectText && text && (text.labelBox || !page.toolLocked)) {
            this.shapeControl.select(text)
        }
    }

    setupChangeText() {
        this.optimizer.registerAction('Enter', (status, event) => {
            const shape = this.shapeControl.single
            if (status !== 'down' || event.defaultPrevented || this.inputOpen || this.optimizer.drawing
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

            const shape = this.shapeControl.pointInShape(x, y)
            if (shape?.locked) {
                return
            }

            if (!shape || event.ctrlKey || event.metaKey || event.altKey) {
                this.scene.page.setTool('text')
                this.addFloatInput(x, y)
            } else if (shape.isText || shape.labelBox) {
                this.edit(shape)
            }
        })
    }

    edit(shape) {
        this.optimizer.setCursor('default')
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

    addFloatInput(x, y) {
        this.insertInput(GenText.new(this.scene, '', x, y))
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
        input.style.left = (x - view.x) * zoom - 1 + 'px'
        input.style.top = (y - view.y) * zoom - 1 + 'px'
        input.style.font = (layout?.font || font).replace(/[\d.]+px/, size => parseFloat(size) * zoom + 'px')
        if (layout) {
            input.style.width = layout.w * zoom + 'px'
            input.style.lineHeight = layout.lineHeight * zoom + 'px'
            if (this.container.labelBounds) {
                input.style.setProperty('--backdrop-width', labelBackdrop(layout).w * zoom + 'px')
            }
        } else {
            input.style.lineHeight = calHeightLine(value, font, zoom) + 'px'
        }
    }

    insertInput(text) {
        if (this.inputOpen) {
            return
        }

        this.inputOpen = true
        const input = document.createElement('span')
        input.contentEditable = 'true'
        input.id = this.inputId
        input.className = 'float-input-text'
        input.setAttribute('aria-label', this.container ? 'Shape label' : 'Text')
        if (this.container) {
            input.classList.add('shape-text')
        } else {
            input.dataset.x = text.x
            input.dataset.y = text.y
        }

        input.innerText = text.text
        Object.assign(input.dataset, {value: text.text, font: text.font})
        input.style.color = text.color
        this.optimizer.canvasWrapper.append(input)
        this.updateFloatTextPosition()
        input.focus({preventScroll: true})
        selectAll(this.inputId)

        input.addEventListener('keydown', event => {
            if (event.key === 'Escape' || (event.key === 'Enter' && (event.metaKey || event.ctrlKey))) {
                event.preventDefault()
                event.stopPropagation()
                this.submit(true)
            }
        })
        input.addEventListener('keypress', function (event) {
            if (event.keyCode == 13 && event.shiftKey == false) {
                event.preventDefault()
                document.execCommand("insertLineBreak")
            }
        })

        input.addEventListener('input', () => {
            input.dataset.value = input.innerText
            if (this.container) {
                this.updateFloatTextPosition()
            }
        })

        input.addEventListener('paste', function (event) {
            event.preventDefault()
            let text = (event.originalEvent || event).clipboardData.getData('text/plain')
            const lines = text.split('\n')
            const len = lines.length
            for (let i = 0; i < len; i++) {
                document.execCommand('insertText', false, lines[i])
                if (i < len - 1) {
                    document.execCommand("insertLineBreak")
                }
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
        return input
    }

}
