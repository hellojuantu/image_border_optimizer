import GenControls from "../gen_optimizer/gen_controls"
import {bind, calHeightLine, e, log, parseBoolean, selectAll} from "../gen_optimizer/gen_utils"
import {config} from "../config/config"
import GenText from "../gen_optimizer/gen_text"

export default class TextControls extends GenControls {
    constructor(scene, shapeControl) {
        super(scene)
        this.scene = scene
        this.shapeControl = shapeControl
        this.setup()
    }

    setup() {
        this.setupInput()
        this.setupChangeText()
    }

    setupInput() {
        let self = this
        self.inputOpen = false
        self.inputId = "id-text"
        self.textX = 0
        self.textY = 0
    }

    handleTextEvents(event, x, y) {
        event.preventDefault()
        let self = this
        let sc = self.scene
        if (parseBoolean(config.penEnabled.value)) {
            return
        }
        log('input', self.inputOpen)
        if (self.inputOpen) {
            self.closeInputAndAddText()
        } else {
            if (parseBoolean(config.textInputEnabled.value)) {
                self.addFloatInput(x, y)
                sc.getComponent('attribute').buildWith(GenText.configAttribute())
            }
        }
    }

    setupChangeText() {
        this.optimizer.resgisterMouse((event, action) => {
            if (action !== 'dblclick' || this.inputOpen || parseBoolean(config.penEnabled.value)) return
            const text = this.shapeControl.pointInShape(event.offsetX, event.offsetY)
            if (!text?.isText) return
            this.optimizer.setCursor('default')
            this.editing = text
            text.editing = true
            this.insertInput(text)
            this.updateControls("config.textFont.value", text.font)
            this.updateControls("config.textColor.value", text.color)
        })
    }

    addFloatInput(x, y) {
        let self = this
        self.insertInput(GenText.new(self.scene, '', x, y))
        self.textX = x
        self.textY = y
    }

    updateFloatTextPosition(zoom = config.zoom.value / 100) {
        const input = e('#' + this.inputId)
        if (!input) return
        const {x, y, font, value} = input.dataset
        input.style.left = x * zoom - 1 + 'px'
        input.style.top = y * zoom - 1 + 'px'
        input.style.font = this.fixFont(font)
        input.style.lineHeight = calHeightLine(value, font, zoom) + 'px'
    }

    insertInput(text) {
        const selector = '#' + this.inputId
        if (this.inputOpen) return
        this.inputOpen = true
        const input = document.createElement('span')
        input.contentEditable = 'true'
        input.id = this.inputId
        input.className = 'float-input-text'
        input.innerText = text.text
        Object.assign(input.dataset, {value: text.text, x: text.x, y: text.y, font: text.font})
        input.style.color = text.color
        this.optimizer.canvasWrapper.append(input)
        this.updateFloatTextPosition()
        input.focus()
        selectAll(this.inputId)

        input.addEventListener('keypress', function (event) {
            if (event.keyCode == 13 && event.shiftKey == false) {
                event.preventDefault()
                document.execCommand("insertLineBreak")
            }
        })

        bind(selector, 'input', function (event) {
            let target = event.target
            target.dataset.value = target.innerText
        })

        bind(selector, 'paste', async function (event) {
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

    closeInputAndAddText() {
        const editing = this.editing
        const input = this.closeInput()
        const content = input.dataset.value
        if (!content.trim()) {
            editing?.deleted()
            return
        }
        if (editing) {
            editing.text = content
            editing.font = input.dataset.font
            editing.color = config.textColor.value
            this.shapeControl.refreshLayers()
        } else {
            const text = GenText.new(this.scene, content, this.textX, this.textY)
            text.idle()
            this.shapeControl.addLayer(text)
        }
    }

    closeInput() {
        this.inputOpen = false
        if (this.editing) this.editing.editing = false
        this.editing = null
        const input = e("#" + this.inputId)
        input?.remove()
        return input
    }

    fixFont(font) {
        font = font.trim()
        let zoom = config.zoom.value / 100
        log("zoom", zoom)
        let size = this.parseValueWithType(font.split(' ')[0].replace('px', ''), 'number') * zoom
        let family = font.split(' ')[1]
        return `${size}px ${family}`
    }
}