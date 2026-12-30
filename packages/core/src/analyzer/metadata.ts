import type { Language, Parser } from 'web-tree-sitter';
import type { LanguageConfig } from '../languages.ts';
import type { TreeSitterNodeLike } from './types.ts';

export const extractClassMetadata = (
  parser: Parser | null,
  lang: Language | undefined,
  config: LanguageConfig,
  sourceCode: string
): Map<string, string> => {
  if (!parser || !lang || !sourceCode) return new Map();

  let tree: ReturnType<Parser['parse']> = null;
  try {
    parser.setLanguage(lang);
    tree = parser.parse(sourceCode);
    const metadata = new Map<string, string>();

    const collect = (node: TreeSitterNodeLike) => {
      if (config.classNodes.includes(node.type)) {
        const nameNode =
          node.childForFieldName('identifier') ||
          node.childForFieldName('name') ||
          (node.parent?.type === 'assignment_expression' ? node.parent.childForFieldName('left') : null);

        if (nameNode) {
          const name = nameNode.text.split('.').pop()?.replace(/[;{}]/g, '').trim() ?? '';
          const type = node.type.includes('interface') ? 'interface' : 'class';
          if (name) metadata.set(name, type);
        }
      }

      for (let i = 0; i < node.childCount; i++) collect(node.child(i));
    };

    if (tree == null) return new Map();
    collect(tree.rootNode);
    return metadata;
  } catch (err) {
    console.error('Error during extractClassMetadata:', err);
    return new Map();
  } finally {
    // WASM 메모리는 가비지 컬렉션 대상이 아니므로 직접 해제한다.
    tree?.delete();
  }
};
