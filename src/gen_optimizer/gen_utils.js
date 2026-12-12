export const e = selector => document.querySelector(selector)
export const es = selector => document.querySelectorAll(selector)
export const sel = className => '.' + className
export const bind = (selector, name, callback) => e(selector).addEventListener(name, callback)
export const parseBoolean = value => value === true || value === 'true'
export const appendHtml = (div, html) => div.insertAdjacentHTML('beforeend', html)

export function removeClassAll(className) {
    for (const element of es(sel(className))) {
        element.classList.remove(className)
    }
}

export function selectAll(id) {
    const range = document.createRange()
    range.selectNodeContents(document.getElementById(id))
    const selection = window.getSelection()
    selection.removeAllRanges()
    selection.addRange(range)
}

export function calHeightLine(value, font, zoom) {
    const context = document.createElement('canvas').getContext('2d')
    context.font = font
    const metrics = context.measureText(value)
    return (metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent) * zoom
}

export const genRandomString = function (n) {
    let result = ''
    let characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
    let charactersLength = characters.length
    for (let i = 0; i < n; i++) {
        result += characters.charAt(Math.floor(Math.random() * charactersLength))
    }
    return result
}

export function base64ToBlob(base64) {
    let binary = atob(base64)
    let array = []
    for (let i = 0; i < binary.length; i++) {
        array.push(binary.charCodeAt(i))
    }
    return new Blob([new Uint8Array(array)], {type: "image/png"})
}
