import '../public/css/selection.css'

export function showSelection(selection, actions) {
    document.querySelector('.attr-container .title').textContent = 'Selection'
    const form = document.querySelector('.gen-attribute')
    const bar = document.createElement('div')
    bar.className = 'selection-bar'
    const count = document.createElement('div')
    count.setAttribute('role', 'status')
    count.textContent = `${selection.items.size} selected`
    bar.append(count)

    const mac = /Mac|iPad|iPhone/.test(navigator.platform)
    const buttons = [
        ['Group', mac ? '⌘G' : 'Ctrl+G', selection.canGroup, () => actions.group()],
        ['Ungroup', mac ? '⇧⌘G' : 'Ctrl+Shift+G', selection.canUngroup, () => actions.ungroup()],
        ['Delete', mac ? '⌫' : 'Del', selection.items.size > 0, () => actions.remove()],
    ]
    for (const [label, shortcut, enabled, run] of buttons) {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = label
        button.disabled = !enabled
        button.onclick = run
        const key = document.createElement('kbd')
        key.setAttribute('aria-hidden', 'true')
        key.textContent = shortcut
        button.append(key)
        bar.append(button)
    }

    form.replaceChildren(bar)
}
