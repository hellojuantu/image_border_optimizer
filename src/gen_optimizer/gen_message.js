export default class GenMessage {
    constructor() {
        this.stack = document.createElement('div')
        this.stack.className = 'messages'
        document.body.append(this.stack)
    }

    show(type, content, duration) {
        const message = document.createElement('div')
        message.className = 'message-content ' + type
        message.setAttribute('role', type === 'error' ? 'alert' : 'status')
        message.textContent = content
        this.stack.append(message)
        if (duration) {
            setTimeout(() => message.remove(), duration)
        }

        return message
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
