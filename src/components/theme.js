const storageKey = 'image-border-optimizer.theme'
const darkFilter = 'invert(93%) hue-rotate(180deg)'

export function bindTheme(scene) {
    const root = document.documentElement
    const picker = document.querySelector('.theme-picker')
    const system = matchMedia('(prefers-color-scheme: dark)')
    const options = Array.from(picker.querySelectorAll('input'))
    try {
        const saved = localStorage.getItem(storageKey)
        const option = options.find(input => input.value === saved)
        if (option) {
            option.checked = true
        }
    } catch {
        // Private browsing may deny access. The radio group still works for this session.
    }

    function apply() {
        const choice = picker.querySelector(':checked').value
        const dark = choice === 'dark' || (choice === 'system' && system.matches)
        const theme = dark ? 'dark' : 'light'
        if (root.dataset.theme !== theme) {
            root.dataset.theme = theme
            root.style.setProperty('--preview-filter', dark ? darkFilter : 'none')
            scene.optimizer.requestDraw()
        }
    }

    apply()
    scene.listen(system, 'change', apply)
    scene.listen(picker, 'change', event => {
        apply()
        try {
            localStorage.setItem(storageKey, event.target.value)
        } catch {
            // Keep the in-memory choice even if storage is full.
        }
    })
}

export function applyCanvasTheme(context, panel, wrapper) {
    const dark = document.documentElement.dataset.theme === 'dark'
    const native = 'filter' in context
    // A CSS-only canvas filter cannot exclude an embedded photo. Keep the
    // original paper and ink together on those boards in older browsers.
    const canFilter = native || !panel.shapes.some(shape => shape.image)
    const filter = dark && !panel.image.file && canFilter ? darkFilter : 'none'
    if (native) {
        context.filter = filter
    } else {
        context.canvas.style.filter = filter
    }

    wrapper?.style.setProperty('--ink-filter', filter)
    if (panel.image.file) {
        return dark ? '#19191e' : '#eaebed'
    }

    return panel.paper.color
}
