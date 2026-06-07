import { GoogleGenAI, Type } from '@google/genai';
import { CONFIG } from './config.js';
import { RawTask, GeminiResponse } from './types.js';

const ai = new GoogleGenAI({ apiKey: CONFIG.GEMINI_API_KEY });

export async function prioritizeAndNormalizeTasks(
  tasks: RawTask[],
  availableHours: number
): Promise<GeminiResponse> {
  const taskLines = tasks.map(t => t.rawText).join('\n');

  const prompt = `
    You are an expert executive time management assistant. 
    Analyze the following raw task lines from a user's Notion page:
    """
    ${taskLines}
    """

    CRITICAL RULES:
    1. Parse and Normalize: Convert every line into standard attributes: Name, Duration (in hours, e.g., 30m = 0.5, 1h = 1), Repetition, and Preferred Days.
    2. Missing Field Inferences:
       - Missing duration -> 1.0
       - Missing repetition -> 1
       - Missing days -> []
    3. Budget Capacity Constraint: The absolute maximum capacity for selected tasks this week is **${availableHours} hours**.
    4. Calculate total required hours for each task as: (Duration * Repetition).
    5. Prioritize and Drop: Select tasks that fit completely within the ${availableHours} hours limit. If a task does not completely fit, move it entirely to "rejectedTasks". NO partial allocations allowed. Drop tasks with lower numerical urgency/preference patterns if implicit, or drop larger blocks to maximize utility.
  `;

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          selectedTasks: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                duration: { type: Type.NUMBER },
                repetition: { type: Type.NUMBER },
                preferredDays: { type: Type.ARRAY, items: { type: Type.STRING } }
              },
              required: ['name', 'duration', 'repetition', 'preferredDays']
            }
          },
          rejectedTasks: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING }
              },
              required: ['name']
            }
          }
        },
        required: ['selectedTasks', 'rejectedTasks']
      }
    }
  });

  const responseText = response.text;
  if (!responseText) {
    throw new Error('Gemini generated response without text output');
  }

  return JSON.parse(responseText) as GeminiResponse;
}