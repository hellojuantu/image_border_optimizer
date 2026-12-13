import {createDialog} from './dialog'
import {restoreLayers} from '../scene/draft'
import {renderPanel} from '../scene/render'
import '../public/css/examples.css'

async function loadExamples(scene) {
    try {
        return (await import('../examples/catalog')).examples
    } catch {
        scene.message.error('Could not load examples. Check your connection and try again.')
    }
}

export async function bindExamples(scene) {
    scene.listen(document, 'click', async event => {
        if (!event.target.closest('a[href="?examples"]') || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
            return
        }

        event.preventDefault()
        const entries = await loadExamples(scene)
        if (entries && !scene.lifetime.signal.aborted && !document.querySelector('dialog[open]')) {
            showExamples(scene, entries)
        }
    })

    const search = new URLSearchParams(location.search)
    if (!search.has('examples') && !search.has('demo')) {
        return
    }

    const entries = await loadExamples(scene)
    if (scene.lifetime.signal.aborted) {
        return
    }

    const example = entries?.find(entry => entry.slug === search.get('demo'))
    if (example) {
        document.title = example.title + ' · ' + document.title
        document.querySelector('[data-workspace]').hidden = false
        return example
    }

    if (entries) {
        const dialog = showExamples(scene, entries)
        dialog.addEventListener('close', () => history.replaceState(null, '', location.pathname), {once: true})
    } else {
        history.replaceState(null, '', location.pathname)
    }
}

function showExamples(scene, examples) {
    const dialog = createDialog('Examples', 'examples')
    const filters = document.createElement('div')
    filters.className = 'example-filters'
    const grid = document.createElement('div')
    grid.className = 'example-grid'
    dialog.querySelector('form').append(filters, grid)

    const previews = new IntersectionObserver(entries => {
        for (const {target, isIntersecting} of entries) {
            if (!isIntersecting) {
                continue
            }

            previews.unobserve(target)
            const panel = scene.createPanel()
            panel.shapes = restoreLayers(scene, examples[target.dataset.index].layers)
            const preview = renderPanel(panel, .75)
            preview.setAttribute('aria-hidden', 'true')
            target.append(preview)
        }
    }, {root: grid, rootMargin: '240px'})

    examples.forEach(({title, slug}, index) => {
        const link = document.createElement('a')
        link.href = '?demo=' + slug
        const frame = document.createElement('span')
        frame.dataset.index = index
        link.append(frame, title)
        grid.append(link)
        previews.observe(frame)
    })

    for (const section of ['All', ...new Set(examples.map(entry => entry.section))]) {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = section
        button.setAttribute('aria-pressed', String(section === 'All'))
        button.onclick = () => {
            for (const item of filters.children) {
                item.setAttribute('aria-pressed', String(item === button))
            }

            examples.forEach((entry, index) => {
                grid.children[index].hidden = section !== 'All' && entry.section !== section
            })

            grid.scrollTop = 0
        }

        filters.append(button)
    }

    const close = () => dialog.close()
    scene.lifetime.signal.addEventListener('abort', close, {once: true})
    dialog.addEventListener('close', () => {
        scene.lifetime.signal.removeEventListener('abort', close)
        previews.disconnect()
    }, {once: true})

    document.body.append(dialog)
    dialog.showModal()
    return dialog
}
