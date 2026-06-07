import { DateTime, Interval } from 'luxon';
import { CONFIG } from './config.js';
import { NormalizedTask, TaskSession, TimeSlot } from './types.js';

interface UnavailableWindow {
  day: string;
  start: string;
  end: string;
}

const VALID_UNAVAILABLE_DAYS = new Set(['DAILY', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']);

function parseUnavailableWindows(): UnavailableWindow[] {
  const raw = CONFIG.UNAVAILABLE_WINDOWS.trim();
  if (!raw) {
    return [];
  }

  return raw
    .split(/[,;\n]+/)
    .map(entry => entry.trim())
    .filter(Boolean)
    .map(entry => {
      const match = entry.match(/^([A-Za-z]+):(\d{2}:\d{2})-(\d{2}:\d{2})$/);
      if (!match) {
        throw new Error(
          `Invalid UNAVAILABLE_WINDOWS entry: "${entry}". Expected format DAY:HH:mm-HH:mm or DAILY:HH:mm-HH:mm.`
        );
      }

      const day = match[1].toUpperCase();
      if (!VALID_UNAVAILABLE_DAYS.has(day)) {
        throw new Error(
          `Invalid day in UNAVAILABLE_WINDOWS entry: "${entry}". Use DAILY or MON,TUE,WED,THU,FRI,SAT,SUN.`
        );
      }

      return { day, start: match[2], end: match[3] };
    });
}

function buildUnavailableIntervals(startOfWeek: DateTime, endOfWeek: DateTime): Interval[] {
  const specs = parseUnavailableWindows();
  if (specs.length === 0) {
    return [];
  }

  const intervals: Interval[] = [];

  // Include one day before the planning horizon so overnight unavailable windows
  // that span from the previous day into the first day are applied correctly.
  for (let i = -1; i < 7; i++) {
    const currentDay = startOfWeek.plus({ days: i });
    const dayName = currentDay.toFormat('EEE').toUpperCase();
    if (CONFIG.LEAVE_DAYS.includes(dayName)) continue;

    const nextDay = currentDay.plus({ days: 1 });
    const isWithinPlanningHorizon = nextDay <= endOfWeek;

    for (const spec of specs) {
      if (spec.day !== 'DAILY' && spec.day !== dayName) {
        continue;
      }

      const [startHour, startMinute] = spec.start.split(':').map(Number);
      const [endHour, endMinute] = spec.end.split(':').map(Number);

      const startDate = currentDay.set({ hour: startHour, minute: startMinute, second: 0, millisecond: 0 });
      const endDate = currentDay.set({ hour: endHour, minute: endMinute, second: 0, millisecond: 0 });

      if (startDate < endDate) {
        intervals.push(Interval.fromDateTimes(startDate, endDate));
      } else {
        intervals.push(Interval.fromDateTimes(startDate, nextDay.startOf('day')));
        if (isWithinPlanningHorizon) {
          intervals.push(
            Interval.fromDateTimes(
              nextDay.startOf('day'),
              nextDay.set({ hour: endHour, minute: endMinute, second: 0, millisecond: 0 })
            )
          );
        }
      }
    }
  }

  return intervals;
}

export function calculateWorkingSlots(startOfWeek: DateTime, endOfWeek: DateTime, busySlots: TimeSlot[]): Interval[] {
  const unavailableIntervals = buildUnavailableIntervals(startOfWeek, endOfWeek);
  let availableIntervals: Interval[] = [];

  for (let i = 0; i < 7; i++) {
    const currentDay = startOfWeek.plus({ days: i });
    const dayName = currentDay.toFormat('EEE').toUpperCase();
    if (CONFIG.LEAVE_DAYS.includes(dayName)) continue;

    const dayStart = currentDay.startOf('day');
    const dayEnd = currentDay.plus({ days: 1 }).startOf('day');
    let dailyAvailability = [Interval.fromDateTimes(dayStart, dayEnd)];

    if (unavailableIntervals.length > 0) {
      const relevantUnavailable = unavailableIntervals.filter(interval => interval.overlaps(dailyAvailability[0]));
      for (const unavailable of relevantUnavailable) {
        dailyAvailability = dailyAvailability.flatMap(interval => interval.difference(unavailable));
      }
    } else {
      const [startH, startM] = CONFIG.WORK_START.split(':').map(Number);
      const [endH, endM] = CONFIG.WORK_END.split(':').map(Number);
      const workStart = currentDay.set({ hour: startH, minute: startM, second: 0, millisecond: 0 });
      const workEnd = currentDay.set({ hour: endH, minute: endM, second: 0, millisecond: 0 });
      dailyAvailability = [Interval.fromDateTimes(workStart, workEnd)];
    }

    for (const busy of busySlots) {
      const busyInterval = Interval.fromDateTimes(DateTime.fromJSDate(busy.start), DateTime.fromJSDate(busy.end));
      dailyAvailability = dailyAvailability.flatMap(interval => interval.difference(busyInterval));
    }

    availableIntervals.push(...dailyAvailability);
  }

  return availableIntervals.filter(interval => interval.length('minutes') >= CONFIG.MIN_SLOT_MINUTES);
}

export function scheduleTasksDeterministic(
  selectedTasks: NormalizedTask[],
  freeSlots: Interval[]
): { scheduledEvents: { name: string; start: DateTime; end: DateTime }[] } | null {
  
  // 1. Expand tasks into distinct structural sessions
  let sessions: TaskSession[] = [];
  for (const task of selectedTasks) {
    for (let r = 0; r < task.repetition; r++) {
      sessions.push({
        name: task.name,
        durationMinutes: task.duration * 60,
        preferredDays: task.preferredDays
      });
    }
  }

  // 2. Sort sessions: prioritize specific target restrictions, then sort by size descending
  sessions.sort((a, b) => {
    if (a.preferredDays.length !== b.preferredDays.length) {
      return a.preferredDays.length === 0 ? 1 : -1; 
    }
    return b.durationMinutes - a.durationMinutes;
  });

  // Working mutable array copy of timeline blocks
  let timeline = [...freeSlots];
  const scheduledEvents: { name: string; start: DateTime; end: DateTime }[] = [];

  // 3. Place each session strictly
  for (const session of sessions) {
    let allocated = false;

    for (let i = 0; i < timeline.length; i++) {
      const slot = timeline[i];
      if (!slot.start || !slot.end) {
        continue;
      }

      const slotDay = slot.start.toFormat('EEE').toUpperCase();

      // Enforce Preferred Days evaluation loop if populated
      if (session.preferredDays.length > 0 && !session.preferredDays.includes(slotDay)) {
        continue;
      }

      if (slot.length('minutes') >= session.durationMinutes) {
        const eventStart = slot.start;
        const eventEnd = slot.start.plus({ minutes: session.durationMinutes });

        scheduledEvents.push({ name: session.name, start: eventStart, end: eventEnd });

        // Slice up the current slot matching runtime fragments
        const remainingSlot = Interval.fromDateTimes(eventEnd, slot.end);
        if (remainingSlot.length('minutes') >= CONFIG.MIN_SLOT_MINUTES) {
          timeline[i] = remainingSlot;
        } else {
          timeline.splice(i, 1);
        }

        allocated = true;
        break;
      }
    }

    // Fallback: If preferred days failed, try anywhere else in the open windows
    if (!allocated && session.preferredDays.length > 0) {
      for (let i = 0; i < timeline.length; i++) {
        const slot = timeline[i];
        if (!slot.start || !slot.end) {
          continue;
        }

        if (slot.length('minutes') >= session.durationMinutes) {
          const eventStart = slot.start;
          const eventEnd = slot.start.plus({ minutes: session.durationMinutes });

          scheduledEvents.push({ name: session.name, start: eventStart, end: eventEnd });

          const remainingSlot = Interval.fromDateTimes(eventEnd, slot.end);
          if (remainingSlot.length('minutes') >= CONFIG.MIN_SLOT_MINUTES) {
            timeline[i] = remainingSlot;
          } else {
            timeline.splice(i, 1);
          }

          allocated = true;
          break;
        }
      }
    }

    // CRITICAL HARD FAILURE TRIGGER: Entire program run drops if task cannot allocate fully
    if (!allocated) {
      console.error(`Scheduling engine failed: allocation failure for single session '${session.name}'`);
      return null;
    }
  }

  return { scheduledEvents };
}