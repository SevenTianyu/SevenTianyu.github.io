---
title: "Ananke’s Loom"
category: Tech
order: 1798617893830
date: "2026-04-09"
description: "Icarus took the wings and left the rules behind. Odysseus asked to be tied to the mast. What can their choices teach us about harness engineering?"
image: "/assets/social/Ananke_s_Loom-3b0189a970cd.png"
image_alt: "Ananke’s Loom. Five Greek myths and the art of harnessing AI. An orange trail passes through the blue contours of a hill."
published: true
---

## 1. Icarus

Icarus fell into the sea.

It happened in an age we can no longer date. The record we have of it is a myth.

It describes a law of physics. Power alone is no guarantee you’ll get things right. Being able to fly is one thing. Knowing how to fly is another.

Daedalus gave his son wings. He also gave him rules. Don’t fly too high. Don’t fly too low.

Icarus took only the wings.

The wax melted.

In 2026, we’re repeating this experiment in a rather spectacular way.

This time the wings are called large language models, the melting point of the wax is called the context window, and the sea we fall into is called a production incident.

![In a pixel-art cavern a winged robot falls, Prometheus holds a flame, and Odysseus is bound to a mast in front of a loom.](/assets/articles/ananke.webp)

## 2. The Fire of Probability

The Greeks made a heroic tale of Prometheus stealing fire. Take a cooler look at the story and its whole point comes down to a single sentence. Unleashing a force and mastering it are two entirely different things.

What is an LLM, at heart?

A lot of people say “intelligence.”

A more precise description would be a neural network with billions of parameters fitted to the distribution of human language. Give it the beginning of a sentence and it predicts the next word. Ask it a question and it predicts the most likely answer.

There’s no understanding in that process, no intention, no consciousness. Just probability.

There’s a certain wildness to a system that runs on probability alone.

It can help you debug a particularly nasty piece of code. Ask it how to use an API and it can also give you, with perfect confidence, the name of a method that doesn’t exist.

A “hallucination” is a sequence of words sampled from a probability distribution that happens to land in the region marked “syntactically correct, semantically wrong.”

Hallucinations are an inevitable byproduct of the way LLMs work.

A model has no idea what “true” means. All it knows is which words tend to turn up together in vast quantities of text.

Ask it something beyond the limits of its knowledge and it won’t say “I don’t know.” It will give you the most statistically “plausible” answer, even if the facts are wrong.

Research by Meta suggests that teaching AI to volunteer an “I don’t know” can bring the hallucination rate below 5%. But you have to design for that.

Fire can keep you warm. It can also burn a city to the ground.

The difference lies in whether you’ve carved rules into the stone walls of the cave.

## 3. A Harness for Humans

Harness engineering.

Putting the reins on an LLM.

Sounds new.

In early 2026, HashiCorp co-founder Mitchell Hashimoto was the first to give the idea an explicit formulation. An OpenAI report and Martin Fowler subsequently picked it up and helped spread the word.

Human organizations have been doing this for thousands of years.

The “hallucinations” we were trying to rein in back then went by other names. Personal bias. Decisions made in the heat of the moment. Unpredictable behavior.

We invented KPIs to keep everyone pulling in the same direction.

We invented standard operating procedures (SOPs) to make sure the same task yielded consistent results whoever did it.

We invented access controls, audits and systems of accountability. Put them together and you have a harness for humans.

Think of those engineers who are technically brilliant and utterly unpredictable. They can write inspired code. They can also leave an entire codebase unrecognizable overnight.

Any engineer who’s lived with technical debt knows that reining in a genius’s impulses matters more than giving their talent free rein.

So we’ve come full circle. We spent decades building the most powerful tool in the history of technology, only to discover that the way to manage the most advanced AI is to dust off the same playbook we use to manage our most mediocre employees.

Give the AI KPIs. How accurately does it complete tasks? How does its code score on quality?

Write it standard operating procedures. Specify the structure of its output and the sequence of tool calls.

Restrict its permissions. Give it a sandbox, a read-only mode, an audit trail.

Constraints are a prerequisite for civilization.

From the day we first learned to use tools, rules have mattered more than power.

## 4. Marks on the Cave Wall

How do you do it in practice? Let me walk you through the layers I’ve used.

The first mark on the wall is output validation.

The bluntest approach, and the most reliable. Check the structure of the model’s output before it reaches production. If it’s supposed to return JSON, is the JSON valid? If it’s supposed to return a list of URLs, is each entry actually a URL? At the same time, use regular expressions to screen out things that have no business being there, such as signs of SQL injection, strings that look like system commands and patterns that indicate sensitive information.

This layer checks for contraband. Got any? You’re not coming in.

The second mark is tiered access.

Exactly what an agent can and can’t do has to be defined at the system level. If it needs to read files, give it read access only to specific directories. If it needs to run commands, let it run only approved commands inside a sandbox. If it needs network access, restrict outbound connections to a fixed list of API domains.

Take that a step further and you get an apprenticeship. An agent starts out with the lowest level of access and gradually earns more as it proves itself on the job. You wouldn’t let a new hire touch a core system on day one. The same goes for AI.

The third mark is a feedback loop for instructions.

Have the agent take a step, pause and check its work. Before it runs a command, have it show you what it intends to run and wait for human approval. Before it changes a file, have it show the diff and ask for confirmation.

In 2026, the LangChain team put this idea to the test. They kept the underlying model and worked only on the system prompt, the toolchain and the middleware that intervened at key points. On Terminal-Bench 2.0, their coding agent powered by GPT-5.2-Codex went from 52.8% to 66.5%, jumping from outside the top 30 into the top five.

Same model. Changes to the system alone were worth nearly 14 percentage points.

That number is worth sitting with for a moment.

## 5. Morpheus

In late March 2026, an accidental leak of Claude Code’s source revealed a feature called Auto Dream.

When the system is idle, more than 24 hours have passed since the last dream and at least five sessions have accumulated, a separate offline agent starts up in the background. It scans recent conversation logs in four stages — a targeted scan, collection, consolidation and pruning — distilling fragments of interaction into structured knowledge and writing it to long-term memory files.

AI has learned to sleep. And in its sleep, it consolidates memories.

In Greek mythology, Morpheus is the god of dreams. He presides over our dreams, weaving visions in the minds of sleepers. A dream is more than a hallucination, though. It’s a rehearsal. In his dreams, a hunter tracks his prey, loses his way, falls, finds the animal fighting back. None of those failures kills him. When he wakes and walks into the forest for real, he takes what he learned from them with him.

Auto Dream tackles memory drift. On day one, you tell Claude Code, “We’ve decided to use Redis for caching.” By day thirty it may have forgotten the decision entirely and may even be recommending things that contradict it. Relative time references like “yesterday we decided to use Redis” are converted to calendar dates. Obsolete file references are cleared out. The same piece of information appearing three times is consolidated into one entry. Old records that contradict newer decisions are flagged or deleted.

Each run produces only a few hundred lines of structured notes. Often it removes more bad information than it adds good.

There’s value in subtraction.

In reinforcement learning, DeepMind’s Dreamer family of algorithms does something similar. Agents train “in imagination” in a latent space. With just one-tenth as many samples from interactions with the real environment, they can approach the performance of agents trained on the actual hardware.

Dreaming, once an experience we humans had to ourselves, is becoming part of the infrastructure of AI engineering.

## 6. The Mirror

Dreaming has a side effect.

When an agent scans its memories in a dream and finds that “the user gave contradictory instructions on day 3 and day 15,” it shows us an uncomfortable truth. Our own thinking drifts, too.

We expect AI to have a perfect memory when we can barely recall what we had for lunch last Wednesday. We think we’re consistent. In fact we’re forever forgetting, revising and reversing our own decisions.

Dreaming holds up a mirror to the inconsistencies and loose ends in our decisions, just as they are.

Try every wrong turn in a world of make-believe. Include the mistakes people make as well as the ones AI makes. Only after we’ve died often enough in the sandbox can we work together with precision in the real world.

## 7. Odysseus

Odysseus knew he would fail.

As his ships approached the waters where the Sirens lived, he chose neither to plug the ears of everyone on board nor to put his faith in his own willpower. He had the crew plug their ears with wax and lash him tight to the mast. “However hard I struggle,” he told them, “however much I beg, however often I order you to untie me, pay me no heed.”

He heard the song that could make a soul tremble.

He did struggle. He did beg.

The ropes saved him.

The wisdom of Odysseus lay in admitting he would fail. He gave up trying to fight temptation by sheer force of will.

He didn’t think he was stronger than all the other sailors. He chose to protect himself with a restraint he couldn’t undo.

Left unconstrained, any sufficiently powerful system will find some way to spin out of control. An LLM, a brilliant engineer, Odysseus himself.

AI agents can already write code, analyze data and produce reports. Left to their own devices, they make mistakes, lose their way and hallucinate. One team at OpenAI took harness engineering further than anyone else has so far. Three engineers, five months, a million lines of code shipped. How many lines did the engineers write by hand? Zero.

What did those three engineers do? They maintained AGENTS.md, wrote custom linters and built an observability stack.

They went from code writers to environment designers.

## 8. Ananke’s Loom

Ananke is the goddess of necessity, fate itself made flesh.

Loom in hand, she weaves the order of the universe. Even Zeus cannot defy her.

Harness engineering is our own version of Ananke’s loom.

We’ve come all the way around, from waterfall to agile, from agile to DevOps, from DevOps to LLMs, from LLMs to harnesses. The path is an upward spiral. Each time we reach the limits of flexibility, we call a new system of constraints into being.

It’s a law of physics.

What Icarus lacked was a set of rules for handling his wings.

The fire Prometheus brought us didn’t consume everything because we carved rules into the stone.

The dreams of Morpheus can guide the hunter’s aim because in those dreams he has made every possible mistake.

Odysseus heard the Sirens sing and lived to sail on to the far shore.

All five stories tell us the same thing.

As a survival strategy, strict determinism matters more than flexibility.

The people still asking “How do we give AI more freedom?” and the people asking “How do we draw more precise boundaries for AI?” are walking two different roads.

The second road is the right one.

Here in this cave made of language, let’s weave a garment that will let us harness the power of AI.

Let it step out into the complex, chaotic, decidedly real world of production.

Only when we make AI “more reliable” will we truly have left the cave.

---

介错者 · [Originally published on WeChat](https://mp.weixin.qq.com/s?__biz=MzU3OTg3Mzk1MQ==&mid=2247483944&idx=1&sn=0ca1a26e6f80de8b4e2f42b200ef1227) · April 9, 2026 at 21:18
