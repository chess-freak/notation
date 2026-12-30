import type { Language, Parser } from 'web-tree-sitter';
import type { LanguageConfig } from '../languages.ts';
import type { ClassInfo, TreeSitterNodeLike } from './types.ts';
import { extractClassMetadata } from './metadata.ts';
import { getBaseName } from './typeNames.ts';
import { collectMembers } from './members.ts';

const addAssociation = (
  classInfo: ClassInfo,
  effectiveMetadata: Map<string, string>,
  targetClass: string,
  label: string,
  relationType: 'composition' | 'association'
) => {
  if (!targetClass || targetClass === classInfo.name) return;
  if (!effectiveMetadata.has(targetClass)) return;
  if (!classInfo.associations.some(a => a.target === targetClass && a.label === label)) {
    classInfo.associations.push({ target: targetClass, label, relationType });
  }
};

const CLASS_KINDS: Record<string, ClassInfo['type']> = {
  interface_declaration: 'interface',
  enum_declaration: 'enum',
  record_declaration: 'record',
};

/**
 * 구조를 잘못 읽었을 수 있는 문법 오류가 있는지 본다. JSX 안의 오류는 제외한다.
 * 문법이 `<h4>A & B</h4>` 같은 올바른 글자를 오류로 읽으며, 화면 내용은 클래스 구조와 관계없다.
 */
const hasStructuralError = (node: TreeSitterNodeLike): boolean => {
  if (!node.hasError || node.type === 'jsx_element' || node.type === 'jsx_fragment') return false;
  return Boolean(node.isError || node.isMissing) || node.children.some(hasStructuralError);
};

const getAssignmentFieldInfo = (node: TreeSitterNodeLike) => {
  if (node.type !== 'assignment_expression') return null;
  const leftNode = node.childForFieldName('left');
  const rightNode = node.childForFieldName('right');
  const leftText = leftNode?.text?.trim() ?? '';
  if (!leftText.startsWith('this.')) return null;

  const fieldName = leftText.replace(/^this\./, '').replace(/[;]/g, '').trim();
  const rightText = rightNode?.text?.trim() ?? '';
  const constructorNode = rightNode?.childForFieldName('constructor');
  const targetClass = constructorNode ? getBaseName(constructorNode) : '';

  return {
    fieldName,
    targetClass,
    isNewExpression: rightNode?.type === 'new_expression' || rightText.startsWith('new '),
  };
};

const walkForAssignmentFields = (
  node: TreeSitterNodeLike,
  classInfo: ClassInfo,
  effectiveMetadata: Map<string, string>
) => {
  const visit = (n: TreeSitterNodeLike) => {
    const info = getAssignmentFieldInfo(n);
    if (info && info.isNewExpression) {
      if (!classInfo.fields.some(f => f.name === info.fieldName)) {
        classInfo.fields.push({
          name: info.fieldName,
          type: info.targetClass,
          visibility: 'private'
        });
      }
      addAssociation(classInfo, effectiveMetadata, info.targetClass, info.fieldName, 'composition');
    }
    for (let i = 0; i < n.childCount; i++) visit(n.child(i));
  };
  visit(node);
};

/** 상속·구현 절에 나열된 타입의 이름을 읽는다. */
const getClauseNames = (clause: TreeSitterNodeLike): string[] =>
  clause.namedChildren
    .filter((c) => !['type_arguments', 'access_specifier', 'keyword_argument', 'comment'].includes(c.type))
    .flatMap((c) => (c.type === 'type_list' ? getClauseNames(c) : [getBaseName(c)]))
    .filter(Boolean);

export const analyzeSourceCode = (
  parser: Parser | null,
  lang: Language | undefined,
  config: LanguageConfig,
  sourceCode: string,
  ext: string = 'js',
  projectClassMetadata: Map<string, string> = new Map(),
  /** 파일을 온전히 읽지 못했을 때 부른다. 읽은 만큼의 결과는 그대로 돌려준다. */
  onFailure?: () => void
): ClassInfo[] => {
  if (!sourceCode) return [];
  if (!parser || !lang) {
    onFailure?.();
    return [];
  }

  let tree: ReturnType<Parser['parse']> = null;
  try {
    parser.setLanguage(lang);
    tree = parser.parse(sourceCode);
    const classes: ClassInfo[] = [];
    const effectiveMetadata = projectClassMetadata.size > 0 ? projectClassMetadata : extractClassMetadata(parser, lang, config, sourceCode);

    const traverse = (node: TreeSitterNodeLike, outer = '') => {
      let scope = outer;
      if (config.classNodes.includes(node.type)) {
        let nameNode = node.childForFieldName('identifier') || node.childForFieldName('name');
        if (!nameNode) {
          const p = node.parent;
          if (p?.type === 'assignment_expression') nameNode = p.childForFieldName('left');
          else if (p?.type === 'variable_declarator') nameNode = p.childForFieldName('name') || p.childForFieldName('id');
        }
        if (!nameNode) return;

        let body = node.childForFieldName('body');
        if (!body) {
          for (let i = 0; i < node.childCount; i++) {
            const c = node.child(i);
            if (['class_body', 'interface_body', 'block', 'declaration_list'].includes(c.type)) { body = c; break; }
          }
        }

        if (!body && node.type.endsWith('_specifier')) return;

        const name = nameNode.text.split('.').pop()!.replace(/[<>[\];{}]/g, '').trim();
        scope = outer ? `${outer}.${name}` : name;
        const classInfo: ClassInfo = {
          name,
          scope,
          type: CLASS_KINDS[node.type] ?? 'class',
          parents: [],
          implements: [],
          methods: [],
          fields: [],
          associations: [],
          children: []
        };

        // TypeScript 는 extends / implements 절이 class_heritage 안에 한 번 더 감싸여 있다.
        const clauses = node.namedChildren.flatMap((child) =>
          child.type === 'class_heritage' && !config.extendsNodes?.includes(child.type) ? child.namedChildren : [child]
        );

        for (const child of clauses) {
          if (config.extendsNodes?.includes(child.type)) {
            getClauseNames(child).forEach((id, index) => {
              const metaType = effectiveMetadata.get(id);
              if (metaType === 'interface') {
                if (!classInfo.implements.includes(id)) classInfo.implements.push(id);
              } else if (metaType === 'class') {
                if (!classInfo.parents.includes(id)) classInfo.parents.push(id);
              } else {
                if (classInfo.type === 'interface') {
                  if (!classInfo.implements.includes(id)) classInfo.implements.push(id);
                } else if (ext === 'cs') {
                  if (index === 0) {
                    if (!classInfo.parents.includes(id)) classInfo.parents.push(id);
                  } else if (!classInfo.implements.includes(id)) {
                    classInfo.implements.push(id);
                  }
                } else if (!classInfo.parents.includes(id)) {
                  classInfo.parents.push(id);
                }
              }
            });
          } else if (config.implementsNodes?.includes(child.type)) {
            classInfo.implements = Array.from(new Set([...classInfo.implements, ...getClauseNames(child)]));
          }
        }

        if (body) {
          const members = collectMembers(node, body, ext, config.methodNodes, config.fieldNodes);
          classInfo.methods = members.methods;

          for (const { targets, ...field } of members.fields) {
            classInfo.fields.push(field);
            targets.forEach((target) => addAssociation(classInfo, effectiveMetadata, target, field.name, 'composition'));
          }
          for (const { label, targets } of members.parameters) {
            targets.forEach((target) => addAssociation(classInfo, effectiveMetadata, target, label, 'association'));
          }
          if (['js', 'jsx', 'ts', 'tsx'].includes(ext)) {
            body.namedChildren
              .filter((child) => config.methodNodes.includes(child.type))
              .forEach((child) => walkForAssignmentFields(child, classInfo, effectiveMetadata));
          }
        }

        classes.push(classInfo);
      }

      for (let i = 0; i < node.childCount; i++) traverse(node.child(i), scope);
    };

    if (tree == null) {
      onFailure?.();
      return [];
    }
    if (hasStructuralError(tree.rootNode)) onFailure?.();
    traverse(tree.rootNode);
    return classes;
  } catch (err) {
    onFailure?.();
    console.error(`Analysis aborted for a file with extension .${ext}:`, err);
    return [];
  } finally {
    // WASM 메모리는 가비지 컬렉션 대상이 아니므로 직접 해제한다.
    tree?.delete();
  }
};
