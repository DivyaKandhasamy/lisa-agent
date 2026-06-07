import { google } from 'googleapis';
import { DateTime } from 'luxon';
import { CONFIG } from './config.js';
import { TimeSlot } from './types.js';

const oauth2Client = new google.auth.OAuth2(
  CONFIG.GOOGLE_CLIENT_ID,
  CONFIG.GOOGLE_CLIENT_SECRET
);
oauth2Client.setCredentials({ refresh_token: CONFIG.GOOGLE_REFRESH_TOKEN });

const calendar = google.calendar({ version: 'v3', auth: oauth2Client });

export async function getBusySlots(start: DateTime, end: DateTime): Promise<TimeSlot[]> {
  const response = await calendar.freebusy.query({
    requestBody: {
      timeMin: start.toISO(),
      timeMax: end.toISO(),
      timeZone: CONFIG.TIMEZONE,
      items: [{ id: CONFIG.GOOGLE_CALENDAR_ID }]
    }
  });

  const busy = response.data.calendars?.[CONFIG.GOOGLE_CALENDAR_ID]?.busy || [];
  return busy.map(slot => ({
    start: new Date(slot.start!),
    end: new Date(slot.end!)
  }));
}

export async function createCalendarEvent(summary: string, start: DateTime, end: DateTime): Promise<void> {
  await calendar.events.insert({
    calendarId: CONFIG.GOOGLE_CALENDAR_ID,
    requestBody: {
      summary: summary,
      description: '[Weekly Planner]',
      start: { dateTime: start.toISO(), timeZone: CONFIG.TIMEZONE },
      end: { dateTime: end.toISO(), timeZone: CONFIG.TIMEZONE },
      extendedProperties: {
        shared: {
          source: 'weekly-planner'
        }
      }
    }
  });
}