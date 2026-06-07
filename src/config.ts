import dotenv from 'dotenv';
dotenv.config();

export const CONFIG = {
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  NOTION_TOKEN: process.env.NOTION_TOKEN || '',
  NOTION_PAGE_ID: process.env.NOTION_PAGE_ID || '',
  NOTION_SCHEDULED_MARKER: process.env.NOTION_SCHEDULED_MARKER || '[Scheduled]',
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || '',
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET || '',
  GOOGLE_REFRESH_TOKEN: process.env.GOOGLE_REFRESH_TOKEN || '',
  GOOGLE_CALENDAR_ID: process.env.GOOGLE_CALENDAR_ID || 'primary',
  WORK_START: process.env.WORK_START || '06:00',
  WORK_END: process.env.WORK_END || '22:00',
  UNAVAILABLE_WINDOWS: process.env.UNAVAILABLE_WINDOWS || '',
  WEEKLY_BUFFER_HOURS: parseFloat(process.env.WEEKLY_BUFFER_HOURS || '5'),
  MIN_SLOT_MINUTES: parseInt(process.env.MIN_SLOT_MINUTES || '30', 10),
  LEAVE_DAYS: process.env.LEAVE_DAYS !== undefined
    ? process.env.LEAVE_DAYS.split(',').map(day => day.trim().toUpperCase()).filter(Boolean)
    : ['SAT', 'SUN'],
  TIMEZONE: process.env.TIMEZONE || 'Asia/Kolkata',
};
