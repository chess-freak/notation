import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Language, Parser } from 'web-tree-sitter';
import { LANGUAGE_CONFIG } from '../packages/core/src/languages';
import { analyzeSourceCode } from '../packages/core/src/analyzer/analyze';
import { extractClassMetadata } from '../packages/core/src/analyzer/metadata';

const publicFile = (name) => fileURLToPath(new URL(`../public/${name}`, import.meta.url));
const languages = new Map();
let parser;

beforeAll(async () => {
  await Parser.init({ locateFile: () => publicFile('web-tree-sitter.wasm') });
  parser = new Parser();
  for (const { wasm } of Object.values(LANGUAGE_CONFIG)) {
    const file = publicFile(`tree-sitter-${wasm}.wasm`);
    if (!languages.has(wasm) && existsSync(file)) languages.set(wasm, await Language.load(file));
  }
});

const analyze = (ext, code) => {
  const config = LANGUAGE_CONFIG[ext];
  const lang = languages.get(config.wasm);
  const metadata = extractClassMetadata(parser, lang, config, code);
  const classes = analyzeSourceCode(parser, lang, config, code, ext, metadata);
  return Object.fromEntries(classes.map((c) => [c.name, c]));
};

// 비교하기 쉽게 한 줄 문자열로 바꾼다.
const members = (list) => list.map((m) => `${m.visibility} ${m.name}${m.type ? `: ${m.type}` : ''}`);
const links = (cls) => cls.associations.map((a) => `${a.relationType} ${a.target} ${a.label}`).sort();

it('모든 확장자의 wasm 파일이 있다', () => {
  const missing = Object.entries(LANGUAGE_CONFIG)
    .filter(([, { wasm }]) => !existsSync(publicFile(`tree-sitter-${wasm}.wasm`)))
    .map(([ext]) => ext);
  expect(missing).toEqual([]);
});

describe.each(['js', 'jsx'])('%s', (ext) => {
  const code = `
    class Base {} class Repo {} class Foo {}
    class A extends Base {
      count = 0;
      #secret;
      static foo = new Foo();
      constructor() { super(); this.repo = new Repo(); }
      run() {}
    }`;

  it('상속, 필드, 메서드, 관계', () => {
    const { A } = analyze(ext, code);
    expect(A.parents).toEqual(['Base']);
    expect(members(A.fields)).toEqual(['public count', 'private #secret', 'public foo: Foo', 'private repo: Repo']);
    expect(members(A.methods)).toEqual(['public constructor', 'public run']);
    expect(links(A)).toEqual(['composition Foo foo', 'composition Repo repo']);
  });
});

describe.each(['ts', 'tsx'])('%s', (ext) => {
  const code = `
    class Base<T> {} interface I {} interface J {} class Order {} class Item {} class Repo {}
    abstract class A extends Base<Order> implements I, J {
      private o?: Order;
      items: Item[] = [];
      byId: Map<string, Order>;
      #secret: string;
      constructor(private readonly repo: Repo, size: number) { super(); }
      abstract find(id: string): Order;
      protected save(order: Order): void {}
    }
    interface K extends I, J { item: Item; get(o: Order): void }`;

  it('상속과 구현', () => {
    const { A, K } = analyze(ext, code);
    expect(A.parents).toEqual(['Base']);
    expect(A.implements).toEqual(['I', 'J']);
    expect(K.implements).toEqual(['I', 'J']);
  });

  it('필드와 메서드', () => {
    const { A, K } = analyze(ext, code);
    expect(members(A.fields)).toEqual([
      'private o: Order', 'public items: Item[]', 'public byId: Map<string, Order>',
      'private #secret: string', 'private repo: Repo',
    ]);
    expect(members(A.methods)).toEqual(['public constructor', 'public find: Order', 'protected save: void']);
    expect(members(K.fields)).toEqual(['public item: Item']);
    expect(members(K.methods)).toEqual(['public get: void']);
  });

  it('필드와 매개변수의 관계', () => {
    const { A } = analyze(ext, code);
    expect(links(A)).toEqual([
      // 생성자 매개변수 속성 repo 는 필드 관계 하나로만 남는다.
      'association Order order',
      'composition Item items', 'composition Order byId', 'composition Order o', 'composition Repo repo',
    ]);
  });
});

describe('tsx 문법', () => {
  it('JSX를 포함한 클래스', () => {
    const { View } = analyze('tsx', `class View { render() { return <div className="a">hi</div>; } }`);
    expect(members(View.methods)).toEqual(['public render']);
  });
});

describe('java', () => {
  const code = `
    class Base<T> {} interface I {} interface J<T> {} class Order {} class Item {}
    public class A extends Base<Order> implements I, J<Item> {
      public static int count, total;
      @Autowired public Order order;
      @Autowired private List<Item> items;
      Map<String, List<Order>> history;
      public A(Order first) {}
      public static List<Item> find(final Order... orders) { return null; }
      @Override protected void save(List<Item> batch) {}
    }
    interface K extends I { int LIMIT = 1; void run(); }`;

  it('상속과 구현', () => {
    const { A, K } = analyze('java', code);
    expect(A.parents).toEqual(['Base']);
    expect(A.implements).toEqual(['I', 'J']);
    expect(K.implements).toEqual(['I']);
  });

  it('수식어가 여러 개여도 가시성을 읽는다', () => {
    const { A, K } = analyze('java', code);
    expect(members(A.fields)).toEqual([
      'public count: int', 'public total: int', 'public order: Order',
      'private items: List<Item>', 'private history: Map<String, List<Order>>',
    ]);
    expect(members(A.methods)).toEqual(['public A', 'public find: List<Item>', 'protected save: void']);
    expect(members(K.fields)).toEqual(['public LIMIT: int']);
    expect(members(K.methods)).toEqual(['public run: void']);
  });

  it('컬렉션을 포함한 관계', () => {
    const { A } = analyze('java', code);
    expect(links(A)).toEqual([
      'association Item batch', 'association Order first', 'association Order orders',
      'composition Item items', 'composition Order history', 'composition Order order',
    ]);
  });
});

describe('py', () => {
  const code = `
class Base: pass
class Order: pass
class Item: pass
class Repo: pass

class A(Base, metaclass=Meta):
    name: str = "x"
    items: List["Item"] = []
    _count = 0

    def __init__(self, order: Order, size=1):
        self.order = order
        self.repo = Repo()
        self.__secret: int = size

    @property
    def total(self) -> int:
        return 1

    @total.setter
    def total(self, value): pass

    @staticmethod
    def make(source: Optional[Order] = None, *rest: Item): pass

    def _hidden(self):
        self.name = "y"
`;

  it('상속, 필드, 메서드', () => {
    const { A } = analyze('py', code);
    expect(A.parents).toEqual(['Base']);
    expect(members(A.fields)).toEqual([
      'public name: str', 'public items: List["Item"]', 'protected _count',
      'public order: Order', 'public repo: Repo', 'private __secret: int',
    ]);
    expect(members(A.methods)).toEqual(['public __init__', 'public total: int', 'public make', 'protected _hidden']);
  });

  it('관계와 라벨', () => {
    const { A } = analyze('py', code);
    expect(links(A)).toEqual([
      'association Item rest', 'association Order source',
      'composition Item items', 'composition Order order', 'composition Repo repo',
    ]);
  });
});

describe.each(['cpp', 'h', 'hpp'])('%s', (ext) => {
  const code = `
    class Order {}; class Item {}; class Repo {}; class Base {}; class I {};
    class Later;
    template <typename T>
    class A : public ns::Base, private I {
      int x, y;
      Order* order;
    public:
      std::vector<Item> items;
      A(Repo& repo);
      ~A();
      virtual void run(const Order& next) = 0;
      Order* get() { return order; }
      template <class U> void put(U value);
    protected:
      static const int limit = 1;
      void (*callback)(int);
    };
    struct S { int q; };`;

  it('상속, 가시성 구역, 필드, 메서드', () => {
    const { A, S, Later } = analyze(ext, code);
    expect(A.parents).toEqual(['Base', 'I']);
    expect(members(A.fields)).toEqual([
      'private x: int', 'private y: int', 'private order: Order',
      'public items: std::vector<Item>', 'protected limit: int', 'protected callback: void',
    ]);
    expect(members(A.methods)).toEqual(['public A', 'public ~A', 'public run: void', 'public get: Order', 'public put: void']);
    expect(members(S.fields)).toEqual(['public q: int']);
    expect(Later).toBeUndefined();
  });

  it('관계', () => {
    const { A } = analyze(ext, code);
    expect(links(A)).toEqual([
      'association Order next', 'association Repo repo',
      'composition Item items', 'composition Order order',
    ]);
  });
});

describe('cs', () => {
  const code = `
    class Base {} interface IFoo {} class Order {} class Repo {} class Item {}
    public class A : Base, IFoo {
      private readonly Repo _repo, _backup;
      public List<Order> Orders { get; set; }
      protected int? Count;
      public event EventHandler Changed;
      public A(Repo repo) { _repo = repo; }
      public Task<Order> Find(Order order, params Item[] extra) => null;
    }
    interface K { void Run(); }`;

  it('상속, 필드, 생성자', () => {
    const { A, K } = analyze('cs', code);
    expect(A.parents).toEqual(['Base']);
    expect(A.implements).toEqual(['IFoo']);
    expect(members(A.fields)).toEqual([
      'private _repo: Repo', 'private _backup: Repo', 'public Orders: List<Order>',
      'protected Count: int?', 'public Changed: EventHandler',
    ]);
    expect(members(A.methods)).toEqual(['public A', 'public Find: Task<Order>']);
    expect(members(K.methods)).toEqual(['public Run: void']);
  });

  it('생성자 주입과 컬렉션 관계', () => {
    const { A } = analyze('cs', code);
    expect(links(A)).toEqual([
      'association Item extra', 'association Order order', 'association Repo repo',
      'composition Order Orders', 'composition Repo _backup', 'composition Repo _repo',
    ]);
  });
});

describe('메모리', () => {
  it('파싱한 트리를 해제한다', () => {
    const config = LANGUAGE_CONFIG.js;
    const lang = languages.get(config.wasm);
    const parse = parser.parse.bind(parser);
    const released = [];
    const spy = vi.spyOn(parser, 'parse').mockImplementation((code) => {
      const tree = parse(code);
      released.push(vi.spyOn(tree, 'delete'));
      return tree;
    });

    // 메타데이터 없이 호출하면 분석과 메타데이터 수집에서 한 번씩 파싱한다.
    analyzeSourceCode(parser, lang, config, 'class A {}', 'js');
    spy.mockRestore();

    expect(released).toHaveLength(2);
    released.forEach((deleted) => expect(deleted).toHaveBeenCalledTimes(1));
  });
});

describe('java enum, record', () => {
  const code = `
    interface I {} class Item {}
    enum Color implements I { RED, GREEN("g") { void x() {} }; private Item item; Color() {} void paint() {} }
    record Order(int id, List<Item> items) implements I { Order { } int total() { return 0; } }`;

  it('enum 의 항목과 멤버', () => {
    const { Color } = analyze('java', code);
    expect(Color.type).toBe('enum');
    expect(Color.implements).toEqual(['I']);
    expect(members(Color.fields)).toEqual(['public RED', 'public GREEN', 'private item: Item']);
    expect(members(Color.methods)).toEqual(['private Color', 'private paint: void']);
  });

  it('record 의 구성 요소는 필드다', () => {
    const { Order } = analyze('java', code);
    expect(Order.type).toBe('record');
    expect(Order.implements).toEqual(['I']);
    expect(members(Order.fields)).toEqual(['private id: int', 'private items: List<Item>']);
    expect(members(Order.methods)).toEqual(['private Order', 'private total: int']);
    expect(links(Order)).toEqual(['composition Item items']);
  });
});

describe.each(['ts', 'tsx'])('%s enum', (ext) => {
  it('항목을 필드로 읽는다', () => {
    const { E } = analyze(ext, `enum E { A, B = 2, "c", // 설명
    }`);
    expect(E.type).toBe('enum');
    expect(members(E.fields)).toEqual(['public A', 'public B', 'public "c"']);
  });
});

it.each([
  ['java', 'class A { void f(int a, List<String> b, Object... c) {} }', ['int', 'List<String>', 'Object...']],
  ['ts', 'class A { f(a: number, b?: Map<string, number>, c = 1) {} }', ['number', 'Map<string,number>', '']],
  ['js', 'class A { f(a, /* 설명 */ b) {} }', ['', '']],
  ['cs', 'class A { void f(int a, params string[] b) {} }', ['int', 'string[]']],
  ['cpp', 'class A { void f(int a, char* b, const T& c); };', ['int', 'char*', 'T&']],
  ['py', 'class A:\n    def f(self, a: int, b): pass', ['', 'int', '']],
])('%s: 메서드 파라미터 타입을 저장한다', (ext, code, params) => {
  expect(analyze(ext, code).A.methods.find((m) => m.name === 'f').params).toEqual(params);
});

it('중첩 클래스는 바깥 이름을 함께 가진다', () => {
  const { Builder } = analyze('java', 'class Order { static class Builder {} }');
  expect(Builder.scope).toBe('Order.Builder');
});
