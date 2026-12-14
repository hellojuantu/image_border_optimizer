export const namedBooleanArguments = {
    meta: {
        type: 'suggestion',
        messages: {
            unnamed: 'Name the boolean option or pass a named value instead of a positional flag.',
        },
    },
    create(context) {
        return {
            'CallExpression, NewExpression'(node) {
                const args = node.arguments
                const flags = args.filter(arg => typeof arg.value === 'boolean')
                if (flags.length > 1 || (flags.length && args.length > 2)) {
                    context.report({node: flags[0], messageId: 'unnamed'})
                }
            },
        }
    },
}

function negatedCall({identifier}) {
    const call = identifier.parent
    if (call.type !== 'CallExpression' || call.callee !== identifier) {
        return false
    }

    const negation = call.parent
    return negation.operator === '!' && negation.parent.operator !== '!'
}

export const invertedPredicates = {
    meta: {
        type: 'suggestion',
        messages: {
            inverted: 'Every local call to {{name}} is negated. Check whether the opposite predicate would read better.',
        },
    },
    create(context) {
        function check(node) {
            const declaration = node.type === 'VariableDeclarator' ? node.parent : node
            if (declaration.parent.type.startsWith('Export')) {
                return
            }

            const [variable] = context.sourceCode.getDeclaredVariables(node)
            if (!variable || variable.references.some(ref => ref.isWrite() && !ref.init)) {
                return
            }

            const uses = variable.references.filter(ref => ref.isRead())
            if (uses.length >= 2 && uses.every(negatedCall)) {
                context.report({node: node.id, messageId: 'inverted', data: {name: variable.name}})
            }
        }

        return {
            'FunctionDeclaration[id]': check,
            'VariableDeclarator[init.type=/^(ArrowFunctionExpression|FunctionExpression)$/]': check,
        }
    },
}
