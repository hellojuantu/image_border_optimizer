import {appendSelectionTypography} from './typography'
import '../public/css/selection.css'

const arrangement = [
    ['start', 'Align left', 'Align top', 'M3 3v18M7 6h14v4H7zM7 14h9v4H7z'],
    ['center', 'Align horizontal centers', 'Align vertical centers', 'M12 2v4m0 4v4m0 4v4M3 6h18v4H3zM7 14h10v4H7z'],
    ['end', 'Align right', 'Align bottom', 'M21 3v18M3 6h14v4H3zM8 14h9v4H8z'],
    ['distribute', 'Distribute horizontally', 'Distribute vertically', 'M3 4v16M21 4v16M9 6h6v12H9z'],
]

function arrangementRow(axis, count, arrange) {
    const row = document.createElement('div')
    row.className = 'arrangement'
    row.setAttribute('role', 'group')
    row.setAttribute('aria-label', axis === 'x' ? 'Horizontal arrangement' : 'Vertical arrangement')
    for (const [action, horizontal, vertical, path] of arrangement) {
        const button = document.createElement('button')
        button.type = 'button'
        button.title = axis === 'x' ? horizontal : vertical
        button.setAttribute('aria-label', button.title)
        button.disabled = action === 'distribute' && count < 3
        const transform = axis === 'x' ? '' : 'rotate(90 12 12)'
        button.innerHTML = `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path transform="${transform}" d="${path}"/></svg>`
        button.onclick = () => arrange(axis, action)
        row.append(button)
    }

    return row
}

export function showSelection(selection, attribute, actions) {
    document.querySelector('.attr-container .title').textContent = 'Selection'
    const form = document.querySelector('.gen-attribute')
    const bar = document.createElement('div')
    bar.className = 'selection-bar'
    const count = document.createElement('div')
    count.setAttribute('role', 'status')
    count.textContent = `${selection.items.size} selected`
    bar.append(count)

    const groups = selection.groups.size
    if (groups > 1 && !selection.hasLocked) {
        bar.append(arrangementRow('x', groups, actions.arrange), arrangementRow('y', groups, actions.arrange))
    }

    const mac = /Mac|iPad|iPhone/.test(navigator.platform)
    const lockKey = mac ? '⇧⌘L' : 'Ctrl+Shift+L'
    const buttons = selection.hasLocked ? [['Unlock', lockKey, true, actions.toggleLock]] : [
        ['Group', mac ? '⌘G' : 'Ctrl+G', selection.canGroup, actions.group],
        ['Ungroup', mac ? '⇧⌘G' : 'Ctrl+Shift+G', selection.canUngroup, actions.ungroup],
        ['Lock', lockKey, true, actions.toggleLock],
        ['Delete', mac ? '⌫' : 'Del', true, actions.remove],
    ]

    for (const [label, shortcut, enabled, run] of buttons) {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = label
        button.title = label + ' (' + shortcut + ')'
        button.disabled = !enabled
        button.onclick = run
        if (mac) {
            const key = document.createElement('kbd')
            key.setAttribute('aria-hidden', 'true')
            key.textContent = shortcut
            button.append(key)
        }

        bar.append(button)
    }

    form.replaceChildren(bar)
    attribute.appendSelectionStyles(form, selection)
    appendSelectionTypography(form, selection, actions.requestDraw)
}
