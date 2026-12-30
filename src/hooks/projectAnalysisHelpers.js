const LANGUAGE_FAMILIES = [['js', 'jsx', 'ts', 'tsx'], ['cpp', 'h', 'hpp'], ['java'], ['py'], ['cs']];

const getFamily = (filePath = '') => {
  const ext = filePath.split('.').pop().toLowerCase();
  return LANGUAGE_FAMILIES.findIndex((family) => family.includes(ext));
};

const getFolders = (filePath = '') => filePath.split('/').slice(0, -1);

const sharedFolderDepth = (a, b) => {
  const left = getFolders(a);
  const right = getFolders(b);
  let depth = 0;
  while (depth < left.length && depth < right.length && left[depth] === right[depth]) depth += 1;
  return depth;
};

/** 같은 이름의 다른 클래스와 구별되는 가장 짧은 경로를 찾는다. */
const shortestUniquePath = (filePath, paths) => {
  const parts = filePath.split('/');
  for (let size = 1; size < parts.length; size += 1) {
    const suffix = parts.slice(-size).join('/');
    const matches = paths.filter((path) => path === suffix || path.endsWith(`/${suffix}`));
    if (matches.length === 1) return suffix;
  }
  return filePath;
};

const groupByName = (classes) => {
  const groups = new Map();
  classes.forEach((cls) => {
    if (!groups.has(cls.name)) groups.set(cls.name, []);
    groups.get(cls.name).push(cls);
  });
  return groups;
};

/** 이름이 겹치는 클래스에만 파일 경로를 붙인 이름을 만든다. */
const createUniqueNames = (groups) => {
  const names = new Map();
  groups.forEach((group, name) => {
    if (group.length === 1) {
      names.set(group[0], name);
      return;
    }
    const paths = [...new Set(group.map((cls) => cls.filePath || ''))];
    group.forEach((cls) => {
      const path = cls.filePath || '';
      const sameFile = group.filter((other) => (other.filePath || '') === path);
      const order = sameFile.length > 1 ? ` #${sameFile.indexOf(cls) + 1}` : '';
      names.set(cls, `${name} (${shortestUniquePath(path, paths)}${order})`);
    });
  });
  return names;
};

/**
 * 이름만 적힌 참조가 어느 클래스를 뜻하는지 고른다.
 * 같은 언어, 같은 파일, 가까운 폴더 순으로 우선한다. import 구문은 해석하지 않는다.
 */
const pickTarget = (source, candidates) => {
  const score = (target) => [
    getFamily(target.filePath) === getFamily(source.filePath) ? 1 : 0,
    target.filePath === source.filePath ? 1 : 0,
    sharedFolderDepth(source.filePath, target.filePath),
  ];
  const compare = (a, b) => {
    const left = score(a);
    const right = score(b);
    const index = left.findIndex((value, i) => value !== right[i]);
    return index < 0 ? 0 : right[index] - left[index];
  };
  const others = candidates.filter((candidate) => candidate !== source);
  return others.sort(compare)[0];
};

/**
 * 커밋이 달라도 같은 클래스를 가리키는 ID. 화면에 보이는 이름은 같은 이름의 클래스가
 * 생기면 바뀌므로 비교에는 쓸 수 없다.
 */
const createIds = (classes) => {
  const counts = new Map();
  return new Map(classes.map((cls) => {
    const key = `${cls.filePath || ''}::${cls.scope || cls.name}`;
    const count = (counts.get(key) || 0) + 1;
    counts.set(key, count);
    return [cls, count > 1 ? `${key}#${count}` : key];
  }));
};

export const refineClasses = (classes, metadataMap) => {
  const named = classes.filter((cls) => cls.name !== 'Anonymous');
  const groups = groupByName(named);
  const names = createUniqueNames(groups);
  const ids = createIds(named);

  const resolve = (source, name) => {
    const target = pickTarget(source, groups.get(name) || []);
    return {
      name: target ? names.get(target) : name,
      type: target ? target.type : metadataMap.get(name),
    };
  };

  const result = named.map((cls) => {
    const parents = [];
    const interfaces = cls.implements.map((name) => resolve(cls, name).name);
    cls.parents.forEach((parentName) => {
      const parent = resolve(cls, parentName);
      (parent.type === 'interface' ? interfaces : parents).push(parent.name);
    });

    return {
      ...cls,
      id: ids.get(cls),
      name: names.get(cls),
      parents: [...new Set(parents)],
      implements: [...new Set(interfaces)],
      associations: cls.associations.map((a) => ({ ...a, target: resolve(cls, a.target).name })),
      children: [],
    };
  });

  const classMap = new Map(result.map((c) => [c.name, c]));
  result.forEach((cls) => {
    [...cls.parents, ...cls.implements].forEach((baseName) => {
      const baseClass = classMap.get(baseName);
      if (baseClass && !baseClass.children.includes(cls.name)) baseClass.children.push(cls.name);
    });
  });

  return result;
};
