# Django admin fixtures

Run this from the repository root with uv.

```sh
uv run --script benchmark/field/django/prepare.py
```

The script uses Django's test client against an in-memory SQLite database. It renders six built-in Django admin views with a fictitious bookstore's records and collects the upstream assets under `dist/field-django/`. The dependency pins are in the script. Django's app files are upstream under `django/contrib/admin` in the BSD-licensed [Django 5.2.9 source tree](https://github.com/django/django/tree/5.2.9/django/contrib/admin).

| Fixture | Django admin view |
| --- | --- |
| Dashboard | Application index and recent actions |
| Inventory | Search, filters, table and paging |
| Purchase order | Edit form with editable line items |
| Publisher form | Account, mailing address and internal notes |
| Dark audit | Record history at a tablet viewport |
| Deletion review | Confirmation, summary and related objects |

The Playwright scenarios serve the captured HTML, translation script and collected assets through request interception. Capture needs only the local files and a browser. The delete fixture is a GET of Django's confirmation page.
