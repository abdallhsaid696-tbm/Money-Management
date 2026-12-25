// The only way the team commits. The commit belongs to the Owner's Git account,
// and docs/COMMITS.md records which agent did the work.
//
// node tools/commit.mjs --task T-012 --message "Add safe to spend calculation" \
//   --by engy --model sonnet --tested tats --reviewed treka,shield --files src/server/core/cycle.js tests/cycle.test.js
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOG = 'docs/COMMITS.md';
const TEAM = { owner: 'Owner', jarvis: 'Jarvis', friday: 'Friday', archy: 'Archy', engy: 'Engy', picasso: 'Picasso', tats: 'Tats', shield: 'Shield', treka: 'Treka' };
const stop = (m) => { console.error('Not committed: ' + m); process.exit(1); };
const git = (...a) => { const r = spawnSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 64e6 }); if (r.error) stop('Git is not available.'); return { ok: r.status === 0, out: r.stdout.trimEnd(), err: r.stderr.trim() }; };

// ---- read the options
const o = { files: [] }; let key = '';
for (const a of process.argv.slice(2)) {
  if (a.startsWith('--')) { key = a.slice(2); if (key !== 'files') o[key] = ''; } else if (key === 'files') o.files.push(a); else if (key) o[key] = a;
}
const people = (v) => (v || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
const by = people(o.by), tested = people(o.tested), reviewed = people(o.reviewed), model = (o.model || '').toLowerCase();
for (const p of [...by, ...tested, ...reviewed]) if (!TEAM[p]) stop(`"${p}" is not in the team.`);
if (!/^(T-\d{3,}|SETUP)$/.test(o.task || '')) stop('--task must look like T-012, or SETUP for the first commit.');
if (!o.message || o.message.length > 100 || /[\r\n]/.test(o.message)) stop('--message must be one line of up to 100 characters.');
if (/co-authored-by|generated with|claude-session/i.test(o.message)) stop('commits carry only the Owner\'s name.');
if (by.length !== 1) stop('--by needs one name. One task, one agent.');
const agentWork = by[0] !== 'owner';
if (agentWork && !['haiku', 'sonnet', 'opus-5', 'opus-5.5'].includes(model)) stop('--model must be haiku, sonnet, opus-5 or opus-5.5.');
if (agentWork && !reviewed.length) stop('--reviewed is missing. Every task needs a review.');
if (reviewed.includes(by[0]) || tested.includes(by[0])) stop('nobody tests or reviews their own work (SECURITY T5).');
if (!o.files.length) stop('--files is missing. List the files of this task.');

// ---- the Owner's identity
if (!git('rev-parse', '--git-dir').ok) stop('this folder is not a Git repository yet. Run: git init');
// Cloud sessions: GIT_AUTHOR_NAME and GIT_AUTHOR_EMAIL come from the environment's variables. On a computer: git config.
const name = process.env.GIT_AUTHOR_NAME || git('config', 'user.name').out, email = process.env.GIT_AUTHOR_EMAIL || git('config', 'user.email').out;
if (!name || !email) stop('the Owner must set his GitHub name and email first. See START-HERE.md.');
if (/anthropic|claude/i.test(name + email)) stop('Git is set to Claude\'s name, not the Owner\'s. In a cloud session, the Owner adds GIT_AUTHOR_NAME and GIT_AUTHOR_EMAIL to the environment. See START-HERE.md.');
Object.assign(process.env, { GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: email });

// ---- only this task's files
const already = git('diff', '--cached', '--name-only').out;
if (already) stop('other files are already staged: ' + already.split('\n').join(', '));
const undo = (m) => { git('rev-parse', '--verify', 'HEAD').ok ? git('reset', '-q') : git('rm', '-r', '-q', '--cached', '.'); if (before === null) fs.rmSync(path.join(root, LOG), { force: true }); else fs.writeFileSync(path.join(root, LOG), before); stop(m); };
const file = path.join(root, LOG);
const before = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
const added = git('add', '-A', '--', ...o.files);
if (!added.ok) undo(added.err);
const changes = git('-c', 'core.quotePath=false', 'diff', '--cached', '--name-status', '--no-renames').out.split('\n').filter(Boolean).map((l) => l.split('\t')).filter(([, f]) => f !== LOG);
if (!changes.length) undo('these files have no changes.');

// ---- secrets and private data
const luhn = (s) => { let t = 0; [...s].reverse().forEach((c, i) => { let d = +c; if (i % 2) { d *= 2; if (d > 9) d -= 9; } t += d; }); return t % 10 === 0; };
for (const [st, f] of changes) {
  if (st === 'D') continue;
  if (/(^|\/)(\.clasprc\.json|\.clasp\.json|\.env[^/]*)$|^private\/|\.(xlsx|xlsm|csv)$/i.test(f)) undo(`${f} is private and must stay out of Git.`);
  if (/^(design-pack|office\/vendor)\//.test(f) || /\.(png|jpe?g|webp|ico|woff2?)$/i.test(f)) continue;
  const text = git('show', ':' + f).out;
  if (/AIza[\w-]{30,}|sk-[\w-]{20,}|ya29\.[\w-]{20,}|gh[pousr]_\w{30,}|github_pat_\w{30,}|-----BEGIN [A-Z ]*PRIVATE KEY/.test(text)) undo(`${f} seems to contain a key or token.`);
  if (/docs\.google\.com\/spreadsheets\/d\/[\w-]{25,}|script\.google\.com\/macros\/s\/[\w-]{25,}/.test(text)) undo(`${f} contains a private Google link.`);
  if ((text.match(/\b\d{4}([ -]?)\d{4}\1\d{4}\1\d{4}\b/g) || []).some((m) => luhn(m.replace(/\D/g, '')))) undo(`${f} seems to contain a card number.`);
}

// ---- was this agent really given this task on this model?
let proven = !agentWork;
try {
  for (const l of fs.readFileSync(path.join(root, 'office/events.jsonl'), 'utf8').split('\n')) {
    if (!l.includes('"assign"')) continue;
    const e = JSON.parse(l); if (e.ev === 'assign' && e.to === by[0] && e.model === model && new RegExp(`\\b${o.task}\\b`).test(e.note)) proven = true;
  }
} catch {}
if (by[0] === 'jarvis') proven = true;

// ---- write the log. A commit cannot contain its own code, so the next one fills it in.
const START = '# Commits\n\nEvery commit is made from the Owner\'s GitHub account. This file records which agent did the work. Newest first.\nWritten by `tools/commit.mjs`. Do not edit by hand.\n\n<!-- newest -->\n';
let log = before || START;
if (log.includes('Commit: latest')) log = log.replace('Commit: latest', 'Commit: `' + (git('log', '-1', '--format=%h', '--', LOG).out || 'unknown') + '`');
const n = 'C-' + String((log.match(/^## C-\d+/gm) || []).length + 1).padStart(4, '0');
const list = (s, label) => { const f = changes.filter(([x]) => x[0] === s).map(([, x]) => '`' + x + '`'); return `- ${label}: ${f.length ? f.slice(0, 20).join(', ') + (f.length > 20 ? ` and ${f.length - 20} more` : '') : 'none'}\n`; };
const names = (a) => a.map((p) => TEAM[p]).join(', ') || 'none';
const when = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', dateStyle: 'medium', timeStyle: 'short' }).format(new Date());
const entry = `\n## ${n} · ${o.task} · ${o.message}\n\n- Done by: **${TEAM[by[0]]}**${agentWork ? ` on ${model}` : ''}${proven ? '' : ' (not confirmed by the activity record)'}\n- Tested by: ${names(tested)}\n- Reviewed by: ${names(reviewed)}\n- Date: ${when}\n- Commit: latest\n` + list('A', 'Created') + list('M', 'Updated') + list('D', 'Deleted');
fs.writeFileSync(file, log.replace('<!-- newest -->\n', () => '<!-- newest -->\n' + entry));
if (!git('add', '--', LOG).ok) undo('the log could not be saved.');
// a cloud session signs with Claude's key, which would not match the Owner's name
const sign = process.env.CLAUDE_CODE_REMOTE ? ['-c', 'commit.gpgsign=false'] : [];
const done = git(...sign, 'commit', '-q', '-m', `${o.task}: ${o.message}`);
if (!done.ok) undo(done.err || 'Git refused the commit.');
console.log(`${n} committed as ${git('log', '-1', '--format=%an <%ae>, %h').out}\n` + list('A', 'Created') + list('M', 'Updated') + list('D', 'Deleted') + (proven ? '' : 'Note: no record of this agent getting this task on this model.\n'));
