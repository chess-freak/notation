// 웹과 GitHub Action 이 함께 쓰는 코드. 브라우저나 Vite 에 의존하지 않는다.
// Node 가 빌드 없이 읽을 수 있도록 import 경로에는 확장자를 적는다.
export { CodeAnalyzer } from './CodeAnalyzer.ts';
export type { ClassInfo, MemberInfo, AssociationInfo, CodeAnalyzerOptions } from './CodeAnalyzer.ts';
export { analyzeProject, analyzeSnapshot } from './analyzeProject.ts';
export type { SourceFile, Snapshot } from './analyzeProject.ts';
export { compareSnapshots } from './compare.ts';
export type { ClassChange, Change, Comparison } from './compare.ts';
export { createPathFilter } from './pathFilter.ts';
export type { PathPatterns } from './pathFilter.ts';
export { splitMoves } from './moves.ts';
export type { Move } from './moves.ts';
export { toDiffDiagram } from './diffDiagram.ts';
export type { DiffMark } from './diffDiagram.ts';
export { LANGUAGE_CONFIG } from './languages.ts';
export { getExtension, isIgnoredPath, isSupportedPath, MAX_FILE_SIZE } from './files.ts';
export { refineClasses } from './refineClasses.js';
export { toMermaid, toPlantUML, toDOT } from './exporter.js';
