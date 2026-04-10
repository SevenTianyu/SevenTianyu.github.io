const locale = document.documentElement.lang.toLowerCase().startsWith("zh") ? "zh-CN" : "en";

function listFromText(value) {
  return String(value || "")
    .split(/\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}

const localeConfig = {
  en: {
    storageKey: "human-bridge-profile-en",
    messages: {
      copied: "Copied",
      promptCopied: "Prompt copied"
    },
    contextLabels: {
      name: "Name",
      headline: "One-line identity",
      location: "Location or context",
      summary: "About",
      proof: "Signals and proof points",
      interests: "Interests",
      intents: "Preferred connection modes",
      links: "Public links or handles",
      notProvided: "Not provided"
    },
    promptStyles: {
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
    },
    sampleProfile: {
      name: "Tianyu",
      headline: "AI builder exploring better ways for people to meet, ask, and collaborate.",
      location: "San Francisco Bay Area / Beijing time friendly",
      summary: "I like turning fuzzy product ideas into crisp prototypes, especially where AI changes how people gather information, make decisions, or form relationships.",
      proof: "Built multiple AI product experiments. Researches agent workflows. Writes long-form thinking about technology and human connection.",
      interests: "AI-native software, personal knowledge systems, creator tools, interviews, thoughtful introductions",
      intents: "Interview me, invite me to brainstorm, propose a collaboration, ask for product feedback",
      links: "GitHub: https://github.com/SevenTianyu\nWebsite: coming soon",
      style: "editorial"
    }
  },
  "zh-CN": {
    storageKey: "human-bridge-profile-zh-CN",
    messages: {
      copied: "已复制",
      promptCopied: "提示词已复制"
    },
    contextLabels: {
      name: "姓名",
      headline: "一句话身份",
      location: "地点或协作时区",
      summary: "介绍",
      proof: "经历与证明信号",
      interests: "兴趣方向",
      intents: "适合联系我的方式",
      links: "公开链接或账号",
      notProvided: "未提供"
    },
    promptStyles: {
      editorial: {
        label: "编辑感",
        instruction: "用克制、敏锐、高信息密度的编辑式语气写作。要有品位，但不要故作华丽。"
      },
      warm: {
        label: "温暖介绍",
        instruction: "用真诚、自然、易于发送给真人的语气写作，让内容读起来有人味。"
      },
      operator: {
        label: "操盘视角",
        instruction: "用直接、懂业务、重结果的语气写作，优先给出具体下一步和清晰取舍。"
      },
      interviewer: {
        label: "采访者",
        instruction: "用好奇、善于追问的采访语气写作，尽量提出有角度、不表面的切入点。"
      }
    },
    sampleProfile: {
      name: "天宇",
      headline: "AI 产品构建者，持续探索人与人如何更好地认识、提问与协作。",
      location: "旧金山湾区 / 北京时间友好",
      summary: "我喜欢把模糊的产品想法快速做成清晰原型，尤其是 AI 改变信息获取、判断和建立关系方式的场景。",
      proof: "做过多个 AI 产品实验。长期研究 agent 工作流。持续写技术、产品和人与连接相关的长文。",
      interests: "AI 原生软件，个人知识系统，创作者工具，访谈，克制而有效的介绍方式",
      intents: "采访我，邀请我一起 brainstorm，提出合作，找我聊产品反馈",
      links: "GitHub: https://github.com/SevenTianyu\n网站：即将上线",
      style: "editorial"
    }
  }
}[locale];

const STORAGE_KEY = localeConfig.storageKey;
const promptStyles = localeConfig.promptStyles;
const sampleProfile = localeConfig.sampleProfile;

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
  const labels = localeConfig.contextLabels;
  const rows = [
    [labels.name, profile.name],
    [labels.headline, profile.headline],
    [labels.location, profile.location],
    [labels.summary, profile.summary],
    [labels.proof, listFromText(profile.proof).map((item) => `- ${item}`).join("\n")],
    [labels.interests, listFromText(profile.interests).map((item) => `- ${item}`).join("\n")],
    [labels.intents, listFromText(profile.intents).map((item) => `- ${item}`).join("\n")],
    [labels.links, listFromText(profile.links).map((item) => `- ${item}`).join("\n")]
  ];

  return rows
    .map(([label, value]) => `## ${label}\n${value || labels.notProvided}`)
    .join("\n\n");
}

function buildPrompt(profile, styleKey) {
  const style = promptStyles[styleKey] || promptStyles.editorial;

  if (locale === "zh-CN") {
    return `你将帮助一位访客与 ${profile.name} 建立联系。

先不要直接生成内容。先问访客：
“你为什么想和 ${profile.name} 建立联系？”

如果有必要，可以给几个例子：
- 邀请 TA 分享、授课或做交流
- 采访 TA
- 探索合作机会
- 招聘或评估 TA
- 请 TA 提供产品反馈
- 写一段温暖的引荐或开场
- 出于好奇进一步了解 TA

访客回答后，再基于下面的资料生成最有帮助的下一份材料。请根据对方意图选择最合适的格式，比如：采访提纲、联系邮件、合作提案、招聘评估简报、研究备忘录，或者一组真正有判断的问题。

本次输出风格：
${style.label}：${style.instruction}

规则：
- 内容必须具体，并严格基于资料。
- 区分已确认事实与合理推断。
- 如果访客意图太宽，只追问一个澄清问题。
- 输出要足够实用，让访客可以直接拿去行动。

人物资料：

${profileContext(profile)}`;
  }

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

function showToast(message = localeConfig.messages.copied) {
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
      showToast(localeConfig.messages.promptCopied);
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
