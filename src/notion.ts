import { Client } from '@notionhq/client';
import { CONFIG } from './config.js';
import { RawTask } from './types.js';

const notion = new Client({ auth: CONFIG.NOTION_TOKEN });

export async function fetchRawTasks(): Promise<RawTask[]> {
  const response = await notion.blocks.children.list({
    block_id: CONFIG.NOTION_PAGE_ID,
  });
  const tasks: RawTask[] = [];
  for (const block of response.results) {
    if ('type' in block) {
      let text = '';
      if (block.type === 'to_do') text = block.to_do.rich_text.map(t => t.plain_text).join('');
      else if (block.type === 'bulleted_list_item') text = block.bulleted_list_item.rich_text.map(t => t.plain_text).join('');
      else if (block.type === 'numbered_list_item') text = block.numbered_list_item.rich_text.map(t => t.plain_text).join('');
      else if (block.type === 'paragraph') text = block.paragraph.rich_text.map(t => t.plain_text).join('');
      text = text.trim();
      if (text && !text.includes(CONFIG.NOTION_SCHEDULED_MARKER)) {
        tasks.push({ id: block.id, rawText: text });
      }
    }
  }
  return tasks;
}

export async function markTaskAsScheduled(blockId: string, currentText: string): Promise<void> {
  if (currentText.includes(CONFIG.NOTION_SCHEDULED_MARKER)) {
    return;
  }

  const updatedText = `${currentText} ${CONFIG.NOTION_SCHEDULED_MARKER}`;
  const block = await notion.blocks.retrieve({ block_id: blockId }) as any;
  const type = block.type;
  await notion.blocks.update({
    block_id: blockId,
    [type]: {
      rich_text: [{ type: 'text', text: { content: updatedText } }]
    }
  });
}
