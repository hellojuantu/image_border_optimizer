const darkFilter = 'invert(93%) hue-rotate(180deg)'

export function isDarkColor(color) {
    const rgb = parseInt(color.slice(1), 16)
    const brightness = (rgb >> 16) * .299 + (rgb >> 8 & 255) * .587 + (rgb & 255) * .114
    return brightness < 150
}

export function applyTheme(scene, theme) {
    const root = document.documentElement
    if (root.dataset.theme !== theme) {
        root.dataset.theme = theme
        root.style.setProperty('--preview-filter', theme === 'dark' ? darkFilter : 'none')
        scene.optimizer.requestDraw()
    }
}

export function applyCanvasTheme(context, panel, wrapper) {
    const dark = document.documentElement.dataset.theme === 'dark'
    const native = 'filter' in context
    // A CSS-only canvas filter cannot exclude an embedded photo. Keep the
    // original paper and ink together on those boards in older browsers.
    const filterInk = dark && (native || !panel.shapes.some(shape => shape.image))
    const filter = filterInk ? darkFilter : 'none'
    if (native) {
        context.filter = filter
    } else {
        context.canvas.style.filter = filter
    }

    wrapper?.style.setProperty('--ink-filter', filter)
    wrapper?.classList.toggle('light-dots', panel.paper.grid && isDarkColor(panel.paper.color))
    return panel.paper.color
}
