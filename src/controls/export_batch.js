import {zipSync} from 'fflate'
import FileSaver from 'file-saver'

import {genRandomString} from '../gen_optimizer/gen_utils'

async function chooseDestination(mode) {
    try {
        if (mode === 'separate') {
            const directory = await window.showDirectoryPicker({mode: 'readwrite', startIn: 'downloads'})
            return {directory}
        }

        const today = new Date()
        const date = [today.getMonth() + 1, today.getDate()].map(value => String(value).padStart(2, '0')).join('-')
        const name = `archive-${genRandomString(5)}-${date}.zip`
        const file = await window.showSaveFilePicker?.({
            suggestedName: name,
            types: [{description: 'ZIP archive', accept: {'application/zip': ['.zip']}}],
        })

        return {file, name}
    } catch (error) {
        if (error.name === 'AbortError') {
            return null
        }

        throw error
    }
}

async function exists(directory, name) {
    try {
        await directory.getFileHandle(name)
        return true
    } catch (error) {
        if (error.name === 'NotFoundError') {
            return false
        }

        if (error.name === 'TypeMismatchError') {
            return true
        }

        throw error
    }
}

async function writeFile(handle, blob) {
    const stream = await handle.createWritable()
    await blob.stream().pipeTo(stream)
}

export async function exportBatch(mode, count, render, progress) {
    const destination = await chooseDestination(mode)
    if (!destination) {
        return false
    }

    const {directory} = destination
    const files = Object.create(null)
    const taken = directory ? name => exists(directory, name) : name => Object.hasOwn(files, name)
    for (let i = 0; i < count; i++) {
        const {name, blob} = await render(i)
        const extension = name.lastIndexOf('.')
        let entry = name
        for (let copy = 2; await taken(entry); copy++) {
            entry = `${name.slice(0, extension)} (${copy})${name.slice(extension)}`
        }

        if (directory) {
            const handle = await directory.getFileHandle(entry, {create: true})
            await writeFile(handle, blob)
        } else {
            files[entry] = new Uint8Array(await blob.arrayBuffer())
        }

        progress((i + 1) / count * (directory ? 100 : 90))
    }

    if (!directory) {
        const archive = new Blob([zipSync(files, {level: 0})], {type: 'application/zip'})
        progress(100)
        if (destination.file) {
            await writeFile(destination.file, archive)
        } else {
            FileSaver.saveAs(archive, destination.name)
        }
    }

    return true
}
