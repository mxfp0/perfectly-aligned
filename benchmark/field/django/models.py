from django.db import models


class Publisher(models.Model):
    name = models.CharField(max_length=90)
    account_code = models.CharField(max_length=12)
    email = models.EmailField()
    phone = models.CharField(max_length=25)
    address = models.CharField(max_length=100)
    city = models.CharField(max_length=60)
    region = models.CharField(max_length=30)
    postal_code = models.CharField(max_length=12)
    country = models.CharField(max_length=60)
    notes = models.TextField(blank=True)

    def __str__(self):
        return self.name


class Author(models.Model):
    name = models.CharField(max_length=90)
    territory = models.CharField(max_length=30)

    def __str__(self):
        return self.name


class Category(models.Model):
    name = models.CharField(max_length=45)

    class Meta:
        verbose_name_plural = "categories"

    def __str__(self):
        return self.name


class Warehouse(models.Model):
    name = models.CharField(max_length=45)
    city = models.CharField(max_length=45)

    def __str__(self):
        return self.name


class Book(models.Model):
    class Status(models.TextChoices):
        IN_STOCK = "in-stock", "In stock"
        LOW_STOCK = "low-stock", "Low stock"
        PREORDER = "preorder", "Preorder"
        BACKORDER = "backorder", "Backorder"
        RETIRED = "retired", "Retired"

    title = models.CharField(max_length=90)
    stock_code = models.CharField(max_length=18)
    author = models.ForeignKey(Author, on_delete=models.PROTECT)
    category = models.ForeignKey(Category, on_delete=models.PROTECT)
    publisher = models.ForeignKey(Publisher, on_delete=models.CASCADE)
    warehouse = models.ForeignKey(Warehouse, on_delete=models.PROTECT)
    quantity = models.PositiveIntegerField()
    price = models.DecimalField(max_digits=7, decimal_places=2)
    status = models.CharField(max_length=12, choices=Status)
    release_date = models.DateField()

    def __str__(self):
        return self.title


class PurchaseOrder(models.Model):
    reference = models.CharField(max_length=18)
    publisher = models.ForeignKey(Publisher, on_delete=models.PROTECT)
    buyer = models.CharField(max_length=60)
    warehouse = models.ForeignKey(Warehouse, on_delete=models.PROTECT)
    submitted = models.DateField()
    due = models.DateField()
    notes = models.TextField(blank=True)

    def __str__(self):
        return self.reference


class OrderLine(models.Model):
    order = models.ForeignKey(PurchaseOrder, on_delete=models.CASCADE)
    book = models.ForeignKey(Book, on_delete=models.CASCADE)
    ordered = models.PositiveIntegerField()
    received = models.PositiveIntegerField()
    unit_cost = models.DecimalField(max_digits=7, decimal_places=2)

    def __str__(self):
        return f"{self.book.title} × {self.ordered}"
