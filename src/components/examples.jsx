import {useLayoutEffect, useMemo, useRef, useState} from '@inktack/gen-optimizer'
import {createDialog} from './dialog.jsx'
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

function Gallery({scene, examples}) {
    const [section, setSection] = useState('All')
    const sections = useMemo(() => ['All', ...new Set(examples.map(entry => entry.section))], [examples])
    const grid = useRef(null)

    useLayoutEffect(() => {
        const previews = new IntersectionObserver(entries => {
            for (const {target, isIntersecting} of entries) {
                if (!isIntersecting) {
                    continue
                }

                previews.unobserve(target)
                const panel = scene.createPanel()
                panel.shapes = restoreLayers(scene, examples[target.dataset.index].layers)
                renderPanel(panel, .75, target.firstElementChild)
            }
        }, {root: grid.current, rootMargin: '240px'})

        for (const frame of grid.current.querySelectorAll('[data-index]')) {
            previews.observe(frame)
        }

        return () => {
            previews.disconnect()
            previews.takeRecords()
        }
    }, [scene, examples])

    function filter(name) {
        grid.current.scrollTop = 0
        setSection(name)
    }

    return (
        <div className="gallery">
            <div className="example-filters">
                {sections.map(name => (
                    <button key={name} type="button" aria-pressed={section === name}
                        onClick={() => filter(name)}>{name}</button>
                ))}
            </div>
            <div className="example-grid" ref={grid}>
                {examples.map((entry, index) => (
                    <a key={entry.slug} href={'?demo=' + entry.slug} hidden={section !== 'All' && entry.section !== section}>
                        <span data-index={index}><canvas aria-hidden="true"/></span>{entry.title}
                    </a>
                ))}
            </div>
        </div>
    )
}

function showExamples(scene, examples) {
    const dialog = createDialog('Examples', 'examples', {
        children: <Gallery scene={scene} examples={examples}/>,
    })

    const close = () => dialog.close()
    scene.lifetime.signal.addEventListener('abort', close, {once: true})
    dialog.addEventListener('close', () => scene.lifetime.signal.removeEventListener('abort', close), {once: true})
    document.body.append(dialog)
    dialog.showModal()
    return dialog
}
