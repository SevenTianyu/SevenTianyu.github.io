# treeyeert

[Website](https://seventianyu.github.io/) · [Write a post](https://seventianyu.github.io/write.html) · [Upload Markdown](https://github.com/SevenTianyu/SevenTianyu.github.io/upload/main/content) · [Check publication](https://github.com/SevenTianyu/SevenTianyu.github.io/actions)

## Publish from the browser

1. Open [the online editor](https://seventianyu.github.io/write.html). Choose **Connect GitHub** and follow the instructions below. Only SevenTianyu can publish.
2. Enter a title, choose Essays, Books or Tech, and write. Paste screenshots directly in the body or choose **Add images**. Edit the words in the first pair of brackets to describe each image.
3. Click **Publish**. The editor saves the Markdown and embedded images together in `content/` on `main`. A successful commit starts a GitHub Pages build. Look for **View post** when Pages finishes, or check [deployment progress](https://github.com/SevenTianyu/SevenTianyu.github.io/actions). The homepage shows the latest four posts. Writing lists them all.

Use **New post** to continue writing in the same tab. To revise an article, choose **Open published**, select its file, edit and click **Publish changes**. Keep the same filename to preserve links. A different name creates a separate article. If the file has changed elsewhere, download your edits before reopening the latest version. The editor rejects conflicting writes.

### Owner setup

Use the [fine-grained token form on GitHub](https://github.com/settings/personal-access-tokens/new?name=treeyeert%20publishing&target_name=SevenTianyu&contents=write&expires_in=90) while signed in as SevenTianyu. Choose a short expiration, **Only select repositories** and **SevenTianyu.github.io**. For repository permissions choose **Contents → Read and write**. Leave other permissions at their defaults. This permission can change files throughout the selected repository. Keep the token in a password manager and [revoke it on GitHub](https://github.com/settings/personal-access-tokens) if it is exposed or no longer needed.

Enter the token only on `https://seventianyu.github.io/write.html` under **Connect GitHub**. The editor checks the numeric GitHub account and repository IDs. GitHub enforces repository access on every write. Keep repository write access limited to the owner. The editor sends the credential directly to GitHub's API and keeps it in memory until you disconnect, reload or leave the page. Reconnect with the same token in a new session until it expires. Never put credentials in articles, source files, URLs or messages.

### Local drafts and manual upload

Use **Download .md** to save before leaving. **Save as draft** disables publishing. To finish later, choose **Open .md** and uncheck **Save as draft** when ready. Keep private drafts on your device. Even a file marked `published: false` is visible in the public repository and its history if uploaded manually.

You can also use [Upload Markdown](https://github.com/SevenTianyu/SevenTianyu.github.io/upload/main/content) to drop a file into `content/` and choose **Commit changes** on `main`. The editor treats a local file as a new post. Use **Open published** when updating an existing file.

## Bring your own Markdown

Upload a plain UTF-8 file such as `2026-01-15-a-walk.md`. Start with a single title and leave a blank line before the body.

```markdown
# A walk

I took the long way home.
```

The default category is Essays. A `YYYY-MM-DD-` filename prefix sorts plain posts by date. The editor sets a numeric `order` automatically. Files without either sort below dated posts in reverse filename order. Choose unique names and avoid `index.md` and `README.md`.

To set a category, put this optional header at the very top. You can omit the Markdown heading when setting `title` here.

```yaml
---
title: "Field notes"
category: Tech
published: true
---
```

The editor embeds image data at the end of the file. Leave the reference definitions intact when editing. For technical posts, use `## Experiment appendix` on its own line to fold everything after it into a disclosure section.

## Images

- For a few images, use the editor and upload one file. It accepts PNG, JPEG and WebP, resizes images to a maximum of 1,800 pixels on the long side and re-encodes them locally. Small PNGs stay lossless. Photos typically become WebP.
- For many images, upload the Markdown and the images together to `content/`. Use a unique filename like `trail-overlook.webp` and write `![The trail above the lake](trail-overlook.webp)` in the post. You can also put the file under `content/images/` and link to `images/trail-overlook.webp`. Match the capitalization exactly.
- Use PNG for sharp text and diagrams, WebP or JPEG for photos. Around 1,400 pixels wide works well for a 700-pixel reading column. Aim for a few hundred KB per photo. Embedded data adds about one third to the image size. GitHub limits browser uploads to 25 MiB per file.
- Check screenshots for private information before sharing. A local path such as `C:\Photos\lake.jpg` won’t work for visitors.

## Local preview

An exported project includes `dist/index.html`. Unzip the whole folder and open that file. To rebuild from source, install Node.js 22+ and either the `github-pages` gem or Docker. Run `npm run build` to generate `dist/` and `npm test` to verify a temporary set of posts. You can also create a draft with `npm run new -- an-afternoon "An afternoon" Essays`. Change `published: false` to `published: true` to publish it.

GitHub Pages uses the built-in Jekyll build from the root of `main`. No custom workflow or local build is needed to publish. Settings live in `_config.yml`, page templates in `_layouts/` and `_includes/`, styles in `assets/style.css`. Run `npm run mountain` after editing the contour coordinates.

The offline editor supports writing, downloading and opening files. Publishing is available only in the top-level online editor. After editing the inline JavaScript, run `npm run writer:csp` to update its Content Security Policy hash. To run the optional browser tests, install Playwright locally with `npm install --no-save playwright`, run `npx playwright install chromium`, then `npm run test:publish`. The tests use synthetic credentials and simulated GitHub responses in an offline browser. Set `CHROMIUM_PATH` to use an existing Chromium executable.
