async function inkBounds(page, clip) {
    const png = await page.screenshot({clip, caret: 'hide'})
    return page.evaluate(async bytes => {
        const image = await createImageBitmap(new Blob([Uint8Array.from(bytes)]))
        const {width, height} = image
        const context = new OffscreenCanvas(width, height).getContext('2d')
        context.drawImage(image, 0, 0)
        const {data} = context.getImageData(0, 0, width, height)
        let left = width, right = 0, top = height, bottom = 0
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                if (data[(y * width + x) * 4] < 140) {
                    left = Math.min(x, left)
                    right = Math.max(x, right)
                    top = Math.min(y, top)
                    bottom = Math.max(y, bottom)
                }
            }
        }

        return [left, top, right, bottom]
    }, [...png])
}

module.exports = {inkBounds}
