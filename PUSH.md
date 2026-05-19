# How to publish this to meanmod3/ada-bible-church

Everything is ready locally. The repo is at `C:\Users\ben12\ada-bible-mirror`
on the local branch `master` with 4 commits. These steps create the GitHub
repo, push, and enable GitHub Pages.

## 1. Authenticate gh CLI

```powershell
gh auth login
```

- Choose **GitHub.com**.
- Choose **HTTPS** (or SSH if you've set up keys for `meanmod3`).
- When asked, log in via browser as the account that owns (or can create
  repos in) `meanmod3`.

Verify:

```powershell
gh auth status
```

## 2. Create the public repo and push

From `C:\Users\ben12\ada-bible-mirror`:

```powershell
cd C:\Users\ben12\ada-bible-mirror

gh repo create meanmod3/ada-bible-church `
  --public `
  --source=. `
  --remote=origin `
  --description "Independent content audit + AI-search runbook for adabible.org (Ada Bible Church). Polite Playwright crawler + Astro report site." `
  --push
```

This:
- Creates the public repo under `meanmod3`
- Adds `origin` → `https://github.com/meanmod3/ada-bible-church.git`
- Pushes all local commits

## 3. Enable GitHub Pages (Actions mode)

```powershell
gh api -X POST /repos/meanmod3/ada-bible-church/pages `
  -f "build_type=workflow" `
  -F "source[branch]=main" `
  -F "source[path]=/"
```

If the repo's default branch is `master` rather than `main` after the push,
either:

```powershell
# Option A: rename the default branch to main (recommended)
git branch -m master main
git push -u origin main
gh api -X PATCH /repos/meanmod3/ada-bible-church -f default_branch=main
git push origin --delete master
```

Or update `.github/workflows/deploy.yml` to trigger on `master`:

```yaml
on:
  push:
    branches: [master]
```

## 4. Trigger the first deploy

The `deploy.yml` workflow triggers automatically on push to `main`. If you
need to kick it manually:

```powershell
gh workflow run deploy.yml
gh run watch
```

After the workflow completes, the site will be live at:

**https://meanmod3.github.io/ada-bible-church/**

## 5. Verify

```powershell
# Quick health check (200 OK + non-empty body)
curl -sI https://meanmod3.github.io/ada-bible-church/

# Visit in browser
gh browse
```

## 6. (Optional) Wire the quarterly recrawl

The `recrawl.yml` workflow already runs on cron, but it needs permissions to
open PRs. Confirm under repo Settings → Actions → General → "Workflow
permissions" that **Read and write permissions** is selected and **Allow GitHub
Actions to create and approve pull requests** is checked.

You can manually trigger the first run to confirm it works:

```powershell
gh workflow run recrawl.yml -f max_pages=175 -f max_depth=2
gh run watch
```

This will:
1. Re-crawl adabible.org with the current crawler
2. Regenerate `mirror/` artifacts
3. Open a PR with the diff
4. Merging that PR triggers `deploy.yml`, which republishes the site

---

## Recap of what gets published

- **Repo (public):** crawler source, tests, mirror data, audit, site source
- **GitHub Pages site:** Overview / Findings / Dev Runbook / Data
- **Workflows:**
  - `deploy.yml` — publishes the site on every site/mirror change
  - `recrawl.yml` — quarterly mirror refresh via PR
  - `test.yml` — runs the 74 crawler unit tests on push/PR

## What stays private

- Nothing in this repo touches `my.adabible.org` or any auth/account flow.
- The mirror contains only public adabible.org content.
- The disclosure banner ("Prepared for the engagement sponsor — Not
  affiliated with Ada Bible Church") appears on every page of the hosted
  site and at the top of the README.
