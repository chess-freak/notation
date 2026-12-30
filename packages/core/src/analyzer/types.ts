import type { Language } from 'web-tree-sitter';

export interface MemberInfo {
  name: string;
  type: string;
  visibility: string;
  /** 메서드 파라미터의 타입. 타입을 적지 않은 언어는 빈 문자열이며, 개수는 유지한다. */
  params?: string[];
}

export interface AssociationInfo {
  target: string;
  label: string;
  relationType: 'composition' | 'association';
}

export interface ClassInfo {
  name: string;
  /** 여러 파일을 함께 분석할 때 붙는다. */
  id?: string;
  filePath?: string;
  type: 'class' | 'interface' | 'enum' | 'record';
  /** 바깥 클래스를 포함한 이름. 예: `Order.Builder` */
  scope: string;
  parents: string[];
  implements: string[];
  methods: MemberInfo[];
  fields: MemberInfo[];
  associations: AssociationInfo[];
  children: string[];
}

export interface TreeSitterNodeLike {
  type: string;
  text: string;
  childCount: number;
  hasError?: boolean;
  isError?: boolean;
  isMissing?: boolean;
  parent?: TreeSitterNodeLike | null;
  child(index: number): TreeSitterNodeLike;
  childForFieldName(name: string): TreeSitterNodeLike | null;
  children: TreeSitterNodeLike[];
  namedChildren: TreeSitterNodeLike[];
  childrenForFieldName(name: string): TreeSitterNodeLike[];
}

export type TreeSitterLanguageLike = Language;
