async function waitForPreviews(page) {
    await page.waitForFunction(() => {
        const grid = document.querySelector('dialog[open] .example-grid')
        if (!grid) {
            return false
        }

        const {top, bottom} = grid.getBoundingClientRect()
        const visible = [...grid.querySelectorAll('canvas')].filter(canvas => {
            const box = canvas.getBoundingClientRect()
            return box.height && box.top < bottom && box.bottom > top
        })

        return visible.length > 0 && visible.every(canvas => {
            const {data} = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
            const pixels = new Uint32Array(data.buffer)
            return pixels.some(pixel => pixel !== pixels[0])
        })
    })
}

module.exports = {waitForPreviews}
