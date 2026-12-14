import {createPortal, createRef, createRoot, useId, useImperativeHandle, useLayoutEffect, useRef} from '@inktack/gen-optimizer'

function Dialog({ref, title, className, children, onClose, signal, action, onSubmit, compact, destructive, submitValue = 'action.confirm'}) {
    const titleId = useId()
    const dialog = useRef(null)
    const submit = useRef(null)
    const close = () => {
        const node = dialog.current
        node.close()
        if (node.contains(document.activeElement)) {
            document.activeElement.blur()
        }
    }

    useImperativeHandle(ref, () => ({
        submit: submit.current,
        show: () => dialog.current.showModal(),
    }), [])

    useLayoutEffect(() => {
        signal?.addEventListener('abort', close)
        return () => signal?.removeEventListener('abort', close)
    }, [signal])

    function save(event) {
        event.preventDefault()
        if (onSubmit(event.currentTarget) !== false) {
            close()
        }
    }

    return (
        <dialog ref={dialog} className={className} aria-labelledby={titleId} onClose={onClose} onClick={event => {
            if (event.target === event.currentTarget) {
                close()
            }
        }}>
            <form onSubmit={onSubmit && save}>
                <header>
                    <h2 id={titleId} tabIndex="-1" autoFocus={action && !compact}>{title}</h2>
                    <button type="button" aria-label="Close" onClick={close}>
                        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                            <path d="M3 3l10 10M13 3L3 13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
                        </svg>
                    </button>
                </header>
                {children}
                {action && (
                    <div className="actions">
                        <button type="button" data-value="action.cancel" autoFocus={compact && destructive}
                            onClick={close}>Cancel</button>
                        <button ref={submit} type="submit" className={destructive ? 'danger' : 'primary'}
                            data-value={submitValue}>{action}</button>
                    </div>
                )}
            </form>
        </dialog>
    )
}

export function createDialog(title, className, {onClose, ...props}) {
    const root = createRoot(document.createDocumentFragment())
    const ref = createRef()
    root.render(createPortal(
        <Dialog {...props} ref={ref} title={title} className={className} onClose={() => {
            root.unmount()
            onClose?.()
        }}/>,
        document.body
    ))

    return ref.current
}

export function openDialog(title, action, onSubmit, options = {}) {
    return createDialog(title, options.compact ? 'gen-pop-tips' : 'dialog', {
        ...options,
        action,
        onSubmit,
        children: <div className="fields">{options.children}</div>,
    })
}
