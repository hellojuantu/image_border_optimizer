import stylistic from '@stylistic/eslint-plugin'
import globals from 'globals'

export default [
    {ignores: ['dist/**', 'src/public/**']},
    {
        files: ['src/**/*.js', 'test/**/*.cjs', '*.mjs', 'webpack.*.js'],
        plugins: {'@stylistic': stylistic},
        rules: {
            'no-undef': 'error',
            'no-dupe-keys': 'error',
            'no-unreachable': 'error',
            'use-isnan': 'error',
            'no-unused-vars': ['error', {args: 'none', caughtErrors: 'none'}],
            '@stylistic/indent': ['error', 4, {SwitchCase: 1}],
            '@stylistic/arrow-spacing': 'error',
            '@stylistic/comma-spacing': 'error',
            '@stylistic/keyword-spacing': 'error',
            '@stylistic/space-before-blocks': 'error',
            '@stylistic/semi': ['error', 'never'],
        },
    },
    {
        files: ['src/**/*.js'],
        languageOptions: {globals: {...globals.browser, process: 'readonly'}},
    },
    {
        files: ['webpack.*.js', 'test/**/*.cjs'],
        languageOptions: {sourceType: 'commonjs', globals: {...globals.node, ...globals.browser}},
    },
]
