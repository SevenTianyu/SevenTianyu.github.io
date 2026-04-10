<p align="center">
  <img src="./assets/wordmark.svg" alt="Human Bridge wordmark" width="720">
</p>

<h1 align="center">Human Bridge</h1>

<p align="center">
  A prompt-native personal page builder for warmer introductions, sharper research, and better reasons to reach out.
</p>

<p align="center">
  <a href="./index.html">Landing</a> |
  <a href="./studio.html">Studio</a> |
  <a href="./profile.html">Profile preview</a> |
  <a href="./docs/architecture.md">Architecture</a>
</p>

## What It Is

Human Bridge turns a compact biography into two things:

- An elegant personal page that feels composed even when the person has only a few public signals.
- A copy-ready prompt that asks the visitor why they want to connect, then helps their agent draft the right next artifact.

The project was inspired by a simple interaction pattern: a personal page with a button that copies a prewritten agent prompt. Human Bridge extends that into a product surface where anyone can provide a few personal signals and generate a more intentional page.

## Why It Exists

Most personal pages either become overbuilt portfolios or underwhelming link lists. Human Bridge aims for a smaller, more useful shape:

- Present the person with taste and restraint.
- Make sparse information feel intentional rather than empty.
- Help visitors state their purpose before they reach out.
- Turn browsing into action: interview outline, warm intro, hiring brief, collaboration note, or invitation draft.

## Current Prototype

This first version is a zero-dependency static prototype:

- `index.html` introduces the product and visual direction.
- `studio.html` lets a creator enter profile signals.
- `profile.html` renders a generated profile preview.
- `app.js` stores the profile locally and builds prompt variants.
- `docs/architecture.md` outlines the backend and LLM path.

No build step is required.

```bash
python3 -m http.server 4173
```

Then open:

```text
http://localhost:4173
```

## Design Direction

The visual language is intentionally quiet and editorial: warm black, paper tones, brass accents, large serif type, precise borders, and a single decisive action. It borrows the feeling of a gallery index without copying the density of a portfolio page.

The target is not "more content." The target is a better connective surface.

## Prompt Behavior

The copied prompt follows this sequence:

1. Ask the visitor why they want to connect.
2. Use the creator's profile as context.
3. Choose the right output format based on the visitor's purpose.
4. Draft a useful next artifact in the selected tone.

Current prompt styles:

- Editorial
- Warm intro
- Operator
- Interviewer

## Next Build

The natural next step is to replace the in-browser profile shaping with a backend pipeline:

- Parse raw user inputs into structured profile JSON.
- Use an LLM to write page sections without inventing details.
- Generate multiple prompt variants.
- Publish a shareable page at a stable slug.
- Add auth, private drafts, and deployment.

Human Bridge should make it easier to show yourself without performing, and easier to reach out without being vague.
