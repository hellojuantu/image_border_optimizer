export function openDialog(title, action, onSubmit, {anchor, destructive = false} = {}) {
    const dialog = document.createElement('dialog')
    dialog.className = anchor ? 'gen-pop-tips' : 'dialog'
    dialog.setAttribute('aria-labelledby', 'dialog-title')
    dialog.innerHTML = `
        <form>
            <h2 id="dialog-title"></h2>
            <div class="fields"></div>
            <div class="actions">
                <button type="button" data-value="action.cancel">Cancel</button>
                <button type="submit" data-value="action.confirm"></button>
            </div>
        </form>`
    const form = dialog.querySelector('form')
    form.querySelector('h2').textContent = title
    const [cancel, submit] = form.querySelectorAll('button')
    submit.textContent = action
    submit.className = destructive ? 'danger' : 'primary'
    cancel.onclick = () => dialog.close()
    form.onsubmit = event => {
        event.preventDefault()
        if (onSubmit(form) !== false) dialog.close()
    }
    dialog.addEventListener('close', () => dialog.remove(), {once: true})
    dialog.addEventListener('click', event => {
        if (event.target === dialog) dialog.close()
    })
    document.body.append(dialog)
    return {
        form,
        fields: form.querySelector('.fields'),
        submit,
        show() {
            dialog.showModal()
            if (!anchor) return
            const rect = anchor.getBoundingClientRect()
            const top = rect.top + (rect.height - dialog.offsetHeight) / 2
            dialog.style.left = Math.min(rect.right + 12, innerWidth - dialog.offsetWidth - 12) + 'px'
            dialog.style.top = Math.max(12, Math.min(top, innerHeight - dialog.offsetHeight - 12)) + 'px'
        },
    }
}
