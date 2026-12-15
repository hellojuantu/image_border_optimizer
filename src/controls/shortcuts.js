export const mac = /Mac|iPhone|iPad/.test(navigator.platform)
const cmd = mac ? '⌘' : 'Ctrl'
const shift = mac ? ['⇧', cmd] : [cmd, 'Shift']
const alt = mac ? ['⌥', cmd] : [cmd, 'Alt']

const layerEdge = mac ? alt : shift
export const layerCommands = [
    {name: 'Send to back', symbol: 'back', step: 1, toEdge: true, keys: [...layerEdge, '[']},
    {name: 'Send backward', symbol: 'backward', step: 1, toEdge: false, keys: [cmd, '[']},
    {name: 'Bring forward', symbol: 'forward', step: -1, toEdge: false, keys: [cmd, ']']},
    {name: 'Bring to front', symbol: 'front', step: -1, toEdge: true, keys: [...layerEdge, ']']},
]

export function layerShortcut(event) {
    const primary = mac ? event.metaKey : event.ctrlKey
    if (!primary || event.isComposing || (mac ? event.shiftKey : event.altKey)) {
        return
    }

    if (event.code === 'BracketLeft' || event.code === 'BracketRight') {
        const step = event.code === 'BracketLeft' ? 1 : -1
        const toEdge = mac ? event.altKey : event.shiftKey
        return layerCommands.find(command => command.step === step && command.toEdge === toEdge)
    }
}

export const shortcuts = {
    ...Object.fromEntries(layerCommands.map(({symbol, keys}) => [symbol, keys])),
    open: [cmd, 'O'],
    save: [cmd, 'S'],
    exportImage: [...shift, 'E'],
    find: [cmd, 'F'],
    undo: [cmd, 'Z'],
    redo: [...shift, 'Z'],
    selectAll: [cmd, 'A'],
    cut: [cmd, 'X'],
    copy: [cmd, 'C'],
    paste: [cmd, 'V'],
    duplicate: [cmd, 'D'],
    duplicateDrag: [mac ? '⌥' : 'Alt', 'Drag'],
    delete: [mac ? '⌫' : 'Del'],
    group: [cmd, 'G'],
    ungroup: [...shift, 'G'],
    lock: [...shift, 'L'],
    copyStyle: [...alt, 'C'],
    pasteStyle: [...alt, 'V'],
    snap: [cmd, 'Drag'],
    pinEndpoint: [mac ? '⌥' : 'Alt', 'Drag'],
    skipBinding: [cmd, 'Drag'],
    finish: [cmd, 'Enter'],
}

export function isFindShortcut(event) {
    return (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && !event.isComposing
        && !event.defaultPrevented && event.key.toLowerCase() === 'f'
}

export function shortcutLabel(action) {
    return shortcuts[action].join(mac ? '' : '+')
}
