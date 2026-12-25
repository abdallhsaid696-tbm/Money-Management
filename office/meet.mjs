// Opens or closes the meeting room in the office view.
// Usage: node office/meet.mjs start "Milestone 1 kickoff"     node office/meet.mjs end
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [action, ...words] = process.argv.slice(2);
if (!['start', 'end'].includes(action)) { console.error('Usage: node office/meet.mjs start "topic"  |  node office/meet.mjs end'); process.exit(1); }
const event = { t: Date.now(), agent: 'jarvis', ev: action === 'start' ? 'meet' : 'meetend' };
if (action === 'start') event.note = words.join(' ').slice(0, 60) || 'Team meeting';
fs.appendFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'events.jsonl'), JSON.stringify(event) + '\n');
console.log(action === 'start' ? 'Meeting opened: ' + event.note : 'Meeting closed');
