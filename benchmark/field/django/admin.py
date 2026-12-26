from django import forms
from django.contrib import admin
from django.db import models

from .models import Author, Book, Category, OrderLine, Publisher, PurchaseOrder, Warehouse

admin.site.site_header = "North Quay Books"
admin.site.site_title = "North Quay Books"
admin.site.index_title = "Bookstore operations"

admin.site.register([Author, Category, Warehouse, OrderLine])

NOTES_WIDGET = {models.TextField: {"widget": forms.Textarea(attrs={"rows": 3})}}


@admin.register(Book)
class BookAdmin(admin.ModelAdmin):
    list_display = (
        "title", "stock_code", "author", "category", "warehouse", "quantity",
        "price", "status",
    )
    list_filter = ("status", "category", "warehouse")
    search_fields = ("title", "stock_code", "author__name")
    ordering = ("title",)
    list_per_page = 18


@admin.register(Publisher)
class PublisherAdmin(admin.ModelAdmin):
    formfield_overrides = NOTES_WIDGET
    list_display = ("name", "city", "email")
    fieldsets = (
        ("Account", {"fields": ("name", "account_code", "email", "phone")}),
        ("Mailing address", {"fields": ("address", "city", "region", "postal_code", "country")}),
        ("Internal notes", {"fields": ("notes",)}),
    )


class OrderLineInline(admin.TabularInline):
    model = OrderLine
    extra = 1
    fields = ("book", "ordered", "received", "unit_cost")


@admin.register(PurchaseOrder)
class PurchaseOrderAdmin(admin.ModelAdmin):
    formfield_overrides = NOTES_WIDGET
    fieldsets = (
        (None, {"fields": (("reference", "submitted"), ("publisher", "due"), ("buyer", "warehouse"))}),
        ("Receiving instructions", {"fields": ("notes",)}),
    )
    list_display = ("reference", "publisher", "buyer", "warehouse", "submitted", "due")
    inlines = [OrderLineInline]
