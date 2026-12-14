import stylistic from '@stylistic/eslint-plugin'
import globals from 'globals'

const simpleTernary = {
    meta: {
        type: 'suggestion',
        messages: {
            branch: 'Keep a ternary to one simple line of at most 90 characters. Use an if statement or extract a named condition.',
        },
    },
    create(context) {
        const reported = new WeakSet()
        function report(node) {
            if (!reported.has(node)) {
                reported.add(node)
                context.report({node, messageId: 'branch'})
            }
        }

        return {
            ConditionalExpression(node) {
                const {start, end} = node.loc
                if (start.line !== end.line || end.column - start.column > 90) {
                    report(node)
                }
            },
            'ConditionalExpression ConditionalExpression': report,
            'ConditionalExpression:has(.test BinaryExpression)': report,
            'ConditionalExpression:has(:matches(LogicalExpression, AssignmentExpression, UpdateExpression, SequenceExpression))': report,
        }
    },
}

export default [
    {ignores: ['.cache/**', 'dist/**', 'src/public/**']},
    {
        files: ['**/*.{js,jsx,cjs,mjs}'],
        plugins: {inktack: {rules: {'simple-ternary': simpleTernary}}},
        rules: {
            'inktack/simple-ternary': 'error',
            'no-unsafe-optional-chaining': 'error',
            'no-constant-binary-expression': 'error',
            'no-unneeded-ternary': 'error',
        },
    },
    {
        files: ['src/**/*.{js,jsx}', 'packages/**/*.js', 'test/**/*.cjs', 'test-support/**/*.cjs', '*.mjs', 'webpack.*.js'],
        plugins: {'@stylistic': stylistic},
        rules: {
            curly: ['error', 'all'],
            'no-debugger': 'error',
            'no-empty': 'error',
            'no-duplicate-imports': 'error',
            'no-undef': 'error',
            'no-dupe-keys': 'error',
            'no-unreachable': 'error',
            'use-isnan': 'error',
            'no-unused-vars': ['error', {args: 'none', caughtErrors: 'none'}],
            '@stylistic/no-mixed-operators': ['error', {groups: [['&&', '||']]}],
            '@stylistic/indent': ['error', 4, {SwitchCase: 1}],
            '@stylistic/arrow-spacing': 'error',
            '@stylistic/brace-style': ['error', '1tbs'],
            '@stylistic/key-spacing': 'error',
            '@stylistic/space-infix-ops': 'error',
            '@stylistic/no-trailing-spaces': 'error',
            '@stylistic/eol-last': ['error', 'always'],
            '@stylistic/padding-line-between-statements': ['error',
                {
                    blankLine: 'always',
                    prev: ['if', 'try', 'multiline-block-like', 'multiline-expression', 'multiline-const', 'multiline-let', 'multiline-var'],
                    next: '*',
                },
            ],
            '@stylistic/comma-spacing': 'error',
            '@stylistic/keyword-spacing': 'error',
            '@stylistic/space-before-blocks': 'error',
            '@stylistic/semi': ['error', 'never'],
        },
    },
    {
        files: ['src/**/*.{js,jsx}', 'packages/**/*.js'],
        rules: {'no-console': 'error'},
        languageOptions: {globals: globals.browser, parserOptions: {ecmaFeatures: {jsx: true}}},
    },
    {
        files: ['src/components/**/*.{js,jsx}', 'src/**/*.jsx'],
        rules: {
            'no-restricted-syntax': ['error',
                {
                    selector: 'AssignmentExpression[left.property.name=/^(innerHTML|outerHTML|onclick)$/]',
                    message: 'Use JSX children and event props.',
                },
                {
                    selector: 'CallExpression[callee.property.name=/^(createElement|createElementNS|insertAdjacentHTML)$/]',
                    message: 'Render JSX with GenOptimizer.',
                },
            ],
        },
    },
    {
        files: ['webpack.*.js', 'test/**/*.cjs', 'test-support/**/*.cjs'],
        languageOptions: {sourceType: 'commonjs', globals: {...globals.node, ...globals.browser}},
    },
]
