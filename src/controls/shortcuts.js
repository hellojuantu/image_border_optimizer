export const mac = /Mac|iPhone|iPad/.test(navigator.platform)
const cmd = mac ? '⌘' : 'Ctrl'
const shift = mac ? ['⇧', cmd] : [cmd, 'Shift']
const alt = mac ? ['⌥', cmd] : [cmd, 'Alt']

export const shortcuts = {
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
