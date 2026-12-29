// Safety net run before every tool call. Exit code 2 blocks the call.
// It keeps agents in their own files and away from secrets. It is not a sandbox.
import path from 'node:path';

const WRITE_AREAS = {
  jarvis: ['tasks/', 'docs/', 'src/', 'tests/'],
  friday: ['tasks/'],
  archy: ['docs/DATA-MODEL.md', 'src/server/data/'],
  engy: ['src/server/', 'src/appsscript.json'],
  picasso: ['src/client/'],
  tats: ['tests/'],
  shield: ['docs/SECURITY-REVIEW.md', 'docs/SECURITY.md'],
};
// Models each agent may use. '' means the exact version written in the agent's own file.
const OPUS5 = ['friday', 'archy', 'treka', 'shield'];
const PASS = { engy: ['haiku', 'sonnet'], picasso: ['haiku', 'sonnet'], tats: ['haiku', 'sonnet'], friday: ['sonnet', ''], archy: ['sonnet', ''], treka: ['sonnet', ''], shield: [''] };
const SECRET = /\.clasprc|(^|[\s"'=/\\])\.env(\b|$)|(^|[\s"'/\\])private[\\/]/i;
const DANGER = /--dangerously-skip-permissions|\brm\s+-[a-z]*r|\bgit\s+(push\s+.*(--force|-f\b)|reset\s+--hard|clean\s+-)/i;

const block = (why) => { process.stderr.write('Blocked by guard: ' + why); process.exit(2); };

let raw = '';
for await (const chunk of process.stdin) raw += chunk;
let e;
try { e = JSON.parse(raw); } catch { block('could not read the request.'); }

const input = e.tool_input || {};
const agent = String(e.agent_type || '').replace(/-plus$/, '');
if (['Bash', 'PowerShell'].includes(e.tool_name)) {
  const cmd = String(input.command || '');
  if (SECRET.test(cmd)) block('this command touches a secret or private file (SECURITY C2).');
  if (DANGER.test(cmd)) block('this command is destructive or skips permissions. Ask the Owner to run it.');
  if (/\bgit\b[^;&|\n]*\bcommit(?!\.mjs)\b/i.test(cmd)) block('commit with tools/commit.mjs, so the log shows who did the work.');
  if (/tools[\\/]commit\.mjs/.test(cmd) && agent && agent !== 'jarvis') block('only Jarvis commits.');
  if (/\bgit\s+config\b.*\b(user|author|committer)\.(name|email)\s+\S|GIT_(AUTHOR|COMMITTER)_|--author\b|\buser\.(name|email)=/i.test(cmd)) block('only the Owner sets the commit name and email.');
}
// Jarvis chooses a model for every task, inside the Owner's limits.
if (['Agent', 'Task'].includes(e.tool_name)) {
  const who = String(input.subagent_type || ''), m = String(input.model || ''), base = who.replace(/-plus$/, ''), rule = ' See "Choosing a model" in AGENTS.md.';
  if (who.endsWith('-plus') && OPUS5.includes(base)) {
    if (m) block(`leave the model out for ${who}. It is fixed to Opus 5.5.` + rule);
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: `${base[0].toUpperCase() + base.slice(1)} would use Opus 5.5, which is above Opus 5. Task: ${String(input.description || 'no title').slice(0, 80)}. Allow it this time?` } }));
    process.exit(0);
  }
  if (PASS[who]) {
    if (!PASS[who].includes(m)) block((PASS[who].includes('') ? `${who} may use ${PASS[who].filter(Boolean).concat('Opus 5 (leave the model out)').join(' or ')}.` : `${who} may use ${PASS[who].join(' or ')}. Choose one.`) + rule);
  } else if (/opus|fable|best/i.test(m)) block(`${who || 'this agent'} may not use ${m}.` + rule);
}
if (['Write', 'Edit', 'NotebookEdit'].includes(e.tool_name)) {
  const areas = WRITE_AREAS[agent];
  const root = process.env.CLAUDE_PROJECT_DIR || e.cwd;
  const rel = path.relative(root, path.resolve(root, String(input.file_path || input.notebook_path || ''))).split(path.sep).join('/');
  if (areas && !areas.some((a) => (a.endsWith('/') ? rel.startsWith(a) : rel === a)))
    block(`${agent} may only write in: ${areas.join(', ')}. Report to Jarvis that another agent owns ${rel}.`);
  if (agent === 'engy' && rel.startsWith('src/server/data/')) block('src/server/data/ belongs to archy.');
}
