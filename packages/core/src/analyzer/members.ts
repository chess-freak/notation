import type { MemberInfo, TreeSitterNodeLike } from './types.ts';
import { getBaseName, getReferencedNames } from './typeNames.ts';

export interface ParameterRef {
  label: string;
  targets: string[];
}

export interface FieldMember extends MemberInfo {
  /** 이 필드가 가리킬 수 있는 타입 이름 */
  targets: string[];
}

export interface Members {
  fields: FieldMember[];
  methods: MemberInfo[];
  parameters: ParameterRef[];
}

const ACCESS = ['public', 'private', 'protected', 'internal'];

/** `: Foo` 처럼 콜론을 포함하는 타입 노드는 안쪽만 사용한다. */
const unwrapType = (node: TreeSitterNodeLike | null) =>
  node?.type === 'type_annotation' ? node.namedChildren[0] : node;

const typeText = (node: TreeSitterNodeLike | null | undefined) => node?.text.trim() ?? '';

/** 줄바꿈이나 띄어쓰기만 바뀐 것은 같은 타입으로 본다. */
const signatureType = (node: TreeSitterNodeLike | null | undefined) => node?.text.replace(/\s+/g, '') ?? '';

const parameterNodes = (method: TreeSitterNodeLike) =>
  (method.childForFieldName('parameters')?.namedChildren ?? []).filter((c) => c.type !== 'comment');

const newExpressionTarget = (value: TreeSitterNodeLike | null): string => {
  if (value?.type !== 'new_expression') return '';
  const ctor = value.childForFieldName('constructor');
  return ctor ? getBaseName(ctor) : '';
};

const readModifier = (node: TreeSitterNodeLike): string | null => {
  const modifiers = node.children.flatMap((child) => (child.type === 'modifiers' ? child.children : [child]));
  return modifiers.find((child) => ACCESS.includes(child.text))?.text ?? null;
};

const createMembers = (): Members => ({ fields: [], methods: [], parameters: [] });

const addParameter = (members: Members, name: TreeSitterNodeLike | null | undefined, type: TreeSitterNodeLike | null | undefined) => {
  members.parameters.push({ label: name?.text ?? '', targets: getReferencedNames(type) });
};

/* JavaScript / TypeScript */

const scriptVisibility = (node: TreeSitterNodeLike, name: string) =>
  name.startsWith('#') ? 'private' : readModifier(node) ?? 'public';

const collectScriptParameters = (members: Members, method: TreeSitterNodeLike) => {
  const types: string[] = [];
  for (const param of parameterNodes(method)) {
    let name = param.childForFieldName('pattern');
    if (name?.type === 'rest_pattern') name = name.namedChildren[0];
    const type = unwrapType(param.childForFieldName('type'));
    addParameter(members, name, type);
    types.push(signatureType(type));

    // TypeScript 생성자의 `private repo: Repo` 는 필드이기도 하다.
    const isProperty = param.children.some((c) => c.type === 'accessibility_modifier' || c.type === 'readonly');
    if (name && isProperty) {
      members.fields.push({
        name: name.text,
        type: typeText(type),
        visibility: scriptVisibility(param, name.text),
        targets: getReferencedNames(type),
      });
    }
  }
  return types;
};

const collectScriptMember = (members: Members, node: TreeSitterNodeLike, methodNodes: string[], fieldNodes: string[]) => {
  const nameNode = node.childForFieldName('name') || node.childForFieldName('property');
  if (!nameNode) return;
  const name = nameNode.text;

  if (methodNodes.includes(node.type)) {
    members.methods.push({
      name,
      type: typeText(unwrapType(node.childForFieldName('return_type'))),
      visibility: scriptVisibility(node, name),
      params: collectScriptParameters(members, node),
    });
  } else if (fieldNodes.includes(node.type)) {
    const type = unwrapType(node.childForFieldName('type'));
    const created = newExpressionTarget(node.childForFieldName('value'));
    members.fields.push({
      name,
      type: typeText(type) || created,
      visibility: scriptVisibility(node, name),
      targets: type ? getReferencedNames(type) : [created],
    });
  }
};

/* Java */

const collectJavaMember = (members: Members, node: TreeSitterNodeLike, inInterface: boolean, methodNodes: string[], fieldNodes: string[]) => {
  const visibility = readModifier(node) ?? (inInterface ? 'public' : 'private');

  if (methodNodes.includes(node.type)) {
    const name = node.childForFieldName('name');
    if (!name) return;
    const params: string[] = [];
    members.methods.push({ name: name.text, type: typeText(node.childForFieldName('type')), visibility, params });
    for (const param of parameterNodes(node)) {
      if (param.type === 'spread_parameter') {
        const declarator = param.namedChildren.find((c) => c.type === 'variable_declarator');
        const type = param.namedChildren.find((c) => c.type !== 'variable_declarator' && c.type !== 'modifiers');
        addParameter(members, declarator?.childForFieldName('name'), type);
        params.push(`${signatureType(type)}...`);
      } else {
        addParameter(members, param.childForFieldName('name'), param.childForFieldName('type'));
        params.push(signatureType(param.childForFieldName('type')));
      }
    }
  } else if (fieldNodes.includes(node.type)) {
    const type = node.childForFieldName('type');
    for (const declarator of node.namedChildren.filter((c) => c.type === 'variable_declarator')) {
      const name = declarator.childForFieldName('name');
      if (name) members.fields.push({ name: name.text, type: typeText(type), visibility, targets: getReferencedNames(type) });
    }
  }
};

/* C# */

const collectCsharpParameters = (members: Members, method: TreeSitterNodeLike) => {
  let looseType: TreeSitterNodeLike | null = null;
  const types: string[] = [];
  for (const child of parameterNodes(method)) {
    if (child.type === 'parameter') {
      addParameter(members, child.childForFieldName('name'), child.childForFieldName('type'));
      types.push(signatureType(child.childForFieldName('type')));
    } else if (child.type === 'identifier' && looseType) {
      // `params Item[] items` 는 parameter 노드 없이 타입과 이름이 나열된다.
      addParameter(members, child, looseType);
      types.push(signatureType(looseType));
      looseType = null;
    } else {
      looseType = child;
    }
  }
  return types;
};

const collectCsharpMember = (members: Members, node: TreeSitterNodeLike, inInterface: boolean, methodNodes: string[], fieldNodes: string[]) => {
  const visibility = readModifier(node) ?? (inInterface || node.type === 'enum_member_declaration' ? 'public' : 'private');

  if (methodNodes.includes(node.type)) {
    const name = node.childForFieldName('name');
    if (!name) return;
    members.methods.push({
      name: name.text,
      type: typeText(node.childForFieldName('returns')),
      visibility,
      params: collectCsharpParameters(members, node),
    });
  } else if (fieldNodes.includes(node.type)) {
    const declaration = node.namedChildren.find((c) => c.type === 'variable_declaration');
    const owner = declaration ?? node;
    const type = owner.childForFieldName('type');
    const named = declaration ? declaration.namedChildren.filter((c) => c.type === 'variable_declarator') : [node];
    for (const item of named) {
      const name = item.childForFieldName('name');
      if (name) members.fields.push({ name: name.text, type: typeText(type), visibility, targets: getReferencedNames(type) });
    }
  }
};

/* C++ */

const findFunctionDeclarator = (node: TreeSitterNodeLike): TreeSitterNodeLike | null => {
  if (node.type === 'function_declarator') {
    // `void (*callback)(int)` 는 메서드가 아니라 함수 포인터 필드다.
    return node.childForFieldName('declarator')?.type === 'parenthesized_declarator' ? null : node;
  }
  if (node.type === 'operator_cast') return node;
  if (node.type === 'pointer_declarator' || node.type === 'reference_declarator') {
    for (const child of node.namedChildren) {
      const found = findFunctionDeclarator(child);
      if (found) return found;
    }
  }
  return null;
};

const findCppName = (node: TreeSitterNodeLike): string => {
  if (['field_identifier', 'identifier', 'operator_name', 'destructor_name'].includes(node.type)) return node.text;
  for (const child of node.namedChildren) {
    if (child.type === 'parameter_list') continue;
    const found = findCppName(child);
    if (found) return found;
  }
  return '';
};

const collectCppDeclaration = (members: Members, node: TreeSitterNodeLike, visibility: string) => {
  const typeNode = node.childForFieldName('type');
  // `class Inner { ... } inner;` 는 본문 전체 대신 이름만 타입으로 쓴다.
  const type = typeNode?.childForFieldName('body') ? typeNode.childForFieldName('name') : typeNode;

  for (const declarator of node.childrenForFieldName('declarator')) {
    const fn = findFunctionDeclarator(declarator);
    if (fn) {
      const name = fn.type === 'operator_cast' ? fn.text.split('(')[0].trim() : findCppName(fn);
      const params: string[] = [];
      members.methods.push({ name, type: typeText(type), visibility, params });
      for (const param of parameterNodes(fn)) {
        const paramName = param.childForFieldName('declarator');
        // `int*` 의 `*` 는 이름 쪽에 붙어 있으므로 이름만 빼고 타입에 더한다.
        const suffix = paramName ? signatureType(paramName).replace(findCppName(paramName), '') : '';
        params.push(`${signatureType(param.childForFieldName('type'))}${suffix}`);
        members.parameters.push({
          label: paramName ? findCppName(paramName) : '',
          targets: getReferencedNames(param.childForFieldName('type')),
        });
      }
    } else if (node.type === 'field_declaration') {
      const name = findCppName(declarator);
      if (name) members.fields.push({ name, type: typeText(type), visibility, targets: getReferencedNames(type) });
    }
  }
};

const collectCppBody = (members: Members, body: TreeSitterNodeLike, defaultVisibility: string) => {
  let visibility = defaultVisibility;
  const visit = (node: TreeSitterNodeLike) => {
    if (node.type === 'access_specifier') {
      visibility = node.text;
    } else if (['field_declaration', 'declaration', 'function_definition'].includes(node.type)) {
      collectCppDeclaration(members, node, visibility);
    } else if (node.type === 'template_declaration' || node.type.startsWith('preproc_')) {
      node.namedChildren.forEach(visit);
    }
  };
  body.namedChildren.forEach(visit);
};

/* Python */

const pythonVisibility = (name: string) => {
  if (name.startsWith('__') && name.endsWith('__')) return 'public';
  if (name.startsWith('__')) return 'private';
  if (name.startsWith('_')) return 'protected';
  return 'public';
};

const addPythonField = (members: Members, name: string, type: string, targets: string[]) => {
  const existing = members.fields.find((f) => f.name === name);
  if (!existing) {
    members.fields.push({ name, type, visibility: pythonVisibility(name), targets });
  } else if (!existing.type && type) {
    existing.type = type;
    existing.targets = targets;
  }
};

const getPythonParameter = (param: TreeSitterNodeLike) => {
  let name = param.type === 'identifier' ? param : param.childForFieldName('name') || param.namedChildren[0];
  if (name?.type.endsWith('splat_pattern')) name = name.namedChildren[0];
  return { name: name?.text ?? '', type: param.childForFieldName('type') };
};

/** 메서드 안의 `self.x = ...` 를 필드로 수집한다. */
const collectSelfFields = (members: Members, method: TreeSitterNodeLike) => {
  const parameterTypes = new Map(
    (method.childForFieldName('parameters')?.namedChildren ?? [])
      .map(getPythonParameter)
      .map((p) => [p.name, p.type]),
  );

  const visit = (node: TreeSitterNodeLike) => {
    if (node.type === 'class_definition') return;
    const left = node.type === 'assignment' ? node.childForFieldName('left') : null;
    if (left?.type === 'attribute' && left.childForFieldName('object')?.text === 'self') {
      const name = left.childForFieldName('attribute')!.text;
      const right = node.childForFieldName('right');
      const annotation = node.childForFieldName('type') || (right?.type === 'identifier' ? parameterTypes.get(right.text) : null);
      const called = right?.type === 'call' ? right.childForFieldName('function') : null;
      // 대문자로 시작하는 호출만 객체 생성으로 본다.
      const created = called && /^[A-Z]/.test(getBaseName(called)) ? getBaseName(called) : '';
      addPythonField(members, name, typeText(annotation) || created, annotation ? getReferencedNames(annotation) : [created]);
    }
    node.namedChildren.forEach(visit);
  };
  visit(method);
};

const collectPythonBody = (members: Members, body: TreeSitterNodeLike) => {
  const methods: TreeSitterNodeLike[] = [];

  for (const statement of body.namedChildren) {
    if (statement.type === 'expression_statement') {
      for (const assignment of statement.namedChildren.filter((c) => c.type === 'assignment')) {
        const left = assignment.childForFieldName('left');
        const type = assignment.childForFieldName('type');
        if (left?.type === 'identifier') addPythonField(members, left.text, typeText(type), getReferencedNames(type));
      }
      continue;
    }

    const isDecorated = statement.type === 'decorated_definition';
    const method = isDecorated ? statement.childForFieldName('definition') : statement;
    if (method?.type !== 'function_definition') continue;
    methods.push(method);

    const name = method.childForFieldName('name')!.text;
    const isAccessor = isDecorated && statement.namedChildren.some((c) => c.type === 'decorator' && /\.(setter|deleter)$/.test(c.text));
    if (!isAccessor) {
      const params = parameterNodes(method).map((param) => signatureType(getPythonParameter(param).type));
      members.methods.push({ name, type: typeText(method.childForFieldName('return_type')), visibility: pythonVisibility(name), params });
    }
    for (const param of parameterNodes(method)) {
      const { name: label, type } = getPythonParameter(param);
      members.parameters.push({ label, targets: getReferencedNames(type) });
    }
  }

  // 클래스 본문의 선언이 우선하도록 마지막에 처리한다.
  methods.forEach((method) => collectSelfFields(members, method));
};

const addConstant = (members: Members, name: TreeSitterNodeLike | null | undefined) => {
  if (name) members.fields.push({ name: name.text, type: '', visibility: 'public', targets: [] });
};

/** TypeScript enum 의 항목은 값을 지정하면 `enum_assignment` 로 감싸인다. */
const collectScriptEnum = (members: Members, body: TreeSitterNodeLike) => {
  body.namedChildren
    .filter((child) => child.type !== 'comment')
    .forEach((child) => addConstant(members, child.type === 'enum_assignment' ? child.childForFieldName('name') : child));
};

/** `record Point(int x)` 의 구성 요소는 필드다. */
const collectRecordComponents = (members: Members, record: TreeSitterNodeLike) => {
  for (const param of parameterNodes(record)) {
    const name = param.childForFieldName('name');
    const type = param.childForFieldName('type');
    if (name) members.fields.push({ name: name.text, type: typeText(type), visibility: 'private', targets: getReferencedNames(type) });
  }
};

export const collectMembers = (
  classNode: TreeSitterNodeLike,
  body: TreeSitterNodeLike,
  ext: string,
  methodNodes: string[],
  fieldNodes: string[],
): Members => {
  const members = createMembers();
  const inInterface = classNode.type === 'interface_declaration';

  if (ext === 'py') {
    collectPythonBody(members, body);
  } else if (['cpp', 'h', 'hpp'].includes(ext)) {
    collectCppBody(members, body, classNode.type === 'struct_specifier' ? 'public' : 'private');
  } else if (ext === 'java') {
    if (classNode.type === 'record_declaration') collectRecordComponents(members, classNode);
    // enum 은 항목 뒤의 필드와 메서드가 `enum_body_declarations` 안에 있다.
    body.namedChildren
      .flatMap((c) => (c.type === 'enum_body_declarations' ? c.namedChildren : [c]))
      .forEach((c) => {
        if (c.type === 'enum_constant') addConstant(members, c.childForFieldName('name'));
        else collectJavaMember(members, c, inInterface, methodNodes, fieldNodes);
      });
  } else if (ext === 'cs') {
    body.namedChildren.forEach((c) => collectCsharpMember(members, c, inInterface, methodNodes, fieldNodes));
  } else if (classNode.type === 'enum_declaration') {
    collectScriptEnum(members, body);
  } else {
    body.namedChildren.forEach((c) => collectScriptMember(members, c, methodNodes, fieldNodes));
  }

  return members;
};
