import {GenComponent, useLayoutEffect, useMemo, useRef, useState} from '@inktack/gen-optimizer'

import {createDialog, openDialog} from './dialog.jsx'
import {icon} from './icons'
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
    let leaving = false
    scene.listen(document, 'click', async event => {
        if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
            return
        }

        const link = event.target.closest('a[href^="?demo="], a[data-workspace]')
        if (link && scene.hasUnsavedChanges?.()) {
            event.preventDefault()
            if (leaving) {
                return
            }

            if (scene.pendingDraft) {
                leaving = true
                let timer
                const timeout = new Promise(resolve => {
                    timer = setTimeout(resolve, 1500)
                })

                await Promise.race([scene.pendingDraft, timeout])
                clearTimeout(timer)
                leaving = false
                if (scene.lifetime.signal.aborted || !link.isConnected) {
                    return
                }

                if (!scene.hasUnsavedChanges()) {
                    location.assign(link.href)
                    return
                }
            }

            let warning = 'Autosave is paused. Leaving will discard your unsaved changes.'
            if (scene.pendingDraft) {
                warning = 'Saving is taking longer than usual. Leaving now may discard your changes.'
            }

            openDialog('Leave board?', 'Leave board', () => {
                scene.allowUnload()
                location.assign(link.href)
            }, {
                signal: scene.lifetime.signal,
                compact: true,
                destructive: true,
                children: <>
                    <p>{warning}</p>
                    <button className="save-copy" type="button" onClick={scene.page.boardFiles.saveCopy}>{icon('save')}Save a copy</button>
                </>,
            }).show()

            return
        }

        if (!event.target.closest('a[href="?examples"]')) {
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

    const clearSearch = () => history.replaceState(null, '', location.pathname)
    if (entries) {
        showExamples(scene, entries, clearSearch)
    } else {
        clearSearch()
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
                const shapes = restoreLayers(scene, examples[target.dataset.index].layers)
                renderPanel({shapes, paper: {color: '#ffffff'}}, .75, target.firstElementChild)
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

class GalleryBoundary extends GenComponent {
    static getDerivedStateFromError() {
        return {failed: true}
    }

    render({scene, examples}) {
        if (!this.state.failed) {
            return <Gallery scene={scene} examples={examples}/>
        }

        return (
            <div className="example-grid">
                {examples.map(({slug, title}) => <a key={slug} href={'?demo=' + slug}>{title}</a>)}
            </div>
        )
    }
}

function showExamples(scene, examples, onClose) {
    createDialog('Examples', 'examples', {
        signal: scene.lifetime.signal,
        onClose,
        children: <GalleryBoundary scene={scene} examples={examples}/>,
    }).show()
}
