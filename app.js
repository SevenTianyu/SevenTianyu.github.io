const STORAGE_KEY = "human-bridge-profile";

const promptStyles = {
  editorial: {
    label: "Editorial",
    instruction: "Use a crisp, observant, high-signal editorial voice. Be elegant but not ornate."
  },
  warm: {
    label: "Warm intro",
    instruction: "Use a warm, generous, human voice. Make the output feel easy to send to a real person."
  },
  operator: {
    label: "Operator",
    instruction: "Use a direct, business-aware operator voice. Prefer concrete next steps and clear tradeoffs."
  },
  interviewer: {
    label: "Interviewer",
    instruction: "Use a curious interviewer voice. Surface thoughtful angles and non-obvious questions."
  }
};

const sampleProfile = {
  name: "Tianyu",
  headline: "AI builder exploring better ways for people to meet, ask, and collaborate.",
  location: "San Francisco Bay Area / Beijing time friendly",
  summary: "I like turning fuzzy product ideas into crisp prototypes, especially where AI changes how people gather information, make decisions, or form relationships.",
  proof: "Built multiple AI product experiments. Researches agent workflows. Writes long-form thinking about technology and human connection.",
  interests: "AI-native software, personal knowledge systems, creator tools, interviews, thoughtful introductions",
  intents: "Interview me, invite me to brainstorm, propose a collaboration, ask for product feedback",
  links: "GitHub: https://github.com/SevenTianyu\nWebsite: coming soon",
  style: "editorial"
};

function listFromText(value) {
  return String(value || "")
    .split(/\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function readProfile() {
  const params = new URLSearchParams(window.location.search);

  if (params.get("sample") === "1") {
    return { ...sampleProfile };
  }

  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    return stored ? { ...sampleProfile, ...stored } : { ...sampleProfile };
  } catch {
    return { ...sampleProfile };
  }
}

function writeProfile(profile) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
}

function formToProfile(form) {
  const data = new FormData(form);
  return {
    name: data.get("name") || sampleProfile.name,
    headline: data.get("headline") || sampleProfile.headline,
    location: data.get("location") || sampleProfile.location,
    summary: data.get("summary") || sampleProfile.summary,
    proof: data.get("proof") || sampleProfile.proof,
    interests: data.get("interests") || sampleProfile.interests,
    intents: data.get("intents") || sampleProfile.intents,
    links: data.get("links") || sampleProfile.links,
    style: data.get("style") || "editorial"
  };
}

function profileContext(profile) {
  const rows = [
    ["Name", profile.name],
    ["One-line identity", profile.headline],
    ["Location or context", profile.location],
    ["About", profile.summary],
    ["Signals and proof points", listFromText(profile.proof).map((item) => `- ${item}`).join("\n")],
    ["Interests", listFromText(profile.interests).map((item) => `- ${item}`).join("\n")],
    ["Preferred connection modes", listFromText(profile.intents).map((item) => `- ${item}`).join("\n")],
    ["Public links or handles", listFromText(profile.links).map((item) => `- ${item}`).join("\n")]
  ];

  return rows
    .map(([label, value]) => `## ${label}\n${value || "Not provided"}`)
    .join("\n\n");
}

function buildPrompt(profile, styleKey) {
  const style = promptStyles[styleKey] || promptStyles.editorial;

  return `You are about to help someone connect with ${profile.name}.

First, do not draft anything yet. Ask the visitor:
"What do you want to connect with ${profile.name} for?"

Offer a few examples if helpful:
- invite them to speak or teach
- interview them
- explore a collaboration
- recruit or evaluate them
- ask for product feedback
- write a warm introduction
- understand them out of curiosity

After the visitor answers, use the profile context below to produce the most useful next artifact. Choose the format based on their intent: interview outline, outreach email, collaboration proposal, recruiter brief, diligence memo, or thoughtful question list.

Style for this run:
${style.label}: ${style.instruction}

Rules:
- Be specific and grounded in the profile context.
- Separate confirmed facts from reasonable inferences.
- Ask one clarifying question if the visitor's intent is too broad.
- Keep the output useful enough that the visitor can act on it immediately.

Profile context:

${profileContext(profile)}`;
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand("copy");
  textarea.remove();
}

function showToast(message = "Copied") {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("is-visible");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.remove("is-visible"), 1800);
}

function setText(id, value) {
  const node = document.getElementById(id);
  if (node) node.textContent = value || "";
}

function fillList(id, items) {
  const node = document.getElementById(id);
  if (!node) return;
  node.innerHTML = "";
  items.forEach((item) => {
    const li = document.createElement("li");
    li.textContent = item;
    node.appendChild(li);
  });
}

function bindPromptButtons(getProfile) {
  document.querySelectorAll("[data-copy-prompt]").forEach((button) => {
    button.addEventListener("click", async () => {
      const select = document.querySelector("[data-style-select]");
      const profile = getProfile();
      const styleKey = select?.value || profile.style || "editorial";
      await copyText(buildPrompt(profile, styleKey));
      showToast("Prompt copied");
    });
  });
}

function initStudio() {
  const form = document.getElementById("profileForm");
  if (!form) return;

  const stored = readProfile();
  Object.entries(stored).forEach(([key, value]) => {
    const field = form.elements[key];
    if (field) field.value = value;
  });

  const updatePreview = () => {
    const profile = formToProfile(form);
    writeProfile(profile);
    setText("studioPreviewName", profile.name);
    setText("studioPreviewHeadline", profile.headline);
    setText("studioPreviewSummary", profile.summary);
  };

  form.addEventListener("input", updatePreview);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    updatePreview();
    window.location.href = "profile.html";
  });

  bindPromptButtons(() => formToProfile(form));
  updatePreview();
}

function initProfile() {
  const profile = readProfile();

  setText("profileName", profile.name);
  setText("profileHeadline", profile.headline);
  setText("profileLocation", profile.location);
  setText("profileSummary", profile.summary);
  fillList("profileProof", listFromText(profile.proof));
  fillList("profileInterests", listFromText(profile.interests));
  fillList("profileIntents", listFromText(profile.intents));
  fillList("profileLinks", listFromText(profile.links));

  const styleSelect = document.getElementById("profileStyle");
  if (styleSelect) styleSelect.value = profile.style || "editorial";

  bindPromptButtons(() => profile);
}

const page = document.body.dataset.page;
if (page === "studio") initStudio();
if (page === "profile") initProfile();

