import { DateTime } from 'luxon';
import { CONFIG } from './config.js';
import { fetchRawTasks, markTaskAsScheduled } from './notion.js';
import { getBusySlots, createCalendarEvent } from './calendar.js';
import { calculateWorkingSlots, scheduleTasksDeterministic } from './scheduler.js';
import { prioritizeAndNormalizeTasks } from './gemini.js';

async function run() {
  console.log('--- STARTING WEEKLY PLANNER RUN ---');

  // Set context windows to target week (Upcoming Sunday through following Saturday)
  const today = DateTime.now().setZone(CONFIG.TIMEZONE);
  const nextSunday = today.weekday === 7 ? today : today.plus({ days: 7 - today.weekday });
  const nextSaturday = nextSunday.plus({ days: 6 }).set({ hour: 23, minute: 59 });

  console.log(`Planning horizon window: ${nextSunday.toISODate()} to ${nextSaturday.toISODate()}`);

  // Step 1: Gather raw metadata inputs from source blocks
  const rawTasks = await fetchRawTasks();
  if (rawTasks.length === 0) {
    console.log('No eligible un-scheduled tasks caught. Terminating execution successfully.');
    return;
  }

  // Step 2: Compute real capacity dynamically across integration states
  const busySlots = await getBusySlots(nextSunday, nextSaturday);
  const availableSlots = calculateWorkingSlots(nextSunday, nextSaturday, busySlots);
  const availableWithoutBusySlots = calculateWorkingSlots(nextSunday, nextSaturday, []);

  if (CONFIG.UNAVAILABLE_WINDOWS.trim()) {
    console.log('Using unavailable windows:', CONFIG.UNAVAILABLE_WINDOWS);
  } else {
    console.log(`Using work window: ${CONFIG.WORK_START} to ${CONFIG.WORK_END} on non-leave days.`);
  }

  const baselineFreeHours = availableWithoutBusySlots.reduce((sum, current) => sum + current.length('hours'), 0);
  console.log(`Free capacity after unavailable windows only: ${baselineFreeHours.toFixed(2)}h.`);

  console.log(`Calendar busy slots retrieved: ${busySlots.length}`);
  if (busySlots.length > 0) {
    const busyHours = busySlots.reduce((sum, slot) => {
      return sum + ((slot.end.getTime() - slot.start.getTime()) / 3600000);
    }, 0);
    console.log(`Calendar busy time total (approx): ${busyHours.toFixed(2)}h.`);
  }

  const rawTotalFreeHours = availableSlots.reduce((sum, current) => sum + current.length('hours'), 0);
  const effectiveCapacityHours = Math.max(0, rawTotalFreeHours - CONFIG.WEEKLY_BUFFER_HOURS);

  console.log(`Available free capacity after unavailable hours + busy calendar blocks: ${rawTotalFreeHours.toFixed(2)}h. Buffer: ${CONFIG.WEEKLY_BUFFER_HOURS}h. Usable Capacity: ${effectiveCapacityHours.toFixed(2)}h.`);

  // // Step 3: Run Gemini to cross-evaluate inputs against calculated capacity profiles
  // const decisionMatrix = await prioritizeAndNormalizeTasks(rawTasks, effectiveCapacityHours);
  // console.log('Gemini optimization selected:', JSON.stringify(decisionMatrix.selectedTasks, null, 2));
  // console.log('Gemini optimization dropped entirely:', JSON.stringify(decisionMatrix.rejectedTasks, null, 2));

  // if (decisionMatrix.selectedTasks.length === 0) {
  //   console.log('No items approved for execution by prioritization layers.');
  //   return;
  // }

  // // Step 4: Run the Deterministic Scheduler
  // const schedulingResult = scheduleTasksDeterministic(decisionMatrix.selectedTasks, availableSlots);
  // if (!schedulingResult) {
  //   throw new Error('CRITICAL ENGINE ABORT: Validated batch layout failed allocation inside physical timeframe windows.');
  // }

  // // Step 5: Write back updates to systems (Calendar & Notion updates executed atomically per task)
  // console.log(`Commitment phase: Writing ${schedulingResult.scheduledEvents.length} instances to target calendar...`);
  // for (const event of schedulingResult.scheduledEvents) {
  //   await createCalendarEvent(event.name, event.start, event.end);
  // }

  // console.log('Updating tracking indicators in workspace page...');
  // for (const selection of decisionMatrix.selectedTasks) {
  //   const matchingRawTask = rawTasks.find(t => t.rawText.toLowerCase().includes(selection.name.toLowerCase()));
  //   if (matchingRawTask) {
  //     await markTaskAsScheduled(matchingRawTask.id, matchingRawTask.rawText);
  //   }
  // }

  console.log('--- WEEKLY RUN COMPLETED SUCCESSFULY WITH ZERO ERRORS ---');
}

run().catch(err => {
  console.error('FATAL SYSTEM FAILURE FOR CURRENT PLAN HORIZON:', err);
  process.exit(1);
});