# treeyeert

[Website](https://seventianyu.github.io/) · [Write a post](https://seventianyu.github.io/write.html) · [Upload Markdown](https://github.com/SevenTianyu/SevenTianyu.github.io/upload/main/content) · [Check publication](https://github.com/SevenTianyu/SevenTianyu.github.io/actions)

## Publish from the browser

1. Open **Write a post**, enter a title, choose Essays, Books or Tech, and write. Paste screenshots directly in the body or choose **Add images**. Edit the words in the first pair of brackets to describe each image.
2. Click **Download .md**. The file includes the images. The editor runs entirely in your browser and doesn’t save a copy when you close the tab.
3. Open **Upload Markdown** and drop the file into `content/`. Choose **Commit changes** on `main`. GitHub Pages builds and publishes automatically. The homepage shows the latest four posts. Writing lists them all.

To revise a post, choose **Open .md** in the editor. It accepts plain Markdown and its own downloads, including embedded images. Edit, download and upload again with the **same filename** to preserve shared links. Check that your browser did not append a number to the name. For small text changes you can also open the file under [content](content/) on GitHub and click the pencil.

Keep private drafts off GitHub. Even a file marked `published: false` is visible in the public repository and its history. To publish a local draft, open it in the editor, uncheck **Save as draft**, and download it again.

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
