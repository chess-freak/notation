public class Order extends Entity implements Payable {
  private OrderStatus status;
  private List<Item> items;
  public void pay(int amount) {}
  public void pay(String coupon) {}
  static class Builder { Order build() { return new Order(); } }
}
