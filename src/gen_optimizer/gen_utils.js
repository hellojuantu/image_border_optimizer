export const e = selector => document.querySelector(selector)
export const es = selector => document.querySelectorAll(selector)
export const sel = className => '.' + className

export function newId() {
    return crypto.getRandomValues(new Uint32Array(4)).join('-')
}

export function selectAll(id) {
    const range = document.createRange()
    range.selectNodeContents(document.getElementById(id))
    const selection = window.getSelection()
    selection.removeAllRanges()
    selection.addRange(range)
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
