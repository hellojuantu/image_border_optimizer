function group(node) {
    if (node.type !== 'ImportDeclaration') {
        return 'code'
    }

    const path = node.source.value
    if (/\.css(?:[?#]|$)/.test(path)) {
        return 'styles'
    }

    if (!node.specifiers.length) {
        return 'effects'
    }

    return path.startsWith('.') ? 'local' : 'external'
}

export const groupedImports = {
    meta: {
        type: 'layout',
        fixable: 'whitespace',
        messages: {
            order: 'Place external packages before local modules within this import block.',
            spacing: 'Keep imports in a group together and leave one blank line between groups and before code.',
        },
    },
    create(context) {
        const source = context.sourceCode
        const newline = source.text.includes('\r\n') ? '\r\n' : '\n'
        return {
            Program({body}) {
                for (const [index, node] of body.entries()) {
                    const next = body[index + 1]
                    if (node.type !== 'ImportDeclaration' || !next) {
                        continue
                    }

                    const current = group(node)
                    const following = group(next)
                    if (current === 'local' && following === 'external') {
                        context.report({node: next, messageId: 'order'})
                    }

                    const lines = current === following ? 1 : 2
                    if (next.loc.start.line - node.loc.end.line !== lines && !source.commentsExistBetween(node, next)) {
                        context.report({
                            node: next,
                            messageId: 'spacing',
                            fix: fixer => fixer.replaceTextRange([node.range[1], next.range[0]], newline.repeat(lines)),
                        })
                    }
                }
            },
        }
    },
}
