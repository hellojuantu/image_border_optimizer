const arithmetic = new Set(['+', '-', '*', '/', '%', '**'])

const rounding = new Set(['round', 'floor', 'ceil', 'trunc', 'abs'])

function operationCount(node) {
    if (node.type === 'UnaryExpression' && ['+', '-'].includes(node.operator)) {
        return operationCount(node.argument)
    }

    if (node.type === 'CallExpression') {
        const {callee} = node
        if (callee.object?.name === 'Math' && rounding.has(callee.property.name) && node.arguments.length === 1) {
            return 1 + operationCount(node.arguments[0])
        }

        return 1
    }

    if (node.type !== 'BinaryExpression' || !arithmetic.has(node.operator)) {
        return 0
    }

    if (typeof node.left.value === 'string' || typeof node.right.value === 'string') {
        return 0
    }

    return 1 + operationCount(node.left) + operationCount(node.right)
}

const trailingBlocks = new Set(['ObjectExpression', 'ArrowFunctionExpression', 'FunctionExpression'])

function hasMixedWrapping(args) {
    let wrapped = false
    let inline = false
    for (let i = 1; i < args.length; i++) {
        const previous = args[i - 1]
        const current = args[i]
        const multiline = current.loc.start.line !== current.loc.end.line
        if (i === args.length - 1 && multiline && trailingBlocks.has(current.type)) {
            continue
        }

        if (previous.loc.end.line === current.loc.start.line) {
            inline = true
        } else {
            wrapped = true
        }
    }

    return wrapped && inline
}

export const readableCalls = {
    meta: {
        type: 'suggestion',
        schema: [],
        messages: {
            wrap: 'Keep arguments together or put each argument on its own line.',
            math: 'Give complex calculations names before passing them as arguments.',
        },
    },
    create(context) {
        function check(node) {
            const args = node.arguments
            if (hasMixedWrapping(args)) {
                context.report({node, messageId: 'wrap'})
            }

            const counts = args.map(operationCount)
            const longCalculation = counts.some(count => count >= 4)
            const repeatedCalculations = counts.filter(count => count >= 3).length >= 2
            if (longCalculation || repeatedCalculations) {
                context.report({node, messageId: 'math'})
            }
        }

        return {CallExpression: check, NewExpression: check}
    },
}
