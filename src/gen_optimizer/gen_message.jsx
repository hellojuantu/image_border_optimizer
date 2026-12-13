import {createRoot} from '@inktack/gen-optimizer'

export default class GenMessage {
    messages = new Set()
    root = createRoot(document.getElementById('notifications'))

    show(type, content, duration) {
        if (!this.root) {
            return
        }

        const message = {type, content}
        this.messages.add(message)
        this.render()
        if (duration) {
            message.timer = setTimeout(() => {
                this.messages.delete(message)
                this.render()
            }, duration)
        }
    }

    render() {
        this.root.render(<div className="messages">{[...this.messages].map(message => (
            <div key={message} className={'message-content ' + message.type} role={message.type === 'error' ? 'alert' : 'status'}>
                {message.content}
            </div>
        ))}</div>)
    }

    unmount() {
        for (const message of this.messages) {
            clearTimeout(message.timer)
        }

        this.messages.clear()
        this.root?.unmount()
        this.root = null
    }

    error(content, duration = 3500) {
        this.show('error', content, duration)
    }

    success(content, duration = 1000) {
        this.show('success', content, duration)
    }

    warning(content) {
        this.show('warning', content, 3000)
    }

    info(content) {
        this.show('info', content, 2000)
    }
}
