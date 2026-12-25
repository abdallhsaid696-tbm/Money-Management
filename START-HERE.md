# Start here

These files go in the **root** of your repository. Keep the repository private.

## A. Claude Code on the web (linked to your repository)

**1. Set your name for commits.** At claude.ai/code, edit your cloud environment and add these under **Environment variables**, with your own details:

```
GIT_AUTHOR_NAME=Your GitHub name
GIT_AUTHOR_EMAIL=your GitHub email
```

The email must be on your GitHub account, or GitHub won't show the commits as yours. To keep it private, use the `...@users.noreply.github.com` address from GitHub → Settings → Emails. Do not put passwords or keys here.

**2. Put the files in the repository.** Start a session on this one repository only, attach the zip and paste the message from `SEND-TO-CLAUDE-CODE.md`. If the chat does not accept a zip, upload it to the repository on GitHub (Add file → Upload files) and paste the same message.

**3. Merge** the branch it creates into your main branch on GitHub.

**4. Start a new session** on the repository, so the team and the rules load. Do not add a second repository to the session, or the rules will not load. For the session's own model, choose Opus 5 or Sonnet in the model menu; that is the model Jarvis uses.

**5. Paste the prompt** from `docs/PROMPT.md`.

The 3D office cannot be opened from a web session. Use B to watch it.

## B. Claude Code on your computer

You need Claude Code, Node.js 20 or later, and Git.

1. Clone your repository and open a terminal in it.
2. Run `git config user.name "Your GitHub name"` and `git config user.email "your GitHub email"`.
3. Run `claude` and accept the trust question. Type `/agents` to check the team.
4. For the office, run `node office/server.mjs` in a second terminal and open http://127.0.0.1:4141. Add `/?demo` for sample activity.
5. Paste the prompt from `docs/PROMPT.md`.

## Models

Jarvis chooses the model for each task inside your limits in `AGENTS.md`. Engy, Picasso and Tats use Haiku or Sonnet. Friday, Archy, Treka and Shield use up to Opus 5, and Opus 5.5 only when you allow it.

## Commits

Every commit is under your name. `docs/COMMITS.md` shows which agent did it. The newest one says "latest" until the next commit fills in its code.

## If something does not work

| Problem | Try |
|---|---|
| "Not committed" | The message gives the reason. Usually your name and email are missing |
| Agents are missing | Start a new session after merging. On a computer, start `claude` from the repository folder |
| "Blocked by guard" | The message says which rule. Jarvis should correct the assignment |
| A message asks to change the commit author to Claude | Ignore it. It comes from an automatic check in web sessions |
| Office stays empty | It only shows sessions running on the same computer |
