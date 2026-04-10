# Human Bridge Architecture

Human Bridge is a prompt-native personal page builder. The current repository ships a static prototype so the product can be reviewed without a build step. The intended production system adds a backend parser and LLM generation layer.

## Product Loop

1. The creator enters a small set of personal signals.
2. The system normalizes those signals into a structured profile.
3. A page writer turns the profile into a restrained public page.
4. A prompt writer creates several copy-ready agent prompts.
5. The visitor chooses a style, copies the prompt, and gives it to their agent.
6. The agent asks the visitor why they want to connect, then drafts the right next artifact.

## Future Backend Shape

```text
POST /api/profile/parse
raw creator inputs -> structured profile JSON

POST /api/profile/generate
structured profile JSON -> page copy, sections, prompt variants, theme hints

GET /p/:slug
published Human Bridge profile page
```

## Data Model

```json
{
  "name": "Tianyu",
  "headline": "AI builder exploring better ways for people to meet, ask, and collaborate.",
  "location": "San Francisco Bay Area / Beijing time friendly",
  "summary": "Short personal context.",
  "proof": ["Built AI product experiments", "Researches agent workflows"],
  "interests": ["AI-native software", "thoughtful introductions"],
  "intents": ["Interview me", "propose a collaboration"],
  "links": ["GitHub: https://github.com/SevenTianyu"],
  "style": "editorial"
}
```

## LLM Responsibilities

- Separate facts from narrative emphasis.
- Preserve sparsity instead of inventing details.
- Offer multiple tones for the copy prompt.
- Ask intent before drafting outreach material.
- Generate artifacts that are useful outside the page: interview guides, intro notes, invite emails, recruiter briefs, and collaboration proposals.

