interface Payable { void pay(int amount); }
enum OrderStatus { NEW, PAID }
record Item(String name, int price) {}
class Entity { protected long id; }
