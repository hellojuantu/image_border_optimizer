import GenControls from "../gen_optimizer/gen_controls";
import {bind, calHeightLine, e, log, parseBoolean, selectAll} from "../gen_optimizer/gen_utils";
import {config} from "../config/config";
import GenText from "../gen_optimizer/gen_text";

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
        this.setupScrollEvent()
    }

    setupScrollEvent() {
        this.optimizer.canvasArea.addEventListener('scroll', event => {
            let selector = "#id-text"
            let input = e(selector)
            if (input == null) {
                return
            }
            let x = input.dataset.x
            let y = input.dataset.y
            let zoom = config.zoom.value / 100
            let left = x * zoom + this.canvas.offsetLeft
            let top = y * zoom + this.canvas.offsetTop
            input.style.left = left + 'px'
            input.style.top = top + 'px'
        })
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

    updateFloatTextPosition(zoom) {
        let self = this
        let selector = "#" + self.inputId
        let input = e(selector)
        if (input == null) {
            return
        }
        let x = input.dataset.x
        let y = input.dataset.y
        let pos = self.canvasToPage(x, y)
        input.style.left = pos.x - 1 + 'px'
        input.style.top = pos.y - 1 + 'px'
        input.style.font = self.fixFont(input.dataset.font)
        input.style.lineHeight = calHeightLine(input.dataset.value, input.dataset.font, zoom) + "px"
    }

    insertInput(text) {
        let self = this
        let pos = self.canvasToPage(text.x, text.y)
        let gx = pos.x
        let gy = pos.y
        let font = text.font
        let color = text.color
        let value = text.text
        self.inputOpen = true
        let selector = "#" + self.inputId
        if (e(selector) != null) {
            return
        }
        let div = document.createElement('div');
        div.innerHTML = `<span contenteditable="true" id="${this.inputId}" class="float-input-text"></span>`
        self.optimizer.canvasWrapper.append(div)
        let input = e(selector)
        input.innerText = value
        input.dataset.value = value
        input.dataset.x = text.x
        input.dataset.y = text.y
        input.dataset.font = font
        let zoom = config.zoom.value / 100
        input.style.display = "inline"
        input.style.left = (gx - 1) + self.canvasArea.scrollLeft + "px"
        input.style.top = (gy - 1) + self.canvasArea.scrollTop + "px"
        input.style.font = self.fixFont(font)
        input.style.color = color
        input.style.lineHeight = calHeightLine(value, font, zoom) + "px"
        input.focus()
        selectAll(self.inputId)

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
        input?.closest('div')?.remove()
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