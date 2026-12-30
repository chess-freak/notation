import JSZip from 'jszip';
import { getExtension, isIgnoredPath, isSupportedPath, MAX_FILE_SIZE } from '@notation/core';

export interface ExtractedFile {
  content: string;
  ext: string;
}

export interface ExtractionResult {
  projectMap: Map<string, ExtractedFile>;
}

export interface ProgressInfo {
  current: number;
  total: number;
  fileName: string;
}

/** ZIP 에서 분석할 소스 파일을 꺼낸다. Git 저장소는 repository.ts 가 읽는다. */
export class ProjectExtractor {
  async fromZip(zipSource: File | Blob, onProgress?: (info: ProgressInfo) => void): Promise<ExtractionResult> {
    const zip = await JSZip.loadAsync(zipSource);
    const projectMap = new Map<string, ExtractedFile>();

    const validFiles = Object.entries(zip.files).filter(([path, zipEntry]) => {
      return !zipEntry.dir && !isIgnoredPath(path) && isSupportedPath(path);
    });

    const total = validFiles.length;
    for (let i = 0; i < total; i++) {
      const [path, zipEntry] = validFiles[i];
      const ext = getExtension(path);
      const content = await zipEntry.async('string');

      if (!content || content.length > MAX_FILE_SIZE) continue;

      projectMap.set(path, { content, ext });

      if (onProgress) onProgress({ current: i + 1, total, fileName: `분석 중: ${path.split('/').pop()}` });
    }

    return { projectMap };
  }
}
