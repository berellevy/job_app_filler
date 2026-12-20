import path from 'path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@src': path.resolve(__dirname, 'src'),
    },
    dedupe: [
      '@emotion/react',
      '@emotion/cache',
      '@emotion/styled',
      '@mui/material',
      'react',
      'react-dom',
    ],
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    server: {
      deps: {
        inline: [
          '@emotion/react',
          '@emotion/cache',
          '@emotion/styled',
          '@mui/material',
          '@mui/system',
          '@mui/styled-engine',
        ],
      },
    },
  },
});
