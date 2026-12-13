export function createDialog(title, className) {
    const dialog = document.createElement('dialog')
    dialog.className = className
    dialog.setAttribute('aria-labelledby', 'dialog-title')
    dialog.innerHTML = `
        <form>
            <header>
                <h2 id="dialog-title" tabindex="-1"></h2>
                <button type="button" aria-label="Close">
                    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                        <path d="M3 3l10 10M13 3L3 13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
                    </svg>
                </button>
            </header>
        </form>`

    const form = dialog.querySelector('form')
    const heading = form.querySelector('h2')
    heading.textContent = title
    form.querySelector('button').onclick = () => dialog.close()
    dialog.addEventListener('close', () => dialog.remove(), {once: true})
    dialog.addEventListener('click', event => {
        if (event.target === dialog) {
            dialog.close()
        }
    })

    return dialog
}

export function openDialog(title, action, onSubmit, {compact = false, destructive = false} = {}) {
    const dialog = createDialog(title, compact ? 'gen-pop-tips' : 'dialog')
    const form = dialog.querySelector('form')
    form.insertAdjacentHTML('beforeend', `
            <div class="fields"></div>
            <div class="actions">
                <button type="button" data-value="action.cancel">Cancel</button>
                <button type="submit" data-value="action.confirm"></button>
            </div>`)

    const [cancel, submit] = form.querySelectorAll('.actions button')
    submit.textContent = action
    submit.className = destructive ? 'danger' : 'primary'
    if (!compact) {
        form.querySelector('h2').autofocus = true
    } else if (destructive) {
        cancel.autofocus = true
    }

    cancel.onclick = () => dialog.close()
    form.onsubmit = event => {
        event.preventDefault()
        if (onSubmit(form) !== false) {
            dialog.close()
        }
    }

    return {
        fields: form.querySelector('.fields'),
        submit,
        form,
        show() {
            document.body.append(dialog)
            dialog.showModal()
        },
    }
}
