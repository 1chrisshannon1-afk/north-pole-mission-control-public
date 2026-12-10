/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // The manifest names each chunk's imports, so tools/check-phone-bundle.mjs can add up what /join loads.
  build: { manifest: true },
  test: {
    include: [
      'src/**/*.test.ts',
      'src/**/*.test.tsx',
      'service/**/*.test.ts',
      'tools/**/*.test.ts',
      'scripts/**/*.test.ts',
    ],
    // The emulator tests run under `npm run test:emulator`: they need the Firebase emulators.
    exclude: ['**/node_modules/**', '**/*.emulator.test.ts'],
    environment: 'node',
  },
});
