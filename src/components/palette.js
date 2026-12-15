import {inks} from '../config/config'

const families = {
    White: ['#ffffff'],
    Gray: ['#f8f9fa', '#e9ecef', '#ced4da', '#868e96', '#343a40'],
    Graphite: [inks.Graphite],
    Brown: ['#f8f1ee', '#eaddd7', '#d2bab0', '#a18072', '#846358'],
    Cyan: ['#e3fafc', '#99e9f2', '#3bc9db', '#15aabf', '#0c8599'],
    Blue: ['#e7f5ff', '#a5d8ff', '#4dabf7', '#228be6', inks.Blue],
    Violet: ['#f3f0ff', '#d0bfff', '#9775fa', '#7950f2', '#6741d9'],
    Purple: ['#f8f0fc', '#eebefa', '#da77f2', '#be4bdb', '#9c36b5'],
    Pink: ['#fff0f6', '#fcc2d7', '#f783ac', '#e64980', '#c2255c'],
    Green: ['#ebfbee', '#b2f2bb', '#69db7c', '#40c057', inks.Green],
    Teal: ['#e6fcf5', '#96f2d7', '#38d9a9', '#12b886', '#099268'],
    Yellow: ['#fff9db', '#ffec99', '#ffd43b', '#fab005', inks.Yellow],
    Orange: ['#fff4e6', '#ffd8a8', '#ffa94d', '#fd7e14', '#e8590c'],
    Red: ['#fff5f5', '#ffc9c9', '#ff8787', '#fa5252', inks.Red],
}

const fills = {
    Clear: 'none',
    Rose: families.Red[1],
    Mint: families.Green[1],
    Sky: families.Blue[1],
    Sand: families.Yellow[1],
}

export function colorFamilies(fill, paper) {
    const clear = fill ? 'none' : 'transparent'
    const first = paper ? {Silver: ['#dee2e6']} : {Clear: [clear]}
    return Object.entries({...first, ...families})
}

function invalidPick(value, fill) {
    if (typeof value !== 'string') {
        return true
    }

    const clear = fill ? 'none' : 'transparent'
    return value !== clear && !/^#[a-f0-9]{6}$/i.test(value)
}

export function topPicks(fill) {
    const defaults = Object.entries(fill ? fills : inks)
    try {
        const pinned = JSON.parse(localStorage.getItem('inktack.picks.' + fill))
        if (Array.isArray(pinned)) {
            return defaults.map(([label, color], index) => {
                const value = pinned[index]
                if (value === color || invalidPick(value, fill)) {
                    return [label, color]
                }

                return [value.startsWith('#') ? value : 'Clear', value]
            })
        }
    } catch {
        return defaults
    }

    return defaults
}

export function pinColor(fill, picks, index, value) {
    if (invalidPick(value, fill)) {
        return false
    }

    const colors = picks.map(([, color]) => color)
    const previous = colors.indexOf(value)
    if (previous >= 0) {
        colors[previous] = colors[index]
    }

    colors[index] = value
    try {
        localStorage.setItem('inktack.picks.' + fill, JSON.stringify(colors))
    } catch {
        return false
    }

    return true
}
