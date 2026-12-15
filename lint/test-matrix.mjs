function matrixLoop(node) {
    return node.type === 'ForOfStatement' && node.right.callee?.name === 'cartesian'
}

function inMatrix(call) {
    const statement = call.parent
    const block = statement.parent
    return statement.type === 'ExpressionStatement' && block.type === 'BlockStatement' && matrixLoop(block.parent)
}

function testExport(node) {
    return node.type === 'MemberExpression' && ['test', 'it'].includes(node.property.name)
}

export const testMatrix = {
    meta: {
        type: 'problem',
        messages: {
            matrix: 'Register each test directly in a for-of loop over cartesian(...) with independent inputs.',
            partial: 'Run every combination in the matrix.',
        },
    },
    create(context) {
        const {sourceCode} = context
        function checkReference(identifier) {
            const callee = testExport(identifier.parent) ? identifier.parent : identifier
            const call = callee.parent
            if (call.type === 'CallExpression' && call.callee === callee && !inMatrix(call)) {
                context.report({node: call, messageId: 'matrix'})
            }

            if (call.type === 'MemberExpression' && ['only', 'skip', 'todo'].includes(call.property.name)) {
                context.report({node: call, messageId: 'partial'})
            }
        }

        return {
            'CallExpression[callee.name="require"][arguments.0.value="node:test"]'(node) {
                const exported = testExport(node.parent) ? node.parent : node
                if (exported.parent.type !== 'VariableDeclarator') {
                    checkReference(exported)
                    return
                }

                for (const variable of sourceCode.getDeclaredVariables(exported.parent)) {
                    const binding = variable.identifiers[0].parent
                    if (binding.type === 'Property' && !['test', 'it'].includes(binding.key.name)) {
                        continue
                    }

                    for (const ref of variable.references) {
                        if (ref.isRead()) {
                            checkReference(ref.identifier)
                        }
                    }
                }
            },
            'ContinueStatement, BreakStatement'(node) {
                const loop = sourceCode.getAncestors(node).findLast(parent => /^(For|While|DoWhile|Switch)/.test(parent.type))
                if (loop && matrixLoop(loop)) {
                    context.report({node, messageId: 'partial'})
                }
            },
        }
    },
}
