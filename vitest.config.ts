import path from 'path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@src': path.resolve(__dirname, 'src'),
      '@emotion/react': path.resolve(
        __dirname,
        'node_modules/@emotion/react/dist/emotion-react.development.cjs.js',
      ),
      '@emotion/styled': path.resolve(
        __dirname,
        'node_modules/@emotion/styled/dist/emotion-styled.development.cjs.js',
      ),
      '@emotion/cache': path.resolve(
        __dirname,
        'node_modules/@emotion/cache/dist/emotion-cache.development.cjs.js',
      ),
      react: path.resolve(__dirname, 'node_modules/react'),
      'react-dom': path.resolve(__dirname, 'node_modules/react-dom'),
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
        // Keep Emotion/MUI on one module graph so CacheProvider context is shared.
        inline: [
          '@emotion/react',
          '@emotion/cache',
          '@emotion/styled',
          '@emotion/sheet',
          '@mui/material',
          '@mui/system',
          '@mui/styled-engine',
          '@mui/base',
          '@mui/utils',
          '@mui/private-theming',
          '@mui/icons-material',
        ],
      },
    },
  },
});
