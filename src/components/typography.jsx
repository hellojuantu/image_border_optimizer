import {element} from '@inktack/gen-optimizer'

import {textAlignment} from '../gen_optimizer/gen_text'
import {Choice} from './choice'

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
    const style = element(<span/>).style
    style.font = font
    if (!style.fontSize.endsWith('px')) {
        const context = element(<canvas/>).getContext('2d')
        context.font = font
        style.font = context.font
    }

    return style
}

function sharedValue(styles, key) {
    const first = styles[0][key]
    const shared = styles.every(style => style[key] === first)
    return shared ? first : ''
}

const alignmentIcons = {
    left: 'M4 5h16M4 10h10M4 15h16M4 20h10',
    center: 'M4 5h16M7 10h10M4 15h16M7 20h10',
    right: 'M4 5h16M10 10h10M4 15h16M10 20h10',
    top: 'M3 4h18M6 9h12M6 13h12',
    middle: 'M6 10h12M6 14h12M2 12h1M21 12h1',
    bottom: 'M3 20h18M6 15h12M6 11h12',
}

function verticalAlignment(item) {
    return item.verticalAlign ?? 'middle'
}

function Alignment({title, targets, vertical, onChange}) {
    const property = vertical ? 'verticalAlign' : 'textAlign'
    const positions = vertical ? ['top', 'middle', 'bottom'] : ['left', 'center', 'right']
    const current = vertical ? verticalAlignment : textAlignment
    const align = position => {
        for (const target of targets) {
            target[property] = position
        }

        onChange()
    }

    return (
        <div className="property-row">
            <span>{title}</span>
            <div className="text-alignment" role="group" aria-label={title}>
                {positions.map(position => (
                    <button key={position} type="button" title={'Align text ' + position} aria-label={'Align text ' + position}
                        aria-pressed={targets.every(item => current(item) === position)} onClick={() => align(position)}>
                        <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
                            <path d={alignmentIcons[position]}/>
                        </svg>
                    </button>
                ))}
            </div>
        </div>
    )
}

export function Typography({fonts, targets, containers, onChange, onAlign}) {
    const styles = fonts.map(parseFont)
    const family = sharedValue(styles, 'fontFamily')
    const size = sharedValue(styles, 'fontSize').replace('px', '')
    const options = families.slice()
    if (family && !options.some(([value]) => value === family)) {
        options.unshift([family, family.replaceAll('"', '')])
    }

    function update(property, value) {
        onChange(styles.map(style => {
            style[property] = value(style)
            return style.font
        }))
    }

    function resize(value, delta = 0) {
        update('fontSize', style => (value ?? Math.max(1, parseFloat(style.fontSize) + delta)) + 'px')
    }

    function inputSize({target}) {
        if (target.value && target.validity.valid) {
            resize(target.valueAsNumber)
        }
    }

    return (
        <section className="typography">
            <div className="property-row">
                <span>Font family</span>
                <Choice id="font-family" name="fontFamily" label="Font family" value={family} options={options}
                    placeholder="Mixed" optionStyle={fontFamily => ({fontFamily})}
                    onChange={value => update('fontFamily', () => value)}/>
            </div>
            <div className="property-row">
                <span>Font size</span>
                <div className="font-stepper">
                    <button type="button" aria-label="Decrease font size" onClick={() => resize(null, -1)}
                        disabled={styles.every(style => parseFloat(style.fontSize) <= 1)}>−</button>
                    <input className="gen-input" id="font-size" aria-label="Font size" type="number" min="1" step="any" placeholder="—"
                        value={size} onInput={inputSize} onBlur={({target}) => target.value = size}/>
                    <button type="button" aria-label="Increase font size" onClick={() => resize(null, 1)}>+</button>
                </div>
            </div>
            <div className="font-presets" role="group" aria-label="Font size presets">
                {presets.map(([label, value]) => (
                    <button key={label} type="button" title={value + ' px'} value={value}
                        aria-pressed={Number(size) === value} onClick={() => resize(value)}>{label}</button>
                ))}
            </div>
            <Alignment title="Text align" targets={targets} onChange={onAlign}/>
            {containers.length > 0 && <Alignment title="Vertical align" targets={containers} onChange={onAlign} vertical/>}
        </section>
    )
}

export function SelectionTypography({selection, onChange}) {
    const items = [...selection.items]
    const targets = items.map(shape => shape.isText ? shape : shape.label).filter(Boolean)
    if (selection.hasLocked || !targets.length) {
        return null
    }

    const containers = items.filter(shape => !shape.segments && shape.label).map(shape => shape.label)
    const setFonts = fonts => {
        targets.forEach((target, index) => {
            target.font = fonts[index]
        })

        onChange()
    }

    return (
        <Typography fonts={targets.map(target => target.font)} targets={targets} containers={containers}
            onChange={setFonts} onAlign={onChange}/>
    )
}
