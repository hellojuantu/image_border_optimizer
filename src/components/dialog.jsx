import {createRoot, element} from '@inktack/gen-optimizer'

export function createDialog(title, className, {children, onSubmit, focusTitle = false} = {}) {
    const close = () => dialog.close()
    const dialog = element(
        <dialog className={className} aria-labelledby="dialog-title" onClick={event => {
            if (event.target === dialog) {
                close()
            }
        }}/>
    )

    const root = createRoot(dialog)
    root.render(
        <form onSubmit={onSubmit}>
            <header>
                <h2 id="dialog-title" tabIndex="-1" autoFocus={focusTitle}>{title}</h2>
                <button type="button" aria-label="Close" onClick={close}>
                    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                        <path d="M3 3l10 10M13 3L3 13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
                    </svg>
                </button>
            </header>
            {children}
        </form>
    )

    dialog.addEventListener('close', () => {
        root.unmount()
        dialog.remove()
    }, {once: true})

    return dialog
}

export function openDialog(title, action, onSubmit, options = {}) {
    const {compact, destructive, children, submitValue = 'action.confirm'} = options
    const dialog = createDialog(title, compact ? 'gen-pop-tips' : 'dialog', {
        focusTitle: !compact,
        onSubmit(event) {
            event.preventDefault()
            if (onSubmit(event.currentTarget) !== false) {
                dialog.close()
            }
        },
        children: <>
            <div className="fields">{children}</div>
            <div className="actions">
                <button type="button" data-value="action.cancel" autoFocus={compact && destructive}
                    onClick={() => dialog.close()}>Cancel</button>
                <button type="submit" className={destructive ? 'danger' : 'primary'} data-value={submitValue}>{action}</button>
            </div>
        </>,
    })

    return {
        submit: dialog.querySelector('[type=submit]'),
        show() {
            document.body.append(dialog)
            dialog.showModal()
        },
    }
}
