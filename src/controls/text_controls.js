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
        this.texts = []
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
        let self = this
        self.optimizer.resgisterMouse(function (event, action) {
            if (parseBoolean(config.penEnabled.value)) {
                return
            }
            let x = event.offsetX
            let y = event.offsetY
            let targetText = self.pointInText(x, y)
            if (targetText != null && self.inputOpen) {
                self.closeInputAndAddText()
                return
            }
            if (targetText != null && action == 'dblclick') {
                self.optimizer.setCursor('default')
                self.closeInput()
                self.textX = targetText.x
                self.textY = targetText.y
                log("targetText", targetText)
                self.insertInput(GenText.new(self.scene, targetText.text, self.textX, self.textY))
                self.updateControls("config.textFont.value", targetText.font)
                self.updateControls("config.textColor.value", targetText.color)
                targetText.deleted()
            }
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
        let self = this
        let closeInput = self.closeInput()
        let textContent = closeInput.dataset.value
        log("textContent", textContent)
        if (textContent.trim().length <= 0) {
            return
        }
        self.addText(textContent, self.textX, self.textY)
    }

    closeInput() {
        this.inputOpen = false
        let selector = "#" + this.inputId
        let inputFloat = e(selector)
        if (inputFloat != null && inputFloat.closest('div') != null) {
            inputFloat.closest('div').remove()
        }
        return inputFloat
    }

    removeFloatInputText() {
        let selector = "#" + this.inputId
        let inputFloat = e(selector)
        if (inputFloat != null) {
            inputFloat.closest('div').remove()
        }
        return inputFloat
    }

    pointInText(x, y) {
        for (let text of this.texts) {
            if (text.pointInFrame(x, y) && !text.isDeleted()) {
                return text
            }
        }
        return null
    }

    addText(content, x, y) {
        let text = GenText.new(this.scene, content, x, y)
        text.idle()
        this.shapeControl.shapes.unshift(text)
        this.texts.unshift(text)
    }

    resetAndUpdate(texts) {
        this.texts = texts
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