# treeyeert

[Website](https://seventianyu.github.io/) · [Write a post](https://seventianyu.github.io/write.html) · [Upload Markdown](https://github.com/SevenTianyu/SevenTianyu.github.io/upload/main/content) · [Check publication](https://github.com/SevenTianyu/SevenTianyu.github.io/actions)

## Publish with Codex

Use the [treeyeert-publish skill](.agents/skills/treeyeert-publish/SKILL.md) with a title and manuscript. To republish a piece from another platform, include its original publication date. Ask for a preview to keep the draft local, or explicitly ask to publish. For an update, include the existing link. The skill writes a summary, prepares the cover and its alternative text, and checks that the writer can reopen the Markdown. Only an authorized GitHub user can push a post.

The scripts run from this repository. Use `npm ci` and a Playwright Chromium installation, or set `CHROMIUM_PATH`. A local preparation run uses `node scripts/prepare-post.mjs body.md details.json`. For an edit, append `--update Original.md`. The [skill instructions](.agents/skills/treeyeert-publish/SKILL.md) describe the input format. This step writes files locally without pushing them.

After `npm run build`, run `node scripts/check-post.mjs Original.md` to verify a post with a site PNG. Add `--live` after Pages deploys to check the public article, writer index, social tags and cover with anonymous Twitterbot requests.

## English and Chinese editions

The public site has two sets of static pages. The original English links still work. [中文](https://seventianyu.github.io/zh/) opens the Chinese edition. Use **中文** or **EN** in the header to switch between paired pages, including the same article. Links keep the current language as you browse. The Writing page also carries over the category and sort order.

Keep one English entry in `content/` and put its Simplified Chinese edition under `zh/content/` with the **same filename**. For example, `content/A_walk.md` pairs with `zh/content/A_walk.md`. Keep the published name even if either title changes. The online writer edits the English entry. Use Git or the publishing skill to maintain the translation. Edits to the English prose do not automatically update the Chinese text.

Use this front matter above the Chinese Markdown body.

```yaml
---
title: "山间散步"
source_order: 1797684518547
description: "走到岔路口时，山脊上的阳光刚好照到脚边。"
image_alt: "蓝色等高线勾勒出山坡，一条橘红色小径向上延伸。"
---
```

Copy the actual numeric `order` from the English file into `source_order`. Omit it only if the original has no order. This guards against pairing with a different post reusing a filename. Both versions share publication date, category and sort position. They share the original cover unless the Chinese file supplies its own `image`. For body images shared across languages, use site-root paths such as `/assets/posts/a-walk/view.webp` or the existing inline Markdown images.

Only the English entry goes into the writer index. The Chinese archive labels untranslated posts **（英文）** and links to the original. A missing, unpublished or draft original suppresses the translated page content and sharing tags. Deletion in the writer removes the English file only. Delete the corresponding translation from Git too if you want to remove its source.

Review imported Markdown before publishing. GitHub Pages runs Liquid in Markdown pages, even in code examples. Use `{% raw %}` and `{% endraw %}` around examples that need literal Liquid syntax.

After building, run `node scripts/check-post.mjs A_walk.md` and `node scripts/check-post.mjs A_walk.md --zh`. Repeat both with `--live` after deployment.

## Publish from the browser

1. Open [the online editor](https://seventianyu.github.io/write.html). Choose **Sign in with GitHub** and follow the instructions below. Only SevenTianyu can publish.
2. Enter a title, choose Essays, Books or Tech, and write. Paste screenshots directly in the body or choose **Add images**. Edit the words in the first pair of brackets to describe each image.
3. Check **Publication date**. New posts default to today in Beijing (UTC+8). For an older piece, choose the day it first appeared. The date sets the displayed day and reading order. Publishing starts as soon as you click **Publish**, even if you choose a future date.
4. Click **Publish**. The editor saves the Markdown and embedded images together in `content/` on `main`. A successful commit starts a GitHub Pages build. When Pages finishes, click **View post**.

The homepage shows the four newest posts by publication date. In [Writing](https://seventianyu.github.io/writing.html), choose **Newest** or **Oldest** to change the order. You can also filter by category. To correct a date, choose **Open published** in the editor, select the article, click **Edit post**, change **Publication date** and click **Publish changes**. The URL stays the same.

### Follow a deployment

After signing in, expand **GitHub Pages** below your account to see the four latest runs on `main`, their start times and durations. Select a run number for its [GitHub Actions](https://github.com/SevenTianyu/SevenTianyu.github.io/actions) details. **Refresh** checks the status manually.

After a publish, edit or deletion, the editor tracks that specific commit. It checks about every 10 seconds while the page is visible. A saved commit can still be waiting for GitHub, queued, building or deploying. **Live** appears only after GitHub reports success. If a deployment fails or is cancelled, open its run number to see why. A status lookup error does not mean the post needs to be submitted again.

During a deployment, the tab keeps the public commit ID and tracking start time in session storage so a reload can resume the check. This does not save your draft. After 15 minutes of waiting, use **Refresh** to check again.

New posts get their file name from the title. For example, **Hello, GitHub! 你好** becomes `Hello_GitHub_你好.md`. The editor preserves capitalization and combines runs of punctuation and spaces into one underscore. You can override the name or click **Use title** to follow the title again. For very long titles, only the file name is shortened to leave room for the GitHub Pages `.html` extension. The full title stays in the article.

To revise an article, choose **Open published**, select its title and click **Edit post**. Make your edits and click **Publish changes**. The file name is read-only while editing. The editor keeps the same link even when you change the title. To start a separate article, choose **New post**.

If you edited a local Markdown copy, first open the published article. Choose **Import .md** to load your changes into that article, review them, then click **Publish changes**. Opening a file in a blank editor uses **Publish as new** and asks for confirmation before creating a separate article.

The hosted editor loads posts through your signed-in session. The list uses the public titles from the latest Pages build and falls back to file names while a build is pending or the title index is unavailable. If loading fails, choose **Retry** to refresh the list. If the file has changed elsewhere, download your edits before reopening the latest version. The editor rejects conflicting writes.

### Delete a published post

Sign in to the hosted editor and choose **Open published**. Select the post and click **Delete…**. Check both the title and the file name before choosing **Delete post**. The editor checks the exact file version again. If it has changed, refresh the list and review it first.

The post disappears from the site when GitHub Pages finishes rebuilding. Its old link stops working. The deletion removes the Markdown file, including any embedded images. Earlier versions remain in Git history, and separately uploaded images stay in the repository. If the deleted post is open in the editor, the text stays in the tab as a local draft. Choose **Download .md** before leaving to keep that copy.

### Owner setup

1. Open [GitHub sign-in](https://treeyeert-writer.vercel.app/api/login) in your usual browser. On first use, choose **Continue to GitHub**. Sign in as SevenTianyu and create the private GitHub App with the suggested name.
2. Choose **Only select repositories**, select only **SevenTianyu.github.io** and install the app. Review the Contents read and write permission and authorize the app. If you cancel the installation, [reopen the same app](https://treeyeert-writer.vercel.app/api/install). If already installed, choose **Configure**, save the single repository selection and [sign in again](https://treeyeert-writer.vercel.app/api/login).
3. Look for **Signed in as SevenTianyu**. The editor remembers this browser for up to 30 days. Choose **Sign out** on a shared device. A new device, a cleared cookie or revoked authorization will require a new sign-in. You can [review or revoke GitHub access](https://github.com/settings/installations) at any time.

If you start signing in after writing, the editor opens a separate tab. Return to the original tab to finish your post. Signing in never publishes automatically.

The [original editor link](https://seventianyu.github.io/write.html) forwards to the [hosted editor](https://treeyeert-writer.vercel.app/). The [token editor](https://seventianyu.github.io/write.html?token) remains available as an optional fallback. It accepts a fine-grained token for this repository only and keeps it in page memory. Never put credentials in articles, source files, URLs or messages.

### Local drafts and manual upload

Use **Download .md** to save before leaving. **Save as draft** disables publishing. To finish later, choose **Open .md** and uncheck **Save as draft** when ready. Keep private drafts on your device. Even a file marked `published: false` is visible in the public repository and its history if uploaded manually.

You can also use [Upload Markdown](https://github.com/SevenTianyu/SevenTianyu.github.io/upload/main/content) to drop a file into `content/` and choose **Commit changes** on `main`. Use **Open published** in the editor when updating an existing file.

## Bring your own Markdown

Upload a plain UTF-8 file such as `2026-01-15-a-walk.md`. Start with a single title and leave a blank line before the body.

```markdown
# A walk

I took the long way home.
```

The default category is Essays. Choose unique names and avoid `index.md` and `README.md`. The site reads `date` first. For older files it can use the editor's timestamp in `order`, then a `YYYY-MM-DD-` filename prefix. Posts without a known date appear last in both directions. The original `order` breaks ties for posts published on the same day.

To set a date or category, put this optional header at the very top. You can omit the Markdown heading when setting `title` here.

```yaml
---
title: "Field notes"
category: Tech
date: "2020-04-05"
published: true
---
```

The editor embeds image data at the end of the file. Leave the reference definitions intact when editing. For technical posts, use `## Experiment appendix` on its own line to fold everything after it into a disclosure section.

## Link previews

Each article has a large Twitter/X card and Open Graph metadata in its HTML head. The title and URL follow the post automatically. Only the shared link uses the cover, so it does not appear above the article.

In the editor, expand **Link preview** to fill in any of the optional fields. In Markdown, keep each value on one line inside the existing front matter. For example, the current article uses these fields.

```yaml
description: "I moved the same example from my prompt into the conversation history. Across eight tasks, the model passed 64 of 64 runs, up from 47."
image: "/assets/social/same-text-different-roles.png"
image_alt: "Same text. Different roles. The model passed 47/64 runs with the example in the prompt and 64/64 with it in the conversation history. 8 tasks, 64 paired runs."
```

- Leave `description` blank to use the opening text, up to 160 characters. If there is no text, the title fills in.
- Leave `image` blank to use the [brand cover](assets/social/default.png). For a custom cover, upload a **1200 × 600** PNG, JPEG or WebP to [assets/social/](https://github.com/SevenTianyu/SevenTianyu.github.io/upload/main/assets/social), then use its path from the site root. A public HTTPS image URL also works. The editor saves this address. Images pasted in the body stay embedded in the Markdown and cannot serve as a social cover.
- Use `image_alt` to describe a custom cover. The title is the fallback. When replacing an image, use a new filename to help social networks refresh their cached copy.

Both PNGs are ready to publish. To redraw them after a design change, run `npm ci`, `npx playwright install chromium`, then `npm run social`. The generator renders the existing logo and contour SVGs locally with Libre Baskerville. Readers and social crawlers need no font downloads or JavaScript.

## Images

- For a few images, use the editor and upload one file. It accepts PNG, JPEG and WebP, resizes images to a maximum of 1,800 pixels on the long side and re-encodes them locally. Small PNGs stay lossless. Photos typically become WebP.
- For many images, upload the Markdown and the images together to `content/`. Use a unique filename like `trail-overlook.webp` and write `![The trail above the lake](trail-overlook.webp)` in the post. You can also put the file under `content/images/` and link to `images/trail-overlook.webp`. Match the capitalization exactly.
- Use PNG for sharp text and diagrams, WebP or JPEG for photos. Around 1,400 pixels wide works well for a 700-pixel reading column. Aim for a few hundred KB per photo. Embedded data adds about one third to the image size. GitHub limits browser uploads to 25 MiB per file.
- Check screenshots for private information before sharing. A local path such as `C:\Photos\lake.jpg` won’t work for visitors.

## Reading theme

The public site follows the browser’s color preference, including changes while you read. Use the sun or moon in the header to choose light or dark mode. The browser saves that choice locally across pages and visits. **Use system theme** in the footer clears it. With JavaScript disabled, the site still follows the browser.

The night palette lives in `_includes/night.css`. After editing `_includes/theme.js`, run `npm run theme:csp` and commit the updated layout. This keeps the article script policy limited to the exact theme script. `npm test` verifies the built HTML.

## Local preview

An exported project includes `dist/index.html`. Unzip the whole folder and open that file. To rebuild from source, install Node.js 22+ and either the `github-pages` gem or Docker. Run `npm run build` to generate `dist/` and `npm test` to verify a temporary set of posts. Create a draft with `npm run new -- "An afternoon"` or specify a custom name and category with `npm run new -- an-afternoon "An afternoon" Essays`. Change `published: false` to `published: true` to publish it.

Add `--date YYYY-MM-DD` when creating a draft to set its original publication date, as in `npm run new -- "An afternoon" --date 2020-04-05`.

GitHub Pages uses the built-in Jekyll build from the root of `main`. No custom workflow or local build is needed to publish. Settings live in `_config.yml`, page templates in `_layouts/` and `_includes/`, styles in `assets/style.css`. Run `npm run mountain` after editing the contour coordinates.

The offline editor supports writing, downloading and opening files. Publishing is available only in the top-level online editor. After editing the inline JavaScript, run `npm run writer:csp` to update its Content Security Policy hash. To run the optional browser tests, run `npm ci`, `npx playwright install chromium`, then `npm run test:publish`. The tests use synthetic credentials and simulated GitHub responses in an offline browser. Set `CHROMIUM_PATH` to use an existing Chromium executable for tests and cover generation.

## Maintaining the sign-in service

GitHub Pages serves the public site. The editor and its API run together on the production origin `https://treeyeert-writer.vercel.app`. GitHub's manifest flow registers a private GitHub App. The server checks the numeric account ID and repository ID, verifies the installation is scoped to just this site, and writes only Markdown files under `content/` on `main`. The login flow uses state and PKCE. Sign-out clears the secure HttpOnly cookie and removes the corresponding server record.

The Vercel project uses a private Blob store for app configuration, encrypted sessions and temporary upload parts. The server discards the app private key and webhook secret. The OAuth client secret stays in private storage. The browser receives an opaque session cookie. GitHub user tokens are encrypted in storage using the per-session browser secret. The session has a fixed 30-day limit even when the GitHub access token refreshes. Large uploads are split into pieces and cleaned up on completion. Incomplete uploads have a one-day storage TTL, with expiry processed daily.

Run `npm ci` and `npm test` inside `writer/` for the mocked server tests. Run `node writer/prepare.mjs` at the repository root to copy the checked editor into `writer/public/index.html` before deploying the `writer/` directory to the existing Vercel project. This directory is excluded from the Pages build. Changes to the editor or API require a separate Vercel deployment. The article publishing workflow needs only GitHub Pages.
