const VISIBILITY_SYMBOLS = { private: '-', protected: '#', internal: '~' };
const vis = (visibility) => VISIBILITY_SYMBOLS[visibility] || '+';

const toMember = (member) => (typeof member === 'string' ? { name: member } : member);

/**
 * 클래스 이름을 다이어그램 문법에서 쓸 수 있는 식별자로 바꾼다.
 * 서로 다른 이름이 같은 식별자가 되면 번호를 붙인다.
 */
const createIdMap = (classes, unsafe = /[^\p{L}\p{N}_]/gu) => {
  const ids = new Map();
  const used = new Set();
  const getId = (name) => {
    if (!ids.has(name)) {
      const base = name.replace(unsafe, '_');
      let id = base;
      for (let n = 2; used.has(id); n += 1) id = `${base}_${n}`;
      used.add(id);
      ids.set(name, id);
    }
    return ids.get(name);
  };
  // 선언된 클래스가 원래 이름을 먼저 차지하도록 한다.
  classes.forEach((cls) => getId(cls.name));
  return getId;
};

const STEREOTYPES = { interface: 'interface', enum: 'enumeration', record: 'record' };

/* Mermaid */

// Mermaid 가 문법이나 서식으로 읽는 기호를 화면에 그대로 보이도록 바꾼다.
const mermaidText = (text = '') => {
  let result = text.replace(/[\r\n]+/g, ' ').replace(/\{/g, '｛').replace(/\}/g, '｝').trim();
  // 제네릭은 `List~Order~` 로 쓴다. 안쪽부터 바꾸며, 인자 사이의 쉼표는 전각 문자여야 깨지지 않는다.
  let previous;
  do {
    previous = result;
    result = result.replace(/(?<=[\p{L}\p{N}_])<([^<>=]+)>/gu, (_, inner) => `~${inner.replace(/,/g, '，')}~`);
  } while (result !== previous);
  // `__init__` 의 밑줄은 굵은 글씨 서식으로 읽힌다.
  return result.replace(/[_*]/g, '\\$&');
};
// 괄호가 있으면 메서드로 읽히므로 필드와 타입에서는 전각 괄호를 쓴다.
const mermaidType = (text) => mermaidText(text).replace(/\(/g, '（').replace(/\)/g, '）');
const mermaidLabel = (text = '') => text.replace(/[^\p{L}\p{N}_ ]/gu, '_');
const mermaidQuoted = (text) => text.replace(/["`]/g, "'");

// 색만으로 구분하지 않도록 이름에 기호를 붙인다. `+`, `-` 로 시작하면 Mermaid 가 목록으로 읽는다.
const MARKS = {
  added: { symbol: '[+]', style: 'fill:#d1fae5,stroke:#059669,color:#064e3b' },
  removed: { symbol: '[-]', style: 'fill:#fee2e2,stroke:#dc2626,color:#7f1d1d' },
  changed: { symbol: '[~]', style: 'fill:#fef3c7,stroke:#d97706,color:#78350f' },
};

/** `marks` 는 클래스 이름별 변경 상태(`added`, `removed`, `changed`)다. */
export const toMermaid = (classes, direction = 'TB', { marks = new Map() } = {}) => {
  if (!classes || classes.length === 0) return '';
  // `style` 문은 한글이 든 식별자를 읽지 못하므로, 표시가 있는 그림에서는 영문만 쓴다.
  const getId = createIdMap(classes, marks.size > 0 ? /[^A-Za-z0-9_]/g : undefined);
  const declared = new Set(classes.map((cls) => cls.name));
  const external = new Set();
  // 선언되지 않은 대상도 식별자가 이름과 다르면 라벨을 붙여 준다.
  const ref = (name) => {
    if (!declared.has(name) && getId(name) !== name) external.add(name);
    return getId(name);
  };
  // `__Meta__` 같은 이름은 밑줄이 서식으로 읽히므로, 이스케이프한 라벨을 붙인다.
  const head = (name) => {
    const mark = MARKS[marks.get(name)];
    if (!mark && getId(name) === name && !/__|^_.*_/.test(name)) return name;
    const label = mermaidQuoted(name).replace(/[_*]/g, '\\$&');
    return `${getId(name)}["${mark ? `${mark.symbol} ` : ''}${label}"]`;
  };

  let script = 'classDiagram\n';
  script += `    direction ${direction}\n`;

  classes.forEach((cls) => {
    const id = getId(cls.name);
    script += `    class ${head(cls.name)} {\n`;
    if (STEREOTYPES[cls.type]) script += `        <<${STEREOTYPES[cls.type]}>>\n`;
    cls.fields.map(toMember).forEach((f) => {
      const type = f.type ? ` : ${mermaidType(f.type)}` : '';
      script += `        ${vis(f.visibility)}${mermaidType(f.name)}${type}\n`;
    });
    cls.methods.map(toMember).forEach((m) => {
      // 반환형 앞의 ` : ` 는 Mermaid 가 붙인다.
      const type = m.type ? ` ${mermaidType(m.type)}` : '';
      script += `        ${vis(m.visibility)}${mermaidText(m.name)}()${type}\n`;
    });
    script += '    }\n';

    (cls.parents || []).filter(Boolean).forEach((p) => { script += `    ${ref(p)} <|-- ${id}\n`; });
    (cls.implements || []).filter(Boolean).forEach((i) => { script += `    ${ref(i)} <|.. ${id}\n`; });
    (cls.associations || []).filter((a) => a.target).forEach(({ target, label, relationType }) => {
      // 포함 관계는 *-- , 연관 관계는 --> 사용
      const symbol = relationType === 'composition' ? '*--' : '-->';
      const labelPart = label ? ` : ${mermaidLabel(label)}` : '';
      script += `    ${id} ${symbol} ${ref(target)}${labelPart}\n`;
    });
  });

  external.forEach((name) => { script += `    class ${head(name)}\n`; });
  classes.forEach((cls) => {
    const mark = MARKS[marks.get(cls.name)];
    if (mark) script += `    style ${getId(cls.name)} ${mark.style}\n`;
  });
  return script;
};

/* PlantUML */

// `__init__` 의 밑줄 두 개는 PlantUML 에서 밑줄 서식이므로 `~` 로 이스케이프한다.
const plantText = (text = '') => text.replace(/__/g, '~__').replace(/[\r\n]+/g, ' ');

export const toPlantUML = (classes) => {
  if (!classes || classes.length === 0) return '';
  const getId = createIdMap(classes);
  const declare = (name) => (getId(name) === name ? name : `"${name.replace(/"/g, "'")}" as ${getId(name)}`);
  const declared = new Set(classes.map((cls) => cls.name));
  const external = new Set();
  const ref = (name) => {
    if (!declared.has(name) && getId(name) !== name) external.add(name);
    return getId(name);
  };

  let script = '';
  classes.forEach((cls) => {
    const id = getId(cls.name);
    // PlantUML 의 record 키워드는 최신 버전에만 있어 표시로 남긴다.
    script += cls.type === 'record'
      ? `class ${declare(cls.name)} <<record>> {\n`
      : `${cls.type || 'class'} ${declare(cls.name)} {\n`;
    // 괄호가 있는 타입이 메서드로 읽히지 않도록 종류를 명시한다.
    cls.fields.map(toMember).forEach((f) => {
      const type = f.type ? ` : ${plantText(f.type)}` : '';
      script += `  {field} ${vis(f.visibility)}${plantText(f.name)}${type}\n`;
    });
    cls.methods.map(toMember).forEach((m) => {
      const type = m.type ? ` : ${plantText(m.type)}` : '';
      script += `  {method} ${vis(m.visibility)}${plantText(m.name)}()${type}\n`;
    });
    script += '}\n';

    (cls.parents || []).filter(Boolean).forEach((p) => { script += `${ref(p)} <|-- ${id}\n`; });
    (cls.implements || []).filter(Boolean).forEach((i) => { script += `${ref(i)} <|.. ${id}\n`; });
    (cls.associations || []).filter((a) => a.target).forEach(({ target, label, relationType }) => {
      const symbol = relationType === 'composition' ? '*--' : '-->';
      const labelPart = label ? ` : ${plantText(label)}` : '';
      script += `${id} ${symbol} ${ref(target)}${labelPart}\n`;
    });
  });
  // 별칭은 관계에서 쓰기 전에 선언해야 원래 이름이 표시된다.
  const externals = [...external].map((name) => `class ${declare(name)}\n`).join('');
  return `@startuml\n${externals}${script}@enduml`;
};

/* Graphviz DOT */

const dotString = (text = '') => text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[\r\n]+/g, ' ');
// record 모양의 라벨에서는 { } | < > 가 칸을 나누는 문법이다.
const dotRecord = (text = '') => dotString(text).replace(/[{}|<>]/g, '\\$&');
const dotId = (name) => `"${dotString(name)}"`;

export const toDOT = (classes) => {
  if (!classes || classes.length === 0) return '';

  let script = 'digraph G {\n  node [shape=record];\n';
  classes.forEach((cls) => {
    const fields = cls.fields.map(toMember).map((f) => {
      const type = f.type ? ` : ${f.type}` : '';
      return `${dotRecord(`${vis(f.visibility)}${f.name}${type}`)}\\l`;
    }).join('');
    const methods = cls.methods.map(toMember).map((m) => {
      const type = m.type ? ` : ${m.type}` : '';
      return `${dotRecord(`${vis(m.visibility)}${m.name}()${type}`)}\\l`;
    }).join('');

    const stereotype = STEREOTYPES[cls.type] ? `«${STEREOTYPES[cls.type]}»\\n` : '';
    script += `  ${dotId(cls.name)} [label="{${stereotype}${dotRecord(cls.name)}|${fields}|${methods}}"];\n`;

    // 화살표를 거꾸로 그려 부모(소유자)를 위에 두고, 기호는 부모(소유자) 쪽에 붙인다.
    (cls.parents || []).filter(Boolean).forEach((p) => {
      script += `  ${dotId(p)} -> ${dotId(cls.name)} [dir=back, arrowtail=empty];\n`;
    });
    (cls.implements || []).filter(Boolean).forEach((i) => {
      script += `  ${dotId(i)} -> ${dotId(cls.name)} [dir=back, arrowtail=empty, style=dashed];\n`;
    });
    (cls.associations || []).filter((a) => a.target).forEach(({ target, label, relationType }) => {
      const attributes = [
        ...(relationType === 'composition' ? ['dir=back', 'arrowtail=diamond'] : []),
        ...(label ? [`label="${dotString(label)}"`] : []),
      ];
      const suffix = attributes.length ? ` [${attributes.join(', ')}]` : '';
      script += `  ${dotId(cls.name)} -> ${dotId(target)}${suffix};\n`;
    });
  });
  script += '}';
  return script;
};
