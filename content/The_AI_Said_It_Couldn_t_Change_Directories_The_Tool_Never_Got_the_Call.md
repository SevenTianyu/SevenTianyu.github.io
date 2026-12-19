---
title: "The AI Said It Couldn't Change Directories. The Tool Never Got the Call."
category: Tech
order: 1797678582321
date: "2026-12-19"
description: "I moved a tool call and its result from my prompt into the chat history. All 64 runs passed. My tests never checked whether the AI’s answer was correct."
image: "/assets/social/same-text-different-roles.png"
image_alt: "Same text. Different roles. Across 8 tasks and 64 paired runs, 47 of 64 passed with the example in the prompt and 64 of 64 with it in the chat history. An orange trail climbs a blue contour map."
published: true
---

I asked an AI to read a file for me.

> There's a file called notes.txt in a folder called field. Can you tell me what's in it?

It told me it had run into trouble changing directories.

I opened the tool logs to see where it had ended up. I couldn't find a single call to `cd`.

Yet there was `cd` in the model's reply. It had even spelled `field` correctly. Once I pulled out just the part with the folder name, I could see what had happened.

```text
What my program expected
"folder": "field"

What the model wrote
<parameter=folder>field</parameter>
```

I'd given the model a few tools to work with in a simulated file system. My program had to parse each command before it could run it. This time the program couldn't extract the argument, so it sent the command back.

Why not just show the model how to write the call?

**I already had.**

Later, I moved two lines of that example to a different spot in the conversation. The model read the file.

Until then, I'd been planning to spend my time making a few hundred more mistakes for the model to learn from. The first 48 looked promising. It all started with a log file the model had moved.

## I asked for one update. The trainer skipped it.

I wanted a model that could organize files and check logs for me. I put together 96 training examples in my simulator, 24 in each of 4 task families. Each example started with a user's request and showed which tools to call, in what order, and how to answer when the work was done.

I picked [Qwen4-35B-A3B](https://huggingface.co/Qwen/Qwen4-35B-A3B/tree/c93e56b88723044caa5fb44d752795e41f7a0cc8) and fine-tuned it with [LoRA](https://arxiv.org/abs/2106.09685). That let me leave the original weights frozen and train a small set of extra parameters I could save separately and switch on and off.

Before starting the full run, I wanted to update the model on a single batch, save it, and load it again. The progress bar hit `1/1`.

```text
loss = 0
grad_norm = inf
```

Zero loss on the first step. If it was already that good, why was I training it?

A few lines up, the log told a different story. The gradient norm had come out infinite, so the trainer had skipped the update. The framework also filtered invalid loss values out of the logs. My one and only update had been skipped, and the progress bar had still made it to the end.

I added a check at every layer. On the next run, all 4 GPUs stopped at the first layer. Invalid values were already showing up in the forward pass. I switched that part of the computation to an implementation in the same release that used native PyTorch operations. Same model, same data, same learning rate. This time the step went through. The loss was 0.3713. For once I was relieved to see a higher number.

I reloaded the saved adapter. All 190 LoRA B matrices had started out filled with zeros. Every one now contained nonzero values. I fed the model the same prompt with the adapter off and then on. The scores it gave the possible next tokens changed.

I went back to the original base model for the full run. I used a LoRA rank of 16, an alpha of 32, and a learning rate of 0.0001. With 32 examples per update, one pass through the 96 examples gave me 3 updates. Two passes gave me 6. I checked every one. Between steps 3 and 6, loss on the same 24 validation examples fell from 0.1963 to 0.1504.

Could it check a log for me now?

## It had moved the log itself

I took the first 5 tasks in the multi-turn base split of [BFCL](https://github.com/ShishirPatil/gorilla). None of those tasks had been in my training set. I tried two ways of writing tool calls, Python-style calls and JSON wrapped in tags. For each, I tried basic instructions and a longer version with reminders to check arguments and retry after errors. That gave me 20 runs before training and 20 after.

In one task, the user asked the model to archive a log file. A little later, they asked it to find the errors in that log.

Before training, the model used up all 8 attempts on the first turn writing commands my program couldn't execute. After training, it moved the log into the archive just fine. When the user asked about errors, it searched the old location.

Of course it couldn't find the file. It had just moved it.

This time it switched to the archive directory, searched again, and found the lines containing `Error`. Later the user asked for the end of the file. It handled that too. It passed all 4 turns.

That would have made a nice demo. With a different set of instructions, the same model opened with an empty list and then said it had checked the directory. There was no record of a directory check. It got the next 3 turns right and still failed the task.

I used my own scoring rules for these 20 runs. The model could reply up to 8 times per user turn. On every turn, my program checked the resulting file state and what the tools returned. To pass, the model also had to give a final reply within the limit.

| What happened in 20 runs | Before training | After training |
| --- | ---: | ---: |
| Never produced a valid tool call | 10/20 | 3/20 |
| File state and tool results passed on every turn | 2/20 | 4/20 |
| Also replied in time and passed the whole task | 1/20 | 4/20 |

There were 7 fewer runs in which the model couldn't get a single call through. It passed 3 more runs overall. Those gains came from just two tasks, archiving logs and backing up photos.

I kept thinking about the log search. The model had looked in the wrong place, seen the error, and switched directories on its own. Could I teach it to take that shortcut the next time it saw “File not found”?

## I gave half the examples a bad start

To search a log in the `logs` folder, the original training example went something like this. I've shortened the calls for readability.

```python
cd("logs")
grep("error", "app.log")
```

I picked 12 examples from each task family, 48 in all, and introduced a mistake at the beginning of each one. For instance, what if the model started searching before it went into the directory?

```python
grep("error", "app.log")
# File not found
```

I actually ran that call in the simulator, recorded the error, and followed it with the original sequence of correct steps.

I didn't want the model picking up a habit of checking the wrong place first. It could see the mistake and the tool's response, but I computed the training loss only on the correct actions and answers that followed. I compared the text the model had to learn to produce in both datasets, example by example. Same text, same order, 9,012 target tokens per pass.

I trained a second adapter from the same base model with the same settings and number of updates. I'll call the first model the **baseline**. The second one also saw the mistakes.

I wrote 6 new tasks and used the same 4 configurations as before. Each model got 24 runs per starting condition.

| What the model saw at the start | Baseline | Trained with mistakes |
| --- | ---: | ---: |
| Just the user's request | 15/24 | 15/24 |
| The request plus a failed call and its error | 18/24 | 21/24 |

When I gave both models an error to work from, the completion rate went from 75% to 87.5%. On one log search, the baseline searched the same place again, eventually found the right directory, then kept getting the format wrong. The second model took three steps. Change directories, search the log, answer the user.

That's when I started thinking about making a few hundred more examples.

Luckily, I tried a few other tools first. Both models had seen these 4 tools used correctly during training, but none of the mistakes involved errors from those tools. I ran a tool in the wrong directory and let each model take over. With 8 tasks, 4 configurations, and 2 samples per combination, each model got 64 runs.

| Could the model finish with a different tool? | Baseline | Trained with mistakes |
| --- | ---: | ---: |
| Read a whole file | 13/16 | 13/16 |
| Sort the contents | 16/16 | 13/16 |
| Read the end of a file | 12/16 | 11/16 |
| Move a file | 13/16 | 16/16 |
| Total | 54/64 | 53/64 |

The second model completed 3 more file moves, all on the same task. It also completed 3 fewer sorts. When I matched runs by task, instructions, and trial, I found 6 pairs where only the second model passed and 7 where only the baseline passed.

The 24 runs in the first test came from just 6 tasks. The next 64 came from 8. I ran a paired bootstrap, resampling tasks 2,000 times and keeping both models' results together for each task. The initial gain of 12.5 percentage points had a 95% interval of −8.3 to +33.3 points. With the other tools, the difference was −1.6 points, with an interval of −15.6 to +14.1. Both intervals spanned zero. With so few tasks, I couldn't see a reliable improvement in recovery across tools.

Where had those first 3 extra wins come from?

## To get a real error, you need a valid call

I split the initial 24 runs that started with an error by tool call format. In the Python half, the baseline finished 6/12 and the model that had seen mistakes finished 9/12. That accounted for all 3 extra wins. In the JSON half, both finished 12/12.

It was the baseline's 12/12 that caught my eye. When it started from scratch, it had opened 6 of its 12 JSON runs with a `cd` call written in those odd tags from the beginning of this story. How could it get everything right once I'd shown it a failure?

I went back to the conversation I'd given it. To show the model “File not found,” I'd also shown it the call that produced the error. The call looked in the wrong place, but **the syntax was perfect**. Otherwise the tool would never have had a chance to say “File not found.”

I'd slipped the model a working example of the format while I was setting up the mistake.

What if I took the error away and showed it a successful call instead? I picked `pwd`. It tells you which directory you're in. It doesn't even touch the file you're looking for.

This time I used only the baseline. I brought each configuration up to 2 samples on the same 6 tasks. Each cell below covers 6 tasks × 2 sets of instructions × 2 samples. The first two rows include the first sample from the earlier test.

| How the conversation started | JSON calls | Python calls |
| --- | ---: | ---: |
| Just the task | 12/24 | 19/24 |
| A failed call and its error | 24/24 | 14/24 |
| A successful `pwd` call and its result | 24/24 | 17/24 |

If I'd stopped at the first two rows of the JSON column, I'd probably have said the model was great at using error messages. I took the error away and it still got a perfect score. In the Python column, the model did best when I gave it the task and nothing else.

For this set of JSON tasks, a successful directory check was enough. It showed the model how to write a call and told it where it was. But I'd overlooked one detail about those two lines. **Who said them?**

## Cover the left column with your hand

Back to `notes.txt`. Here are the two inputs I tried. I've shortened the call and the response and changed the file and directory names.

First I pasted the example at the end of my request.

```text
Me    Read notes.txt in field for me.
      pwd()
      The current directory is /workspace.
```

Then I split the same text across three messages.

```text
Me    Read notes.txt in field for me.
AI    pwd()
Me    The current directory is /workspace.
```

My program supplied that last line. In this setup, tool results go back to the model in a `user` message, just like a person's question.

Cover the labels on the left and the text is identical. Uncover them and look again. In the first conversation, I'm showing the model an example. In the second, the model sees that it just checked its working directory and got a result back.

The model in the opening story was the one that had seen all 48 mistakes. With the first input, the exchange was over in two steps. My program rejected the command and the model told me it couldn't change directories. With the second, it went into `field`, read `notes.txt`, and replied.

Did I just get lucky?

I went back to the same 8 tasks involving reading, sorting, fetching the last few lines, and moving files. This time I removed the staged failure and stuck to JSON calls. I had 8 tasks × 2 sets of instructions × 2 models × 2 samples, or **64 pairs of runs**. Within each pair I kept the model, task, instructions, and random seed fixed. The preset directory check didn't count against the model's 8 attempts. I joined the three message bodies with line breaks and compared them with the single message. All 64 pairs matched character for character.

| Where I put the example | In the user's request | In the conversation history |
| --- | ---: | ---: |
| First reply parsed | 34/64 | 64/64 |
| Every reply parsed | 32/64 | 64/64 |
| Baseline passed the task | 22/32 | 32/32 |
| Model trained with mistakes passed the task | 25/32 | 32/32 |
| Total runs that passed | 47/64 | 64/64 |

Both versions passed in 47 pairs. In the other 17, only the conversation history worked. Those 17 pairs spanned 6 of the 8 tasks. In 16 of them, my program rejected the very first reply when I pasted the example into my request.

The text matched, but the inputs the model received still differed. The [chat template](https://huggingface.co/docs/transformers/en/chat_templating) encodes both who said what and where each message starts and ends. I changed both at once, so this test can't tell me how much each mattered.

One number almost got lost behind that 64/64. With the example in my request, my program rejected the first reply 30 times. **In 14 of those runs, the model still finished.** A pass on the scoreboard hid the extra trips to the model.

## Same file, five requests one way and three the other

I tried `notes.txt` again with a different random seed. This time both versions read the file. Each row below represents one reply from the model.

| Reply | In the user's request | In the conversation history |
| ---: | --- | --- |
| 1 | Rejected for invalid format | Changed directories |
| 2 | Changed directories | Read the file |
| 3 | Rejected for invalid format again | Answered me |
| 4 | Read the file | — |
| 5 | Answered me | — |

Each extra request carried the tool descriptions, the user's question, the conversation so far, and the latest error all over again.

I tried trimming the example down to one line, just a valid `pwd` call at the end of my request. The first request was 34 tokens shorter on average than the version with the full exchange. Then I added up the input tokens across all the requests.

| 64 runs per setup | Passed | Requests | Input tokens |
| --- | ---: | ---: | ---: |
| Just the task | 29/64 | 320 | 1,135,064 |
| Call and result in the user's request | 47/64 | 289 | 1,034,478 |
| One line with just the call | 60/64 | 280 | 984,265 |
| Full exchange in the chat history | 64/64 | 226 | 795,853 |

Keeping the full exchange saved 54 requests and 188,412 input tokens compared with the one-line example. I counted text each time I sent it, including repeated context.

## The program understood every call. What did the user get?

I wrote 12 harder tasks. Some files were buried two directories deep. In others, a file with the same name was already sitting in the destination folder and the model had to preserve it. Again I used 2 sets of JSON instructions, 2 models, and 2 samples per combination, for 96 runs per setup.

| Setup | All replies parsed | State and results passed | Task passed |
| --- | ---: | ---: | ---: |
| Just the task | 24/96 | 46/96 | 35/96 |
| One line with just the call | 39/96 | 62/96 | 49/96 |
| Full `pwd` exchange | 96/96 | 87/96 | 80/96 |

In the last row, my program could parse every reply. Yet 16 runs still fell short. In 9, the file state or tool results failed a check. In the other 7, the work was done, but the model ran out of attempts before it could give a final answer.

In one run, the user wanted to see what a file would look like sorted. The model sorted it correctly. Then it wrote the result back to the original file. My program faithfully carried out every command, right down to the one it should never have been asked to run.

Once I'd removed duplicate records, I counted 31 distinct tasks, 2,184 runs, and 11,130 requests to the model. I wondered how much of what the model had done I could see just by reading its last message to the user.

I went back to the 96 training examples. Sometimes the user asked for one thing. Sometimes they followed up. That added up to 144 turns. I pulled out the final answer I'd taught the model to give on each turn.

All 144 were identical.

```text
FINAL: done
```

When I made the data, I was thinking about getting the calls right and teaching the model when to stop. So every time it finished a job, I taught it to say “done.”

When I ask someone to check a log, I want to know which lines contain errors. When I ask what's in `notes.txt`, I want to read those lines.

My scoring program checked the files, the tool results, and whether the model wrapped up in time. It never checked whether the answer skipped a line or made one up. That **64/64** tells me how often the model finished the work. Among the runs where I asked it to read a file, how often did it actually tell me what was in it?

Next time I'll open `notes.txt` on the left side of my screen. On the right, I'll put just the answer the user received.

Then I'll close the tool logs.

If I read only the right side, can I tell what's on the left?

