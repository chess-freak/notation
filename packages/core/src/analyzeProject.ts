import type { CodeAnalyzer, ClassInfo } from './CodeAnalyzer.ts';
import { getExtension } from './files.ts';
import { refineClasses } from './refineClasses.js';

export interface SourceFile {
  path: string;
  content: string;
}

export interface Snapshot {
  classes: ClassInfo[];
  /** 온전히 읽지 못한 파일. 비교할 때 제외해야 멤버가 삭제된 것처럼 보이지 않는다. */
  failedFiles: string[];
}

/**
 * 파일 목록에서 클래스 목록을 만든다. 같은 이름의 클래스는 순서에 따라 번호와 관계 대상이
 * 달라지므로, 입력 방식이나 실행 환경이 달라도 같은 결과가 나오도록 경로순으로 읽는다.
 */
export const analyzeSnapshot = async (analyzer: CodeAnalyzer, files: SourceFile[]): Promise<Snapshot> => {
  const sorted = [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

  // 상속인지 구현인지 가리려면 모든 파일의 클래스 종류를 먼저 알아야 한다.
  const metadata = new Map<string, string>();
  for (const { path, content } of sorted) {
    const ext = getExtension(path);
    await analyzer.loadLanguage(ext);
    analyzer.extractClassMetadata(content, ext).forEach((type, name) => metadata.set(name, type));
  }

  const failedFiles: string[] = [];
  const classes = sorted.flatMap(({ path, content }) =>
    analyzer
      .analyze(content, getExtension(path), metadata, () => failedFiles.push(path))
      .map((cls) => ({ ...cls, filePath: path, fileContent: content })));

  return { classes: refineClasses(classes, metadata), failedFiles };
};

export const analyzeProject = async (analyzer: CodeAnalyzer, files: SourceFile[]): Promise<ClassInfo[]> =>
  (await analyzeSnapshot(analyzer, files)).classes;
