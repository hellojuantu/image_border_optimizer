export async function decodeImage(file, name = file.name.replace(/\.[^.]+$/, '') + '.png') {
    const image = new Image()
    const url = URL.createObjectURL(file)
    try {
        image.src = url
        await image.decode()
        image.file = file
        image.dataset.type = 'user_upload'
        image.dataset.name = name
        return image
    } finally {
        URL.revokeObjectURL(url)
    }
}
