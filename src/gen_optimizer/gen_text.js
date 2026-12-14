import GenShape from './gen_shape'
import {config} from '../config/config'

export function textAlignment(target) {
    return target.textAlign ?? (target.isText ? 'left' : 'center')
}

export function textOffset(align, space) {
    if (align === 'left' || align === 'top') {
        return 0
    }

    if (align === 'right' || align === 'bottom') {
        return space
    }

    return space / 2
}

export function fontMetrics(context, font) {
    context.save()
    context.font = '20px system-ui'
    context.font = font
    context.textBaseline = 'alphabetic'
    const {fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent} = context.measureText('Mg')
    const metrics = {font: context.font, ascent, lineHeight: ascent + descent}
    context.restore()
    return metrics
}

export default class GenText extends GenShape {
    constructor(scene, text, x, y) {
        super(scene)
        this.text = text
        this.x = x
        this.y = y
        this.font = config.textFont.value
        this.color = config.textColor.value
        this.isText = true
    }

    static configAttribute() {
        return {
            'config.textFont': config.textFont,
            'config.textColor': config.textColor,
        }
    }

    selected() {
        config.textFont.value = this.font
        config.textColor.value = this.color
        return GenText.configAttribute()
    }

    update() {
        if (this.measuredText === this.text && this.measuredFont === this.font) {
            return
        }

        this.measuredText = this.text
        this.measuredFont = this.font
        this.lines = this.text.split('\n')
        const metrics = fontMetrics(this.context, this.font)
        this.context.save()
        this.context.font = metrics.font
        this.context.textBaseline = 'alphabetic'
        this.context.textAlign = 'left'
        this.resolvedFont = metrics.font
        this.lineHeight = metrics.lineHeight
        this.ascent = metrics.ascent
        this.h = this.lines.length * this.lineHeight
        this.w = 0
        this.overhang = 0
        for (const line of this.lines) {
            const ink = this.context.measureText(line)
            this.w = Math.max(this.w, ink.width)
            const horizontal = Math.max(0, ink.actualBoundingBoxLeft, ink.actualBoundingBoxRight - ink.width)
            const above = ink.actualBoundingBoxAscent - this.ascent
            const below = ink.actualBoundingBoxDescent - (this.lineHeight - this.ascent)
            const vertical = Math.max(0, above, below)

            this.overhang = Math.max(this.overhang, Math.hypot(horizontal, vertical))
        }

        this.context.restore()
    }

    draw(context = this.context) {
        context.save()
        context.font = this.resolvedFont
        context.fillStyle = this.color
        context.textBaseline = 'alphabetic'
        context.textAlign = textAlignment(this)
        const x = this.x + textOffset(context.textAlign, this.w)
        this.lines.forEach((line, index) => {
            context.fillText(line, x, this.y + this.ascent + index * this.lineHeight)
        })

        context.restore()
    }
}
