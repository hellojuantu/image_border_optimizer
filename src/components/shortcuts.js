import {createDialog} from './dialog'

function section(title, entries, separator = '+') {
    const group = document.createElement('section')
    const heading = document.createElement('h3')
    heading.textContent = title
    group.append(heading)
    for (const [name, ...keys] of entries) {
        const row = document.createElement('div')
        const label = document.createElement('span')
        label.textContent = name
        row.append(label)
        for (const [index, key] of keys.entries()) {
            if (index) {
                row.append(separator)
            }

            const badge = document.createElement('kbd')
            badge.textContent = key
            row.append(badge)
        }

        group.append(row)
    }

    return group
}

export function showShortcuts() {
    const dialog = createDialog('Keyboard shortcuts', 'shortcuts')
    const mac = /Mac|iPhone|iPad/.test(navigator.platform)
    const cmd = mac ? '⌘' : 'Ctrl'
    const alt = mac ? '⌥' : 'Alt'
    const tools = Array.from(document.querySelectorAll('.tools [aria-keyshortcuts]'), button =>
        [button.getAttribute('aria-label'), ...button.getAttribute('aria-keyshortcuts').split(' ')])

    const fields = document.createElement('div')
    fields.className = 'fields'
    fields.append(section('Tools', tools, 'or'), section('Editing', [
        ['Edit label', 'Enter'],
        ['Enter group', 'Double-click'],
        ['Leave group', 'Esc'],
        ['Group', cmd, 'G'],
        ['Ungroup', cmd, 'Shift', 'G'],
        ['Lock or unlock', cmd, 'Shift', 'L'],
        ['Duplicate', alt, 'Drag'],
        ['Copy style', cmd, alt, 'C'],
        ['Paste style', cmd, alt, 'V'],
        ['Pan', 'Space', 'Drag'],
        ['Fit drawing', 'Shift', '1'],
        ['Zoom to selection', 'Shift', '2'],
    ]))

    dialog.querySelector('form').append(fields)
    document.body.append(dialog)
    dialog.showModal()
}
