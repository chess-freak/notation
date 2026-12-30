class Shape { public: virtual double area() const = 0; };
class Circle : public Shape { double radius; public: double area() const override; void scale(double* factor); };
