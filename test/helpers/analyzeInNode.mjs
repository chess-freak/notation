// 빌드 도구 없이 Node 에서 core 를 실행한다. 사용법: node analyzeInNode.mjs <폴더>
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeProject, CodeAnalyzer, isIgnoredPath, isSupportedPath, toMermaid } from '../../packages/core/src/index.ts';

const root = process.argv[2];
const wasmDir = fileURLToPath(new URL('../../public/', import.meta.url));

const files = readdirSync(root, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => relative(root, join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
  .filter((path) => isSupportedPath(path) && !isIgnoredPath(path))
  .map((path) => ({ path, content: readFileSync(join(root, path), 'utf8') }));

const analyzer = new CodeAnalyzer({ locateWasm: (name) => join(wasmDir, name) });
await analyzer.init();
const classes = await analyzeProject(analyzer, files);
console.log(JSON.stringify({ files, classes, mermaid: toMermaid(classes) }));
