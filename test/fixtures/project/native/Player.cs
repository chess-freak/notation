public class Player : Entity, IMovable { public string Name { get; set; } public void Move(int x, params int[] rest) {} }
public interface IMovable { void Move(int x, params int[] rest); }
