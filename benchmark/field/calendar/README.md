# FullCalendar fixtures

From the repository root, install the pinned MIT-licensed FullCalendar Standard Bundle and locale files into the ignored `dist/field-calendar` directory.

```sh
npm install --prefix dist/field-calendar --no-audit --no-fund --save-exact fullcalendar@6.1.19 @fullcalendar/core@6.1.19
```

The fixture reads `fullcalendar/index.global.min.js` for the widget and bundled styles. The Arabic view also reads `@fullcalendar/core/locales-all.global.min.js`. Both files come from `dist/field-calendar/node_modules`. The browser loads the local scripts on a fresh page with the scenario’s viewport. Each fixture supplies fictional events, a fixed date, and UTC time. Screenshots use the browser’s system fonts.

Upstream release and package sources are available at [FullCalendar v6.1.19](https://github.com/fullcalendar/fullcalendar/tree/v6.1.19), [the standard bundle](https://www.npmjs.com/package/fullcalendar/v/6.1.19), and [the core package](https://www.npmjs.com/package/@fullcalendar/core/v/6.1.19).
