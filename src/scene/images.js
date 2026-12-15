export async function decodeImage(file, name = file.name.replace(/\.[^.]+$/, '') + '.png') {
    const image = new Image()
    const url = URL.createObjectURL(file)
    try {
        image.src = url
        await image.decode()
        image.file = file
        image.dataset.name = name
        return image
    } finally {
        URL.revokeObjectURL(url)
    }
}

export function imageGrid(images, gap) {
    const columns = Math.ceil(Math.sqrt(images.length))
    const rows = []
    let width = 0
    let height = 0
    for (let i = 0; i < images.length; i += columns) {
        const row = images.slice(i, i + columns)
        const rowWidth = row.reduce((sum, image) => sum + image.width, gap * (row.length - 1))
        const rowHeight = Math.max(...row.map(image => image.height))
        rows.push({images: row, width: rowWidth, y: height})
        width = Math.max(width, rowWidth)
        height += rowHeight + gap
    }

    const cells = []
    for (const row of rows) {
        let x = (width - row.width) / 2
        for (const image of row.images) {
            cells.push({image, x, y: row.y})
            x += image.width + gap
        }
    }

    return {cells, width, height: height - gap}
}
