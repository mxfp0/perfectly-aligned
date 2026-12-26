# /// script
# requires-python = ">=3.10"
# dependencies = ["Django==5.2.9", "asgiref==3.11.0", "sqlparse==0.5.4", "tzdata==2025.3; sys_platform == 'win32'"]
# ///
"""Render genuine Django admin views into the ignored output directory."""

import sys
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path

import django
from django.conf import settings
from django.core.management import call_command

PROJECT = Path(__file__).resolve().parents[3]
OUTPUT = PROJECT / "dist" / "field-django"
sys.dont_write_bytecode = True
sys.path.insert(0, str(PROJECT))
settings.configure(
    SECRET_KEY="django-fixture-only",
    ALLOWED_HOSTS=["testserver"],
    ROOT_URLCONF=__name__,
    INSTALLED_APPS=[
        "django.contrib.admin",
        "django.contrib.auth",
        "django.contrib.contenttypes",
        "django.contrib.sessions",
        "django.contrib.messages",
        "django.contrib.staticfiles",
        "benchmark.field.django",
    ],
    MIDDLEWARE=[
        "django.contrib.sessions.middleware.SessionMiddleware",
        "django.contrib.auth.middleware.AuthenticationMiddleware",
        "django.contrib.messages.middleware.MessageMiddleware",
    ],
    TEMPLATES=[{
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "APP_DIRS": True,
        "OPTIONS": {"context_processors": [
            "django.template.context_processors.request",
            "django.contrib.auth.context_processors.auth",
            "django.contrib.messages.context_processors.messages",
        ]},
    }],
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
    STATIC_ROOT=OUTPUT / "static",
    STATIC_URL="/static/",
    TIME_ZONE="UTC",
    USE_TZ=True,
    DEFAULT_AUTO_FIELD="django.db.models.AutoField",
)
django.setup()

from django.contrib import admin
from django.contrib.admin.models import ADDITION, CHANGE, LogEntry
from django.contrib.auth import get_user_model
from django.contrib.contenttypes.models import ContentType
from django.test import Client
from django.urls import path, reverse

from benchmark.field.django.models import (
    Author,
    Book,
    Category,
    OrderLine,
    Publisher,
    PurchaseOrder,
    Warehouse,
)

urlpatterns = [path("admin/", admin.site.urls)]

TITLES = [
    "A Field Guide to Stone", "A Season of Swifts", "After the Lock Gates",
    "Atlas of Estuaries", "Blue Thread", "Common Ground", "Drawing the Lowlands",
    "Everything We Carried", "Field Notes for a Long Winter", "Glass Tides",
    "Harbour Bells", "In the Alder Shade", "Letters from Camp Nine",
    "Map of the Forgotten Shore", "Night Trains North", "Orchards in the Rain",
    "Salt and Ink", "Small Hours Almanac", "The Copper Kettle", "The Last Ferry",
    "The Orchard Clock", "The Quiet Work of Rivers", "The Reed Collectors",
    "Under a Linen Sky",
]


def populate(user):
    publisher_names = ("Bracken House", "Greywater Editions", "Marsh Road Press", "Plover & Pine")
    publishers = [
        Publisher.objects.create(
            name=name,
            account_code=f"PUB-{301 + index}",
            email=f"orders@publisher{index + 1}.example",
            phone=f"+1 202 555 01{index + 23}",
            address=f"{40 + index * 6} Market Lane",
            city=("Port Mason", "Westmere", "Bell Harbour", "Alder Point")[index],
            region="Maine",
            postal_code=f"040{20 + index}",
            country="United States",
            notes="Send purchase orders to the account email. Confirm delivery dates before scheduling receiving.",
        )
        for index, name in enumerate(publisher_names)
    ]
    categories = [
        Category.objects.create(name=name)
        for name in ("Arts", "Essays", "Fiction", "History", "Nature", "Travel")
    ]
    authors = [
        Author.objects.create(name=name, territory="North America")
        for name in ("Isa Arlen", "Marta Bell", "Ren Dell", "Alice Ives", "Evan Lark", "Nadia Vale")
    ]
    warehouses = [
        Warehouse.objects.create(name=name, city=city)
        for name, city in (("Main Quay", "Port Mason"), ("East Annex", "Westmere"), ("West Depot", "Bell Harbour"))
    ]
    statuses = list(Book.Status)
    book_publishers = [
        publishers[0], publishers[1], publishers[0], publishers[2],
        publishers[0], publishers[1], publishers[0], publishers[3],
    ]
    books = [
        Book.objects.create(
            title=title,
            stock_code=f"NQB-{4250 + index}",
            author=authors[(index * 5 + index // 5) % len(authors)],
            publisher=book_publishers[index % len(book_publishers)],
            category=categories[(index + index // 7) % len(categories)],
            warehouse=warehouses[(index + index // 4) % len(warehouses)],
            quantity=(index * 17 + 12) % 89,
            price=Decimal(1050 + index * 37) / 100,
            status=statuses[(index + index // 3) % len(statuses)],
            release_date=date(2025, 1, 15) + timedelta(days=index * 10),
        )
        for index, title in enumerate(TITLES)
    ]
    order = PurchaseOrder.objects.create(
        reference="PO-2025-0418", publisher=publishers[1], buyer="Mae Corbin",
        warehouse=warehouses[0], submitted=date(2025, 4, 18), due=date(2025, 5, 7),
        notes="Deliver to Bay 2 between 08:00 and 12:00. Label each carton with the purchase order and stock code.",
    )
    for index, book in enumerate(books[1::4], 1):
        OrderLine.objects.create(
            order=order, book=book, ordered=12 + index * 6,
            received=0 if index > 4 else 6 + index * 3, unit_cost=book.price / 2,
        )

    staff = [
        user,
        get_user_model().objects.create_user("luz.ward", is_staff=True),
        get_user_model().objects.create_user("sam.chen", is_staff=True),
    ]
    order_events = [
        "Matched the carrier receipt for five cartons.",
        "Marked the remaining cartons as backordered.",
        "Confirmed the revised delivery date with the publisher.",
        "Checked the received quantities against the delivery slip.",
        "Assigned receiving to Bay 2.",
        "Updated the carrier contact after dispatch.",
        "Recorded the publisher's packed quantities.",
        "Corrected the unit cost for Night Trains North.",
        "Removed a duplicate order line.",
        "Added three new titles to the order.",
        "Confirmed stock availability by email.",
        "Assigned the order to Main Quay.",
    ]
    events = [(book, CHANGE, "Updated stock and availability.") for book in books[:5]]
    events.extend([(publishers[0], CHANGE, "Updated warehouse contact."), (order, CHANGE, order_events[0])])
    events.extend((order, CHANGE, action) for action in order_events[1:])
    events.append((order, ADDITION, "Created purchase order."))
    for index, (obj, flag, action) in enumerate(events):
        entry = LogEntry.objects.create(
            user=staff[index % len(staff)], content_type=ContentType.objects.get_for_model(obj),
            object_id=obj.pk, object_repr=str(obj), action_flag=flag, change_message=action,
        )
        LogEntry.objects.filter(pk=entry.pk).update(
            action_time=datetime(2025, 5, 7, 14, tzinfo=timezone.utc) - timedelta(hours=index * 19),
        )
    return publishers[0], order


def main():
    call_command("migrate", run_syncdb=True, verbosity=0)
    user = get_user_model().objects.create_superuser("mae.corbin", "mae@northquay.example")
    publisher, order = populate(user)
    client = Client()
    client.force_login(user)

    responses = {
        "dashboard.html": reverse("admin:index"),
        "inventory.html": reverse("admin:django_book_changelist"),
        "order.html": reverse("admin:django_purchaseorder_change", args=[order.pk]),
        "publisher.html": reverse("admin:django_publisher_change", args=[publisher.pk]),
        "history.html": reverse("admin:django_purchaseorder_history", args=[order.pk]),
        "delete.html": reverse("admin:django_publisher_delete", args=[publisher.pk]),
        "jsi18n.js": reverse("admin:jsi18n"),
    }
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for name, url in responses.items():
        response = client.get(url)
        if response.status_code != 200:
            raise RuntimeError(f"{url} returned {response.status_code}")
        (OUTPUT / name).write_bytes(response.content)
    call_command("collectstatic", interactive=False, verbosity=0)


if __name__ == "__main__":
    main()
