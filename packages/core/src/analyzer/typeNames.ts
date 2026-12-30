import type { TreeSitterNodeLike } from './types.ts';

const LEAF_TYPES = ['type_identifier', 'identifier', 'string_content'];
const QUALIFIED_TYPES: Record<string, string> = {
  qualified_identifier: 'name', // C++  ns::Order
  nested_type_identifier: 'name', // TS  ns.Order
  qualified_name: 'name', // C#  Ns.Order
  member_expression: 'property', // JS/TS  extends ns.Order
  attribute: 'attribute', // Python  m.Order
};

const lastNamedChild = (node: TreeSitterNodeLike) => node.namedChildren[node.namedChildren.length - 1];

/** 타입 표현의 대표 이름만 읽는다. `ns.Base<T>` → `Base` */
export const getBaseName = (node: TreeSitterNodeLike): string => {
  if (LEAF_TYPES.includes(node.type)) return node.text;
  if (QUALIFIED_TYPES[node.type]) {
    const name = node.childForFieldName(QUALIFIED_TYPES[node.type]);
    return name ? getBaseName(name) : '';
  }
  if (node.type === 'scoped_type_identifier') return getBaseName(lastNamedChild(node));
  const head = node.childForFieldName('value') // Python  Generic[T]
    || node.childForFieldName('name')
    || node.namedChildren[0];
  return head ? getBaseName(head) : '';
};

/** 타입 표현에 등장하는 모든 이름을 읽는다. `Map<String, List<Order>>` → `Map, String, List, Order` */
export const getReferencedNames = (node: TreeSitterNodeLike | null | undefined): string[] => {
  if (!node) return [];
  if (LEAF_TYPES.includes(node.type)) return [node.text];
  if (QUALIFIED_TYPES[node.type]) {
    const name = node.childForFieldName(QUALIFIED_TYPES[node.type]);
    return getReferencedNames(name);
  }
  if (node.type === 'scoped_type_identifier') return getReferencedNames(lastNamedChild(node));
  return node.namedChildren.flatMap(getReferencedNames);
};
