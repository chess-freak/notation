class Animal:
    def sound(self): pass

class Dog(Animal):
    def __init__(self, name: str):
        self.name = name
