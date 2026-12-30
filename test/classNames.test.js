import { describe, expect, it } from 'vitest';
import { refineClasses } from '../src/hooks/projectAnalysisHelpers';

const cls = (name, filePath, extra = {}) => ({
  name, filePath, type: 'class', parents: [], implements: [], fields: [], methods: [], associations: [], children: [], ...extra,
});
const refine = (classes) => refineClasses(classes, new Map());
const byName = (classes) => Object.fromEntries(classes.map((c) => [c.name, c]));

describe('같은 이름의 클래스', () => {
  it('모두 남기고 파일 경로로 구분한다', () => {
    const names = refine([
      cls('User', 'src/admin/User.ts'), cls('User', 'src/shop/User.ts'), cls('Order', 'src/shop/Order.ts'),
    ]).map((c) => c.name);
    expect(names).toEqual(['User (admin/User.ts)', 'User (shop/User.ts)', 'Order']);
  });

  it('한 파일 안에서 겹치면 번호를 붙인다', () => {
    const names = refine([cls('Node', 'a/T.java'), cls('Node', 'a/T.java')]).map((c) => c.name);
    expect(names).toEqual(['Node (T.java #1)', 'Node (T.java #2)']);
  });

  it('관계는 같은 파일, 가까운 폴더의 클래스에 연결한다', () => {
    const result = byName(refine([
      cls('User', 'src/admin/User.ts'),
      cls('User', 'src/shop/User.ts'),
      cls('Cart', 'src/shop/Cart.ts', {
        parents: ['User'],
        associations: [{ target: 'User', label: 'owner', relationType: 'composition' }],
      }),
    ]));
    expect(result.Cart.parents).toEqual(['User (shop/User.ts)']);
    expect(result.Cart.associations[0].target).toBe('User (shop/User.ts)');
    expect(result['User (shop/User.ts)'].children).toEqual(['Cart']);
    expect(result['User (admin/User.ts)'].children).toEqual([]);
  });

  it('같은 이름을 상속하면 다른 파일의 클래스를 가리킨다', () => {
    const result = byName(refine([
      cls('User', 'base/user.py'), cls('User', 'app/user.py', { parents: ['User'] }),
    ]));
    expect(result['User (app/user.py)'].parents).toEqual(['User (base/user.py)']);
  });

  it('연결한 대상이 인터페이스면 구현으로 옮긴다', () => {
    const result = byName(refine([
      cls('Store', 'a/Store.ts', { type: 'interface' }),
      cls('Store', 'b/Store.ts'),
      cls('Memory', 'a/Memory.ts', { parents: ['Store'] }),
    ]));
    expect(result.Memory.parents).toEqual([]);
    expect(result.Memory.implements).toEqual(['Store (a/Store.ts)']);
  });
});

describe('클래스 ID', () => {
  const ids = (classes) => refine(classes).map((c) => c.id);

  it('같은 이름의 클래스가 생겨도 바뀌지 않는다', () => {
    const before = refine([cls('User', 'src/admin/User.ts')]);
    const after = refine([cls('User', 'src/admin/User.ts'), cls('User', 'src/shop/User.ts')]);
    expect(after[0].name).not.toBe(before[0].name);
    expect(after[0].id).toBe(before[0].id);
  });

  it('중첩 클래스는 바깥 이름으로, 그래도 겹치면 번호로 구분한다', () => {
    expect(ids([
      cls('Builder', 'a/T.java', { scope: 'Order.Builder' }),
      cls('Builder', 'a/T.java', { scope: 'User.Builder' }),
      cls('Node', 'a/T.java'),
      cls('Node', 'a/T.java'),
    ])).toEqual(['a/T.java::Order.Builder', 'a/T.java::User.Builder', 'a/T.java::Node', 'a/T.java::Node#2']);
  });
});
