# Weekly Planner MVP

A lightweight weekly planning agent that reads raw task lines from Notion, calculates available hours using unavailable time ranges and Google Calendar busy slots, then schedules selected tasks into remaining free hours.

## Key behavior

- Planning horizon is the upcoming Sunday through following Saturday.
- Availability is derived from:
  - `UNAVAILABLE_WINDOWS` in `.env`
  - Google Calendar busy slots via FreeBusy API
  - optional leave days in `LEAVE_DAYS`
- Tasks are prioritized and normalized through Gemini.
- The scheduler fills the remaining free time windows with selected sessions.

## Install

```bash
npm install
```

## Build

```bash
npm run build
```

## Run

```bash
npm run start
```

## Environment variables

Create a `.env` file in the project root with values for:

- `GEMINI_API_KEY`
- `NOTION_TOKEN`
- `NOTION_PAGE_ID`
- `NOTION_SCHEDULED_MARKER`
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REFRESH_TOKEN`
- `GOOGLE_CALENDAR_ID`
- `WORK_START`
- `WORK_END`
- `UNAVAILABLE_WINDOWS`
- `WEEKLY_BUFFER_HOURS`
- `MIN_SLOT_MINUTES`
- `LEAVE_DAYS`
- `TIMEZONE`

### `UNAVAILABLE_WINDOWS` format

Use `DAY:HH:mm-HH:mm` or `DAILY:HH:mm-HH:mm`.

Examples:

```text
UNAVAILABLE_WINDOWS=DAILY:22:00-06:00,MON:09:00-17:00,TUE:09:00-17:00
```

### `LEAVE_DAYS`

- Leave days can be set as comma-separated three-letter day names.
- If you want the planner to include every day in the horizon, set `LEAVE_DAYS=` to an empty value.

## Project structure

- `src/index.ts` - main entry point
- `src/config.ts` - environment configuration
- `src/notion.ts` - Notion task fetch and update logic
- `src/calendar.ts` - Google Calendar busy slot lookup and event creation
- `src/scheduler.ts` - free-slot calculation and deterministic scheduling
- `src/gemini.ts` - Gemini task prioritization and normalization
- `src/types.ts` - shared TypeScript interfaces

## Notes

- `npm run build` compiles the project with TypeScript.
- `npm run start` builds and runs the app.
- Do not commit your `.env` credentials.

## Redirect URI 
https://developers.google.com/oauthplayground