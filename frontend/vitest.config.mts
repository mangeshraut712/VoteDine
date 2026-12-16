import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
    // Vite 7 uses esbuild; the workspace's Vite 8 uses oxc.
    esbuild: {
        jsx: 'automatic',
    },
    oxc: {
        jsx: {
            runtime: 'automatic',
        },
    },
    resolve: {
        alias: {
            '@': root,
        },
    },
    test: {
        exclude: ['node_modules', 'e2e'],
        coverage: {
            reporter: ['text', 'json', 'lcov'],
            exclude: ['node_modules', 'e2e'],
        },
    },
});
