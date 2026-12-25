// Records who is working, for the office view. Saves no file contents, prompts or commands.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

let raw = '';
for await (const chunk of process.stdin) raw += chunk;
try {
  const e = JSON.parse(raw), i = e.tool_input || {};
  const plain = (n) => String(n || '').replace(/-plus$/, '');
  const agent = plain(e.agent_type) || 'jarvis';
  const o = { t: Date.now(), agent, id: e.agent_id || '' };
  const base = (p) => path.basename(String(p || ''));
  switch (e.hook_event_name) {
    case 'SessionStart': o.ev = 'open'; break;
    case 'SessionEnd': o.ev = 'close'; break;
    case 'UserPromptSubmit': o.ev = 'start'; o.note = 'Reading your message'; break;
    case 'SubagentStart': o.ev = 'start'; break;
    case 'SubagentStop': o.ev = 'stop'; break;
    case 'Stop': o.ev = 'wait'; break;
    case 'Notification': if (e.notification_type !== 'permission_prompt') process.exit(0); o.ev = 'ask'; break;
    case 'PermissionRequest':
      o.ev = 'ask';
      o.note = { Bash: 'Wants to run a command', PowerShell: 'Wants to run a command', Write: 'Wants to write ' + base(i.file_path), Edit: 'Wants to edit ' + base(i.file_path), WebFetch: 'Wants to open a web page', WebSearch: 'Wants to search the web', AskUserQuestion: 'Has a question for you' }[e.tool_name] || 'Needs your approval';
      break;
    case 'PostToolUse': case 'PostToolUseFailure': o.ev = 'ok'; break;
    case 'PreToolUse':
      if (['Agent', 'Task'].includes(e.tool_name)) { o.ev = 'assign'; o.to = plain(i.subagent_type); o.model = String(i.model || '') || (/-plus$/.test(i.subagent_type) ? 'opus-5.5' : ['friday', 'archy', 'treka', 'shield'].includes(o.to) ? 'opus-5' : ''); o.note = String(i.description || '').slice(0, 80); }
      else if (e.tool_name === 'AskUserQuestion') { o.ev = 'ask'; o.note = 'Has a question for you'; }
      else {
        o.ev = 'tool';
        o.note = { Read: 'Reading ' + base(i.file_path), Write: 'Writing ' + base(i.file_path), Edit: 'Editing ' + base(i.file_path), Bash: 'Running a command', PowerShell: 'Running a command', Grep: 'Searching the code', Glob: 'Looking for files', WebSearch: 'Searching the web', WebFetch: 'Reading a web page' }[e.tool_name] || 'Using ' + String(e.tool_name).slice(0, 30);
      }
      break;
    default: process.exit(0);
  }
  fs.appendFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'events.jsonl'), JSON.stringify(o) + '\n');
} catch { /* the office must never stop the work */ }
