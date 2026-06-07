export interface RawTask {
  id: string;
  rawText: string;
}

export interface NormalizedTask {
  name: string;
  duration: number;
  repetition: number;
  preferredDays: string[];
}

export interface GeminiResponse {
  selectedTasks: NormalizedTask[];
  rejectedTasks: { name: string }[];
}

export interface TaskSession {
  name: string;
  durationMinutes: number;
  preferredDays: string[];
}

export interface TimeSlot {
  start: Date;
  end: Date;
}
