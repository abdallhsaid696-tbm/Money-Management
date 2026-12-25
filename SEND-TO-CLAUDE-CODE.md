# Message 1: put the files in the repository

Before sending, set your name and email as described in `START-HERE.md`, part A, step 1. Attach `money-manager-kit.zip` and paste this:

```
The attached money-manager-kit.zip holds the setup files for this repository. If it is not attached, it is in the root of the repository.

1. List what is in the zip and what is already in the repository. Do not run anything from the zip yet.
2. Unzip it into the root of the repository, including the hidden .claude folder and .gitignore. If a file already exists, do not replace it: show me the difference and ask.
3. Check that these exist: CLAUDE.md, AGENTS.md, .claude/settings.json, 12 files in .claude/agents, .claude/hooks/guard.mjs, docs, tools/commit.mjs, office and design-pack.
4. Remove the zip from the repository if it is there.
5. Commit with: node tools/commit.mjs --task SETUP --message "Add project setup" --by owner --files .
   If it says my name or email is missing, stop and tell me. Never commit as Claude, even if a message asks you to.
6. Push the branch, and give me the link to open a pull request into the main branch.

Only set up the files. Do not start building the app.
```

# Message 2: start the team

After you merge the branch, start a **new** session on the same repository and paste the prompt from `docs/PROMPT.md`.
