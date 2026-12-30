import { CodeAnalyzer } from '@notation/core';

interface ViteEnv {
  BASE_URL: string;
}

/** 웹에서는 WASM 파일을 배포 경로에서 내려받는다. */
export const createAnalyzer = () => {
  const { BASE_URL } = (import.meta as ImportMeta & { env: ViteEnv }).env;
  return new CodeAnalyzer({ locateWasm: (fileName) => `${BASE_URL}${fileName}` });
};
