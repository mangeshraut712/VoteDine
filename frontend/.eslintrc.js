module.exports = {
    ignorePatterns: ["next-env.d.ts", ".next", "/out/", "node_modules"],
    extends: ['next/core-web-vitals', 'next/typescript'],
    rules: {
        'react/no-unescaped-entities': 'off',
        '@typescript-eslint/no-unused-vars': ['warn', {
            argsIgnorePattern: '^_',
            varsIgnorePattern: '^_'
        }],
        '@typescript-eslint/no-explicit-any': 'warn',
        '@next/next/no-img-element': 'warn'
    }
};
