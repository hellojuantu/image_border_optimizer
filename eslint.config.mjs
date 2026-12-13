import stylistic from '@stylistic/eslint-plugin'
import globals from 'globals'

export default [
    {ignores: ['dist/**', 'src/public/**']},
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
