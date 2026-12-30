import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// 실행 환경에 설치 없이 돌도록 의존성까지 한 파일로 묶는다.
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  publicDir: false,
  ssr: { noExternal: true },
  build: {
    ssr: 'src/main.ts',
    outDir: 'dist',
    target: 'node24',
    rollupOptions: { output: { entryFileNames: 'index.js' } },
  },
});
