---
title: "Rereading The Mythical Man-Month Now That Everyone Has an Agent"
category: Books
order: 1798617895460
date: "2026-08-31"
description: "The agent said the promotion had ended. The coupons kept coming. Rereading Fred Brooks, I found myself asking who gets to say what “stop” means."
image: "/assets/social/Rereading_The_Mythical_Man_Month_Now_Tha-2d1e28af1a05.png"
image_alt: "Are we building the same tower? The Mythical Man-Month in the age of agents. An orange route winds up a blue contour map."
published: true
---

## 1. After They Tied Odysseus to the Mast

Odysseus knew he’d never be able to resist the Sirens. So before they sailed into those waters, he had his crew plug their ears with wax and lash him to the mast. He gave them strict orders in advance. However hard he struggled, however much he begged, they were to leave the ropes tied.

In [Ananke’s Loom](Ananke_s_Loom.html), I used this story to explore a few misconceptions about agent harnesses. This time I’m starting with Odysseus to ask why the way we organize our work matters so much when AI is part of it from the outset.

When the goal is clear, modern organizations parcel out the rules and the authority to act on them across teams. That’s a sensible way to run a complex project. But once AI joins in, the sheer speed of execution magnifies the errors that creep in when people don’t talk enough.

If you want to turn your organization into an AI-native one, the person in charge can’t just hand off the work and wash their hands of it. They have to know the rules and have the power to change the outcome and verify it.

That probably sounds like a statement of the obvious. Anyone who’s ever struggled to get things done at work will know what it’s worth.

![Odysseus is tied to the mast as a sailor and a robot study the same plans for a tower. Sirens sit on the rocks to either side.](/assets/articles/odysseus.webp)

## 2. How Many Steps Does It Take to Stop a Weekend Promotion?

This example comes from my own experience, though I’ve taken a few liberties with it.

A company built an agent to help merchants run their stores. One merchant told it, “Stop the weekend promotion.”

The agent came right back with “It’s stopped.”

The next day, coupons were still going out to members. A legacy system had created the promotion. Just because the dashboard said “Ended” didn’t mean the coupons had stopped going out. The people who really understood that rule were on the promotions team.

The problem landed with the agent team, though, because the merchant had made the request through the agent. Racing to ship, the team used AI to patch in a rule. For legacy promotions of this kind, make a separate call to stop issuing coupons.

That took care of the first store. The next kind of legacy promotion had its own rules, so the agent team added another patch.

A few rounds of this and the agent was stuffed with rules from a legacy system that nobody could explain in full.

Then it happened again. The promotions system showed that the campaign had ended. The agent’s logs showed that the operation had succeeded. The merchant was still getting coupons.

The agent team was responsible for understanding what the merchant wanted and reporting back once it had a result. The promotions system was responsible for actually stopping the campaigns it managed. The old rules still lived in the promotions system. The patches were piling up in the agent.

AI made it faster to write each patch. It also let the teams live longer with a line of responsibility drawn in the wrong place.

## 3. How Many Towers Are We Building?

Chapter 7 of *The Mythical Man-Month* revisits the Tower of Babel. The project had a clear goal and most of what it needed to succeed. Yet work ground to a halt well before anyone ran up against the limits of the technology.

Here’s the explanation Fred Brooks gives.

> “Communication, and what comes of communication — organization.” — “Why Did the Tower of Babel Fail?”

“Communication” here includes whether we’re working on the same problem and who gets to decide when we disagree.

These days, everyone brings their own agent to work. One agent has read its team’s code and documentation. The other has seen a different set of materials.

Even when the two teams ask the same question in the course of working together, they may get different answers.

So for now, we humans have another job. We double as the agent-to-agent (A2A) protocol.

Until we can rethink the organization from the ground up, here’s what a pretty good arrangement might look like.

Two teams need to get their systems talking, but neither can see the other’s internal code. Before they meet, each team has its agent draft an interface specification based on its own implementation. The spec spells out what each side is responsible for, what happens if something goes wrong and how they’ll know the integration works.

At the meeting they go over only the points where the two specs differ. Afterwards, they write up what they agreed on in a single version both teams adopt, then hand it back to their respective agents to implement.

That’s what was missing in the promotion example. There was no shared account of what “stop” meant or who would verify the outcome. The messages got through just fine. Nobody owned the result.

The Tower of Babel has faster builders these days.

The organization has to ask, “Are you and I building the same tower?”

## 4. The Organization Is Itself a Harness

For an AI agent, the harness is the set of rules that surrounds the model as it runs. It determines what the model can see and which tools it can use. After each step the model takes, the feedback from the harness determines whether to continue, retry or stop.

People also act on the information in front of them. Rewards and penalties gradually change how they behave.

By that analogy, the organization is the harness people work in.

What you do at work depends on the responsibilities and authority that come with your job. You also put more energy into the things that count toward your performance review.

Leaders have the power to make and change those rules. That gives them the most influence over the patterns of behavior the organization eventually settles into.

A harness doesn’t act on its own. The values it promotes simply tell everyone which actions will take less effort and which will get them punished.

Over time, the organization gets the same kinds of decisions over and over.

People and agents have different reasons for hiding bad news, though. If all you do when someone makes a mistake is punish them, people learn to keep quiet. If your evaluations reward an agent only for reporting good news, it will leave out the bad.

Either way, the organization loses sight of what’s really going on.

A reliable organization acknowledges that people get tired, forget things and make bad calls. Its procedures should bring problems to light early and keep one person’s mistake from tipping the whole thing over the edge.

If the only things standing between a project and disaster are overtime, a shouting match or a sudden attack of conscience, then conscience has already become part of the infrastructure.

## 5. Three Old Problems from *The Mythical Man-Month*

The technological world Brooks wrote about is gone. AI has also changed the cost of much of the work that goes into software. A few things about organizations still hold.

### The Tar Pit — Every Little Problem Has a Solution, Yet the Project Still Gets Stuck

Brooks uses a tar pit to describe work on large systems.

> “The harder they struggle, the tighter the tar holds them.” — “The Tar Pit”

The tar pit is made up of small problems, each perfectly solvable on its own. When one department solves its problem, the user or another department may end up paying for the fix.

The same goes for the store agent. Fixing one old promotion tells you exactly one thing. You’ve fixed that promotion. Merchants have a service they can count on only when the same agreement covers every campaign, old and new.

AI makes individual problems easier to fix. Without someone responsible for the whole, the product turns into an ever-growing pile of patches.

### The Mythical Man-Month — Dependencies Don’t Go Away

> “However many mothers you have, it still takes ten months to bring a child into the world.” — “The Mythical Man-Month”

You can copy agents, and they can all read the same materials quickly. That makes it easier to run independent tasks in parallel. But the dependencies between tasks haven’t gone away. If the team upstream hasn’t spelled out the rules, the agents will pull in all directions, however many you add.

The promotions system has to define what “stop” covers before the store agent can know how to call it. Someone also has to decide in advance who will check that the discounts really have stopped.

Adding agents settles neither question.

Setting a hard deadline and working backwards from it won’t make those decisions for you either. Once the date is fixed, if scope and responsibilities are still shifting, the unanswered questions go straight to the developers.

The agents quickly fill in all the code the plan calls for. That makes it even harder to spot the assumptions nobody nailed down.

And off we go, hurtling down a mountain road in a chariot held together by toothpicks, everyone wrestling for the reins.

### Conceptual Integrity — The User Sees One Product

> “I would argue that conceptual integrity should be the most important consideration in system design.” — “Aristocracy, Democracy, and System Design”

Conceptual integrity means that the key concepts in a system keep the same meaning throughout and work by the same rules.

When each agent sees only its own team’s materials, the same word can get written into several different sets of rules. Once those rules are all in play, the user comes face to face with the contradictions.

When the store agent says, “The promotion has stopped,” the merchant quite reasonably takes that to mean the campaign will no longer generate any discounts. If all the backend did was mark the campaign as ended while the coupon job kept running, the system and the agent could both report success while the product broke its promise.

The organization needs one definition of “stop” and a clear owner for that definition. Whoever owns it has to coordinate the implementation across modules and judge whether the work is done by what the merchant actually sees.

## 6. AI-Native Organizations Have to Encode Who Does What

No new business can have all the answers on day one. It’s fine to move fast in small steps, provided you know who’s responsible at each step and let the actual results guide the next one.

Here’s a working definition.

> An AI-native organization builds goals and responsibilities into the systems where work gets done, gives people and agents the same view of progress, and uses actual outcomes to judge the work and revise the rules.

The harness, too, has to make clear where each party’s responsibilities begin and end. Without those boundaries, a large language model can only guess at the rules from what’s in front of it and carry those guesses into its next actions.

When teams work together, they can start by putting all this into a shared brief. People can take it into a meeting, and both teams’ agents can pick up where the meeting leaves off.

The brief can be short. It does need to answer six questions.

1. Who gets what result in the end?
2. Who interprets the key rules?
3. Who can actually change the outcome?
4. What can people and agents do right now?
5. When must they stop or bring in a person?
6. What evidence would prove the job is done?

Back to the store agent. The merchant wants the discounts to stop. “Operation successful” tells us only that the command went out. The promotions system should confirm both how to shut down a legacy campaign and whether it actually shut down.

The store agent understands what the merchant wants, passes the request to the promotions system and reports the confirmed result back to the merchant. It doesn’t need to copy the internal rules of every kind of legacy promotion.

The coding agent can read the same brief and know where to make the change. The next time another legacy promotion causes trouble, the fix still belongs in the promotions system. That’s where the full history lives.

So as the product evolves, every time we change the division of labor we have to update the agreement and the permissions together, then check the change against real outcomes.

## 7. Software Just Happens to Be the Clearest Mirror

Software development is a particularly good place to observe organizations. Every ambiguity eventually leaves a trace in the Git history.

Agents on several teams write code from their own teams’ materials. Only when the systems are connected does everyone discover that the same word meant different outcomes.

The code gets written faster. The disagreements surface later.

In other lines of work, the same problems lie scattered across documents and people’s memories. An agent reads the material and gets to work, bringing any unresolved contradictions straight into the workflow.

AI is bringing this ability to read the material and act on it into all kinds of knowledge work.

That’s why what *The Mythical Man-Month* has to say about people working together now reaches well beyond software engineering.

## 8. People, Agents and the Loom

Twenty years later, looking back, Brooks gave one section this heading.

> “People Are Everything (Well, Almost Everything).” — “The Mythical Man-Month After 20 Years”

*The Mythical Man-Month* was written in the early days of large-scale software engineering. The central question it left us with is how a great many people can get complex work done together.

Agents give an organization countless extra pairs of hands. They also turn a judgment made in one corner of the organization into action almost instantly. The organization has to know who’s responsible for each rule and check the final result.

Without those two things, every agent can finish its task while the user’s problem goes unsolved.

Odysseus made it past the Sirens alive because everyone knew exactly what order the ropes were there to enforce.

An AI-native organization has a harder time of it. We’re still finding our bearings, and the work has already crossed several teams. At every crossing, we have to spell out who’s responsible and what will count as proof of the final result.

People sort out who does what so the agents can get to work. What actually happens then tells us what to change. That’s when the speed of AI becomes useful.

In the end, Ananke’s loom must weave people, machines and reality into an order we can put to the test.

---

介错者 · [Originally published on WeChat](https://mp.weixin.qq.com/s/P-rDy0BpW1le5Mn6IpCTdQ) · August 31, 2026 at 07:10

*The quotations from The Mythical Man-Month are translated from the Chinese passages cited in this essay.*
