const mac = /Mac|iPhone|iPad/.test(navigator.platform)
const primary = mac ? 'Cmd' : 'Ctrl'

export const zoomCommands = {
    in: {name: 'Zoom in', icon: 'plus', modifier: primary, key: '+', run: view => view.step(1.25)},
    out: {name: 'Zoom out', icon: 'minus', modifier: primary, key: '-', run: view => view.step(.8)},
    fit: {name: 'Zoom to fit', icon: 'fit', modifier: 'Shift', key: '1', run: view => view.fit()},
    selection: {name: 'Zoom to selection', icon: 'selection', modifier: 'Shift', key: '2', run: view => view.fit(true)},
    reset: {name: 'Reset zoom', icon: 'reset', modifier: 'Shift', key: '0', run: view => view.zoomAt(100)},
}

export function zoomShortcut(event) {
    if (event.defaultPrevented || event.altKey || event.isComposing || event.target.closest('input, textarea, [contenteditable], dialog')) {
        return
    }

    if (event.ctrlKey || event.metaKey) {
        if (event.ctrlKey && event.metaKey) {
            return
        }

        if (event.key === '+' || event.key === '=') {
            return zoomCommands.in
        }

        if (event.key === '-') {
            return zoomCommands.out
        }
    } else if (event.shiftKey) {
        return Object.values(zoomCommands).find(action => action.modifier === 'Shift' && event.code === 'Digit' + action.key)
    }
}
