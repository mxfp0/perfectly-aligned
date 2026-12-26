import { fileURLToPath } from "node:url";
import type { Page } from "playwright-core";
import type { PeerGroup, Scenario } from "./types.ts";

const packages = new URL("../../dist/field-calendar/node_modules/", import.meta.url);
const bundle = fileURLToPath(new URL("fullcalendar/index.global.min.js", packages));
const locales = fileURLToPath(new URL("@fullcalendar/core/locales-all.global.min.js", packages));

const markup = `<!doctype html>
<meta charset="utf-8">
<style>
  body { margin: 20px; font: 14px system-ui, sans-serif; color: #17212b; background: white; }
</style>
<div id="calendar"></div>`;

type CalendarEvent = {
  title: string;
  start: string;
  end?: string;
  color?: string;
};

type CalendarOptions = {
  initialView: string;
  initialDate: string;
  events: CalendarEvent[];
  locale?: string;
  direction?: "rtl";
  height: number;
  headerToolbar?: { start: string; center?: string; end: string };
  allDaySlot?: boolean;
  dayMaxEvents?: number;
  firstDay?: number;
  multiMonthMaxColumns?: number;
  multiMonthMinWidth?: number;
  scrollTime?: string;
  slotMinTime?: string;
  slotMaxTime?: string;
  weekNumbers?: boolean;
  fixedWeekCount?: boolean;
  weekends?: boolean;
};

declare global {
  interface Window {
    FullCalendar: {
      Calendar: new (
        element: HTMLElement,
        options: CalendarOptions & { now: string; timeZone: string },
      ) => {
        render(): void;
      };
    };
  }
}

async function open(page: Page, options: CalendarOptions): Promise<void> {
  await page.setContent(markup);
  await page.addScriptTag({ path: bundle });
  if (options.locale) await page.addScriptTag({ path: locales });
  await page.evaluate(async options => {
    const calendar = new window.FullCalendar.Calendar(document.getElementById("calendar")!, {
      timeZone: "UTC",
      now: `${options.initialDate}T11:00:00Z`,
      ...options,
    });
    calendar.render();
    await document.fonts.ready;
  }, options);
}

function scenario(
  name: string,
  width: number,
  height: number,
  options: Omit<CalendarOptions, "height">,
  groups: PeerGroup[],
): Scenario {
  return { name, width, height, open: page => open(page, { height: height - 40, ...options }), groups };
}

const blue = "#356b9a";
const green = "#3e795d";
const purple = "#785a93";
const rust = "#a36144";

function june(day: number): string {
  return `2026-06-${String(day).padStart(2, "0")}`;
}

function timed(day: number, start: string, end: string, title: string, color: string): CalendarEvent {
  return { title, start: `${june(day)}T${start}:00`, end: `${june(day)}T${end}:00`, color };
}

function allDay(title: string, start: string, color: string, end?: string): CalendarEvent {
  return { title, start, end, color };
}

const releaseCalendar = [
  allDay("June planning", june(1), blue),
  allDay("Payroll review", june(2), green),
  allDay("Onboarding sprint", june(4), purple, june(6)),
  allDay("Content freeze", june(5), rust),
  allDay("Board packet due", june(8), blue),
  allDay("Website QA", june(9), green, june(12)),
  allDay("Customer interviews", june(10), blue),
  allDay("Publish help center", june(12), rust),
  allDay("Systems maintenance", june(13), purple, june(15)),
  allDay("Operations review", june(15), green),
  allDay("Design sign-off", june(16), purple),
  allDay("Summer campaign", june(17), blue, june(20)),
  allDay("Finance close", june(18), green),
  allDay("Office closed", june(19), rust),
  allDay("Supplier renewal", june(22), blue),
  allDay("Team offsite", june(23), purple, june(26)),
  allDay("New hire orientation", june(24), green),
  allDay("Quarterly training", june(26), rust),
  allDay("Facilities inspection", june(29), blue),
  allDay("June wrap-up", june(30), purple),
];

const studioCalendar = [
  allDay("Orientation week", june(8), blue, june(13)),
  allDay("Lighting equipment service", june(10), rust, june(12)),
  timed(8, "08:30", "10:00", "Product stills", blue),
  timed(8, "10:30", "11:30", "Equipment check-in", green),
  timed(8, "13:00", "14:30", "Lighting rehearsal", purple),
  timed(8, "15:00", "16:30", "Portfolio review", blue),
  timed(9, "09:00", "11:00", "Furniture catalog", purple),
  timed(9, "10:00", "11:30", "Styling consult", green),
  timed(9, "13:00", "16:00", "Color grading", rust),
  timed(10, "08:30", "10:00", "Set fabrication", green),
  timed(10, "11:00", "12:30", "Portrait session", blue),
  timed(10, "14:00", "15:30", "Contact sheets", purple),
  timed(11, "09:00", "11:00", "Studio portraits", rust),
  timed(11, "11:30", "12:30", "Sound check", green),
  timed(11, "13:30", "15:30", "Interview shoot", blue),
  timed(12, "08:30", "10:00", "Wardrobe fitting", purple),
  timed(12, "10:30", "12:00", "Campaign shoot", blue),
  timed(12, "14:00", "16:00", "Retouching review", green),
];

const talks = [
  allDay("Registration desk open", june(8), green, june(13)),
  timed(8, "09:00", "10:00", "Welcome and opening keynote", blue),
  timed(8, "11:00", "12:00", "Panel: community archives", purple),
  timed(8, "14:00", "15:30", "Oral history workshop", rust),
  timed(9, "09:30", "10:30", "Conservation lab tour", green),
  timed(9, "13:00", "14:00", "Curatorial practice roundtable", blue),
  timed(10, "10:00", "11:30", "Local history collection showcase", purple),
  timed(10, "15:00", "16:00", "Mentoring hour", rust),
  timed(11, "09:00", "10:00", "Volunteer program breakfast", green),
  timed(11, "13:30", "15:00", "Exhibition accessibility workshop", blue),
  timed(12, "10:00", "11:00", "Publication planning", purple),
  timed(12, "14:00", "15:30", "Closing remarks and reception", rust),
];

const seasons = [
  allDay("Winter term", "2026-01-12", blue, "2026-01-16"),
  allDay("Campus visit", "2026-01-22", green),
  allDay("Applications", "2026-02-02", purple, "2026-02-07"),
  allDay("Interview week", "2026-02-23", green, "2026-02-28"),
  allDay("Funding review", "2026-03-05", blue),
  allDay("Spring break", "2026-03-16", rust, "2026-03-21"),
  allDay("Thesis workshop", "2026-04-10", purple),
  allDay("Advising week", "2026-04-20", green, "2026-04-24"),
  allDay("Assessments", "2026-05-04", rust, "2026-05-08"),
  allDay("Exhibit opening", "2026-05-21", blue),
  allDay("Summer term", "2026-06-08", blue, "2026-06-13"),
  allDay("Research retreat", "2026-06-25", green),
  allDay("Field work", "2026-07-06", purple, "2026-07-10"),
  allDay("Grant reports", "2026-08-20", rust),
  allDay("Autumn term", "2026-09-07", blue, "2026-09-12"),
  allDay("Advising week", "2026-10-19", green, "2026-10-24"),
  allDay("Project reviews", "2026-11-16", purple, "2026-11-21"),
  allDay("Winter break", "2026-12-21", rust, "2026-12-26"),
];

const appointments = [
  timed(11, "08:30", "09:30", "Water quality site visit", blue),
  timed(11, "09:30", "10:30", "Contractor briefing", green),
  timed(11, "10:30", "11:30", "Reservoir sample collection", purple),
  timed(11, "11:30", "12:30", "Routine equipment calibration", rust),
  timed(11, "13:00", "14:00", "Meter replacement", blue),
  timed(11, "14:15", "15:30", "Treatment plant inspection", purple),
  timed(11, "15:45", "16:45", "Reporting and handover", green),
];

const arabicEvents = [
  allDay("بداية التسجيل", june(1), blue),
  allDay("اجتماع الفريق", june(3), green),
  allDay("حجز قاعات التدريب", june(6), purple, june(9)),
  allDay("ورشة التصوير", june(10), rust),
  allDay("مراجعة الطلبات", june(13), blue),
  allDay("معرض الحرف اليدوية", june(15), green, june(18)),
  allDay("زيارة المكتبة", june(20), purple),
  allDay("ملتقى القراءة", june(22), rust),
  allDay("صيانة الأجهزة", june(24), blue, june(26)),
  allDay("حفلة نهاية الموسم", june(29), green),
];

const monthToolbar = { start: "prev,next today", center: "title", end: "dayGridMonth,timeGridWeek,listWeek" };
const dateColumn = (column: number) =>
  `.fc-daygrid-body tbody > tr > td:nth-child(${column}) .fc-daygrid-day-number`;
const monthWeekdays = { label: "weekday labels", selector: ".fc-col-header-cell-cushion", axis: "y" } as const;
const timeLabels = {
  label: "time labels",
  selector: ".fc-timegrid-slot-label-cushion",
  axis: "x",
  edge: "end",
} as const;

export const calendar: Scenario[] = [
  scenario(
    "calendar-business-month",
    1220,
    760,
    {
      initialView: "dayGridMonth",
      initialDate: june(16),
      firstDay: 1,
      weekNumbers: true,
      dayMaxEvents: 2,
      headerToolbar: monthToolbar,
      events: releaseCalendar,
    },
    [
      monthWeekdays,
      { label: "Wednesday dates", selector: dateColumn(3), axis: "x", edge: "end" },
      {
        label: "middle-week dates",
        selector: ".fc-daygrid-body tbody > tr:nth-child(3) .fc-daygrid-day-number",
        axis: "y",
      },
    ],
  ),
  scenario(
    "calendar-studio-week",
    1150,
    800,
    {
      initialView: "timeGridWeek",
      initialDate: june(10),
      firstDay: 1,
      weekends: false,
      slotMinTime: "08:00:00",
      slotMaxTime: "18:00:00",
      scrollTime: "08:00:00",
      headerToolbar: monthToolbar,
      events: studioCalendar,
    },
    [
      monthWeekdays,
      timeLabels,
      {
        label: "Monday appointment times",
        selector: '.fc-timegrid-col[data-date="2026-06-08"] a > .fc-event-main .fc-event-time',
        axis: "x",
      },
    ],
  ),
  scenario(
    "calendar-conference-agenda",
    950,
    850,
    {
      initialView: "listWeek",
      initialDate: june(10),
      firstDay: 1,
      headerToolbar: monthToolbar,
      events: talks,
    },
    [
      { label: "agenda event titles", selector: ".fc-list-event-title a", axis: "x" },
      { label: "agenda day names", selector: ".fc-list-day-text", axis: "x" },
    ],
  ),
  scenario(
    "calendar-academic-year",
    1320,
    860,
    {
      initialView: "multiMonthYear",
      initialDate: "2026-01-12",
      firstDay: 1,
      multiMonthMaxColumns: 4,
      multiMonthMinWidth: 270,
      dayMaxEvents: 2,
      headerToolbar: { start: "prev,next today", center: "title", end: "multiMonthYear,dayGridMonth" },
      events: seasons,
    },
    [
      {
        label: "first-term month titles",
        selector: ".fc-multimonth-month:nth-child(-n+4) .fc-multimonth-title",
        axis: "y",
      },
      {
        label: "January weekday labels",
        selector: ".fc-multimonth-month:first-child .fc-col-header-cell-cushion",
        axis: "y",
      },
      {
        label: "January Wednesday dates",
        selector:
          ".fc-multimonth-month:first-child tbody > tr > td:nth-child(3):not(.fc-day-disabled) .fc-daygrid-day-number",
        axis: "x",
        edge: "end",
      },
    ],
  ),
  scenario(
    "calendar-field-appointments",
    520,
    800,
    {
      initialView: "timeGridDay",
      initialDate: june(11),
      allDaySlot: false,
      slotMinTime: "08:00:00",
      slotMaxTime: "18:00:00",
      scrollTime: "08:00:00",
      headerToolbar: { start: "title", end: "today prev,next" },
      events: appointments,
    },
    [
      timeLabels,
      { label: "appointment titles", selector: ".fc-timegrid-event .fc-event-title", axis: "x" },
      { label: "appointment times", selector: ".fc-timegrid-event .fc-event-time", axis: "x" },
    ],
  ),
  scenario(
    "calendar-arabic-month",
    1110,
    730,
    {
      initialView: "dayGridMonth",
      initialDate: june(16),
      locale: "ar",
      direction: "rtl",
      firstDay: 6,
      fixedWeekCount: false,
      dayMaxEvents: 2,
      headerToolbar: monthToolbar,
      events: arabicEvents,
    },
    [
      monthWeekdays,
      { label: "Saturday dates", selector: dateColumn(1), axis: "x" },
      {
        label: "middle-week dates",
        selector: ".fc-daygrid-body tbody > tr:nth-child(3) .fc-daygrid-day-number",
        axis: "y",
      },
    ],
  ),
];
