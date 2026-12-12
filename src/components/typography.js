import {createChoice} from './choice'
import '../public/css/typography.css'

const families = [
    ['system-ui', 'System'],
    ['Arial', 'Arial'],
    ['Georgia', 'Georgia'],
    ['"Times New Roman"', 'Times New Roman'],
    ['"Courier New"', 'Courier New'],
    ['monospace', 'Monospace'],
]

const presets = [['S', 16], ['M', 20], ['L', 28], ['XL', 36]]

function parseFont(font) {
    const style = document.createElement('span').style
    style.font = font
    if (!style.fontSize.endsWith('px')) {
        const context = document.createElement('canvas').getContext('2d')
        context.font = font
        style.font = context.font
    }

    return style
}

function sharedValue(styles, key) {
    const first = styles[0][key]
    return styles.every(style => style[key] === first) ? first : ''
}

export function createTypography(fonts, onChange) {
    const root = document.createElement('section')
    root.className = 'typography'
    root.innerHTML = `
        <div class="property-row">
            <label for="font-family">Font family</label>
        </div>
        <div class="property-row">
            <label for="font-size">Font size</label>
            <div class="font-stepper">
                <button type="button" aria-label="Decrease font size">−</button>
                <input class="gen-input" id="font-size" type="number" min="1" step="any" placeholder="—">
                <button type="button" aria-label="Increase font size">+</button>
            </div>
        </div>
        <div class="font-presets" role="group" aria-label="Font size presets"></div>`
    const [decrease, size, increase] = root.querySelector('.font-stepper').children
    const group = root.lastElementChild
    const styles = fonts.map(parseFont)
    const family = sharedValue(styles, 'fontFamily')
    const options = families.slice()
    if (family && !options.some(([value]) => value === family)) {
        options.unshift([family, family.replaceAll('"', '')])
    }

    const choice = createChoice({
        name: 'fontFamily', label: 'Font family', value: family, options, placeholder: 'Mixed',
        onChange: value => {
            for (const style of styles) {
                style.fontFamily = value
            }
            onChange(styles.map(style => style.font))
        },
    })
    choice.querySelector('button').id = 'font-family'
    for (const item of choice.querySelectorAll('[role=option]')) {
        item.style.fontFamily = item.dataset.value
    }
    root.firstElementChild.append(choice)

    function refresh() {
        decrease.disabled = styles.every(style => parseFloat(style.fontSize) <= 1)
        for (const button of group.children) {
            button.setAttribute('aria-pressed', String(Number(button.value) === size.valueAsNumber))
        }
    }

    function resetSize() {
        size.value = sharedValue(styles, 'fontSize').replace('px', '')
        refresh()
    }

    function resize(value, delta = 0) {
        for (const style of styles) {
            const next = value ?? Math.max(1, parseFloat(style.fontSize) + delta)
            style.fontSize = next + 'px'
        }

        if (document.activeElement !== size) {
            resetSize()
        } else {
            refresh()
        }

        onChange(styles.map(style => style.font))
    }

    decrease.onclick = () => resize(null, -1)
    increase.onclick = () => resize(null, 1)
    size.oninput = () => {
        if (size.value && size.validity.valid) {
            resize(size.valueAsNumber)
        }
    }
    size.onblur = resetSize
    for (const [label, value] of presets) {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = label
        button.title = value + ' px'
        button.value = value
        button.onclick = () => resize(value)
        group.append(button)
    }
    resetSize()
    return root
}

export function appendSelectionTypography(form, selection, requestDraw) {
    const targets = [...selection.items].map(shape => shape.isText ? shape : shape.label).filter(Boolean)
    if (selection.hasLocked || !targets.length) {
        return
    }

    form.append(createTypography(targets.map(target => target.font), fonts => {
        targets.forEach((target, index) => {
            target.font = fonts[index]
        })
        requestDraw()
    }))
}
