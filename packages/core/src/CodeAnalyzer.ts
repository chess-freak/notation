import { Language, Parser } from 'web-tree-sitter';
import { LANGUAGE_CONFIG, type LanguageConfig } from './languages.ts';
import type { ClassInfo, MemberInfo, AssociationInfo } from './analyzer/types.ts';
import { extractClassMetadata } from './analyzer/metadata.ts';
import { analyzeSourceCode } from './analyzer/analyze.ts';

export type { ClassInfo, MemberInfo, AssociationInfo };

export interface CodeAnalyzerOptions {
  /** WASM 파일 이름을 실행 환경에서 읽을 수 있는 URL 이나 파일 경로로 바꾼다. */
  locateWasm: (fileName: string) => string;
}

export class CodeAnalyzer {
  private parser: Parser | null = null;
  private loadedLanguages: Map<string, Language> = new Map();
  private locateWasm: CodeAnalyzerOptions['locateWasm'];

  constructor({ locateWasm }: CodeAnalyzerOptions) {
    this.locateWasm = locateWasm;
  }

  async init(): Promise<void> {
    try {
      await Parser.init({
        locateFile: (scriptName: string) =>
          this.locateWasm(scriptName === 'tree-sitter.wasm' ? 'web-tree-sitter.wasm' : scriptName),
      });

      this.parser = new Parser();
    } catch (err) {
      console.error('Tree-sitter initialization failed:', err);
      throw err;
    }
  }

  async loadLanguage(ext: string): Promise<LanguageConfig | undefined> {
    const config = LANGUAGE_CONFIG[ext] || LANGUAGE_CONFIG.js;
    if (this.loadedLanguages.has(config.name)) return config;

    try {
      const Lang = await Language.load(this.locateWasm(`tree-sitter-${config.wasm}.wasm`));
      this.loadedLanguages.set(config.name, Lang);
      return config;
    } catch (err) {
      console.error(`Failed to load WASM for ${config.name}:`, err);
      return LANGUAGE_CONFIG.js;
    }
  }

  extractClassMetadata(sourceCode: string, ext: string = 'js'): Map<string, string> {
    const config = LANGUAGE_CONFIG[ext] || LANGUAGE_CONFIG.js;
    const lang = this.loadedLanguages.get(config.name);
    return extractClassMetadata(this.parser, lang, config, sourceCode);
  }

  analyze(
    sourceCode: string,
    ext: string = 'js',
    projectClassMetadata: Map<string, string> = new Map(),
    onFailure?: () => void,
  ): ClassInfo[] {
    const config = LANGUAGE_CONFIG[ext] || LANGUAGE_CONFIG.js;
    const lang = this.loadedLanguages.get(config.name);
    return analyzeSourceCode(this.parser, lang, config, sourceCode, ext, projectClassMetadata, onFailure);
  }
}
