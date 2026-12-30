---
title: "Six Lines of Python Beat a Neural Network. Where Did the 52 Come From?"
category: Tech
order: 1798619601395
date: "2026-12-30"
description: "I swept one constant in an Acrobot controller from 0 to 75. The value Codex picked tied for first. With 10% more torque it came dead last."
image: "/assets/social/Six_Lines_of_Python_Beat_a_Neural_Networ-b0f07fb0e024.png"
image_alt: "Six lines. Why 52? On standard Acrobot, Python averaged 69.66 steps and the DQN 77.29 over the same 1,024 starts. An orange trail crosses blue contour lines."
published: true
---

If I came across this in a pull request, I'd leave one comment on line four.

<pre style="padding:.85em .75em;line-height:1.45"><code style="font-size:clamp(9px,2.96vw,16px);letter-spacing:-.02em">def action(obs, t):
    _, s, d, _, u, v = map(float, obs)
    a = 1 if v-u+3*s+(u+v)*d &gt; 0 else -1
    if t &gt;= 52 and a*v &lt; -0.75 and d &gt;= -0.875:
        a = -a
    return 1+a
</code></pre>

> Where did 52 come from?

This is the entire policy Codex wrote for [Acrobot](https://gymnasium.farama.org/environments/classic_control/acrobot/). It's 178 bytes of Python, including the trailing newline. From the same 1,024 starting positions, it took an average of 69.66 steps to solve the task. A pretrained [deep Q-network](https://huggingface.co/sb3/dqn-Acrobot-v1) took 77.29.

I tried every integer from 0 to 75 in place of 52. It tied for first. I gave the motor 10% more torque and ran the sweep again.

**52 came dead last.**

I got into this after reading two posts by Jiayi Weng, [Learning Beyond Gradients](https://trinkle23897.github.io/learning-beyond-gradients/) and [Beating Neural Nets with Code](https://trinkle23897.github.io/beating-neural-nets/). Give a coding agent a task, have it write a program that does the job, let it watch the program fail, and have it edit the code. The author calls this Heuristic Learning, or HL.

I barely gave the first item on the list of advantages of HL a second thought. Of course a policy written in code would be easier to explain. Hand me a file full of neural network weights and six lines of Python and ask me which one I'd rather review.

Then I tried to answer my own review comment.

## How much can you get out of brute force?

Acrobot is a two-link pendulum. Think of an arm hanging at your side. The shoulder swings freely and the only motor is at the elbow. You can apply torque in either direction or leave the motor off. The goal is to swing the tip more than one link length above the shoulder in as few steps as possible. A timeout costs 500 steps.

I'd start by trying to pump a swing. Whichever way the elbow is already turning, give it a push in that direction. That worked from 1,020 of the 1,024 starts and averaged 90.12 steps.

That policy uses just one number, the angular velocity of the elbow, `v`. The shoulder has an angular velocity too, `u`. We also know the angles. In the code, `s` is the sine of the upper arm's angle from straight down, and `d` is the cosine of the elbow angle relative to the upper arm.

Codex tried 7,875 sets of coefficients on a few of these variables and their products. The winning expression is on line three. On its own, that line averaged 73.95 steps. We were already ahead of the DQN.

Lines four and five saved a further 4,400 steps across the 1,024 runs. The useful bit here is `a*v`. When it's negative, the proposed torque would brake the elbow. So late in a run, if we're about to brake hard and the arm isn't folded too tightly, we flip the sign of the torque.

How late is late? Codex tried nine thresholds for time, twelve for braking and fourteen for the angle. That's 1,512 combinations. Here are all nine values it tried for time.

<pre style="padding:.7em .85em"><code style="font-size:clamp(11px,3.55vw,16px)">52, 54, 55, 56, 57, 58, 59, 60, 63</code></pre>

We'd hit the edge of the search space. We'd never even tried 51.

![Mean steps as the threshold varies from 0 to 75. At 52, the policy averages 69.66 steps with standard torque and 88.25 with 10% more torque.](/assets/articles/acrobot/sweep-en.png)

I made this plot while writing the post. I varied the 52 in `t >= 52`, keeping the other two thresholds fixed. Both curves use the same 1,024 starts. The counter starts at zero.

The flat stretch at the bottom of the blue curve is worth a closer look. Pick any integer from 51 through 56 and you get identical finish times, run for run. I checked the other two clauses of the `if`. At times 51 through 55, they never once held simultaneously.

On the orange curve, the best thresholds were 19 through 23, at 71.32 steps. Keeping 52 cost us 88.25 steps. The unmodified DQN needed 61.22.

I'd set out to document a constant. By now I wanted to get rid of the clock.

## Can we throw away the simulator, too?

We know the equations of motion. Why guess when to reverse the torque if we can try both directions and see what happens?

Codex wrote a little planner. Once the arm has enough energy, look up to ten steps ahead. Try both initial directions and vary the timing of a single optional switch. If a sequence clears the line sooner, execute the first move of that sequence. Replan on the next step.

I tried four torque settings, 78%, 94%, 106% and 122% of normal. At each setting I ran one version where every command got through and another where each command had an 8% chance of being replaced by zero torque. Each of 160 starts got all eight treatments.

| Policy | Mean steps |
|:---|---:|
| Six lines of Python | 92.14 |
| DQN | 80.86 |
| Ten-step lookahead | **72.00** |

There's a fairly substantial omission in that last row. To take 72 steps in the environment the planner took another 952 in simulation, on average. If we're handing out free copies of the environment at decision time, the DQN should get some too.

For the next round I wanted a policy that could run without a simulator and fit in 2 KiB, parameters included.

We could still afford to be extravagant during development. We collected 5,000 demonstrations from a planner with ten steps of lookahead. At each step we also asked line three what it would do. The two disagreed on just 9,228 out of 360,266 decisions.

Copy and paste line three and you've got 97.44% imitation accuracy. So much for that metric.

We fit a logistic regression to predict when to override line three. Then we spent 24 rounds tweaking coefficients and thresholds, selecting on how quickly the arm actually finished. Here's the decision in shorthand.

```python
if e >= 21.8 and d < 0.13:
    if score(z) > 0:
        a = -a
```

Here `e` estimates the mechanical energy. The 28 entries of `z` include the height and upward velocity of the tip, an estimate of the motor torque and a constant 1. Form all pairwise products, including squares, and you get 28 × 29 / 2 = 406 terms. Their weighted sum is `score`.

The resulting Python file is 2,007 bytes. A good chunk of it is 406 signed 16-bit integers. Quite a bit of machinery to replace a clock.

We froze the code and ran the same eight conditions from 200 fresh starts. Both policies lost commands on exactly the same steps. Both finished all 1,600 runs. The program averaged **77.16 steps** to the DQN's **79.58**. The mean saving was 2.42 steps, with a 95% paired bootstrap interval of 1.43 to 3.36, resampling by starting position.

![The program finished sooner on average in seven of eight conditions. At 106% torque with no dropped commands, the DQN was faster by 5.55 steps.](/assets/articles/acrobot/races-en.png)

Two qualifications to that win. First, a 2,007-byte file tells you very little about the cost of producing it. The final development round alone took about 5.72 million runs, 223 million state transitions and another 33.74 million steps of lookahead. We used one public Stable-Baselines3 checkpoint for the DQN. We didn't retrain it on a matching budget.

Second, we knew those eight settings. I tried drawing the torque and drop probability uniformly from the same ranges, once per run, on another 100 starts. The program averaged 77.34 steps, the DQN 77.39. I'd call that a wash.

## What did the override buy us?

Take out the entire `if` and rerun those 1,600 trials. The mean goes from 77.16 steps to 92.21. I'd keep the branch.

What I'd like to know in a code review is a little more specific. **Was it a good idea to take that branch this time?**

Here's a run that should make the arithmetic easy. Torque was at 94%, every command got through, and the program executed `a = -a` exactly once, on move 59. With the branch, it finished in 74 steps. Without it, 96.

Did move 59 save us 22 steps?

<video controls muted playsinline preload="metadata" poster="/assets/articles/acrobot/poster-en.png" src="/assets/articles/acrobot/move-59-en.mp4" style="display:block;width:100%;max-width:640px;height:auto;margin:1.65em auto .55em" aria-label="Three replays from one start. The formula finishes in 96 steps and the full program in 74. Suppressing the override just on move 59 gets the arm there in 65."></video>

Left to right, the formula alone, the full program, and the full program with the override disabled for move 59 only. Slow motion on moves 59 and 60.
{: style="font-size:.86em;color:var(--muted);line-height:1.7;max-width:640px;margin:0 auto 1.8em"}

Skip that one override and the arm finishes in 65 steps. Taking the branch on move 59 **cost us nine**.

How could deleting a branch and skipping its only execution possibly give different results?

I pulled up the trace for the arm on the right. It took the branch on move 60.

Of course. Change the motor command on move 59 and the code gets a different input on move 60. “Executed once” was an observation about a particular run. There was no such constraint in the program.

## Who gets the controls on move 60?

I saved the simulator state at the end of step 58. From that snapshot I tried all three legal actions. For each one I let three different controllers play out the rest of the episode.

Line three evaluates to −3.85, so the formula wants −1. The full program switches that to +1. The table gives total steps from the start of the episode. In the last row the DQN takes over on move 60, just like the other two controllers.

| Controller from move 60 | −1 | +1 | 0 |
|:---|---:|---:|---:|
| Formula only | 96 | 74 | **65** |
| Full program | **65** | 74 | **65** |
| DQN | 87 | 95 | **65** |

Look at the −1 and +1 columns first. If the formula is going to finish the job, choosing +1 saves 22 steps. If the full program is going to finish it, choosing +1 costs nine. We're starting from the same state down to the last bit.

There's a little π in the notation for the [action-value function](https://spinningup.openai.com/en/latest/spinningup/rl_intro.html), `Q^π(s, a)`. After you take action a in state s, **which policy do you follow?** It's right there in the definition. Each cell here is a step count from a single rollout. I'm not estimating expected discounted returns.

How often would I get a different answer? Of the 1,600 runs, 138 never proposed an override. In another 50, the first override was lost to a dropped command. That left 1,412 snapshots, one just before the first override in each remaining run.

At each snapshot I compared the formula's proposed direction with its opposite. I ran the comparison twice, changing only who took over on the next step. The schedule of future dropped commands stayed fixed.

![Switching from the formula to the full program for subsequent steps reversed the ranking in 481 of 1,412 cases. It stayed strictly the same in 511. The other 420 had at least one tie.](/assets/articles/acrobot/switch-en.png)

In the upper right are 352 cases where the formula's proposal was faster if the formula kept control, but reversing it was faster if the full program took over. The 129 cases in the lower left went the other way. Move 59 is one of those.

That's **481 out of 1,412**, or 34.1%, where changing the policy for the *rest* of the run flipped the ranking of the two actions *now*. In 511 cases the same direction won both times. The other 420 had at least one tie.

## What I'd ask Codex to try next

I went back and looked at the last prompt I'd given Codex.

> Use as many subagents as you can. Keep going until you beat the neural network.

That would have let us stop at six lines. Change the motor and we're back to work. At 2,007 bytes we get to stop again. Take 20% off the mass of the second link and we're back to work again.

For the lighter-link test we restored the usual torque and let every command through. The program won 53 of 100 races from fresh starts, tied seven and lost 40. On average it lost by more than ten steps, 75.92 to 65.74.

![The 53 wins saved 344 steps in total. A single timeout cost the program 431 steps against the DQN.](/assets/articles/acrobot/mass-en.png)

Here's the timeout. On step 64 the tip reached a height of 0.9911. It needed to clear 1. The first override came on move 74. By the time the simulator cut it off at step 500, its best height was still 0.9911. The DQN finished in 69.

<video controls muted playsinline preload="metadata" poster="/assets/articles/acrobot/lighter-en.png" src="/assets/articles/acrobot/move-74-en.mp4" style="display:block;width:100%;max-width:640px;height:auto;margin:1.65em auto .55em" aria-label="The lighter arm from step 55 to step 96. The formula finishes in 85 steps, the full program times out, and disabling just the first override yields 96 steps."></video>

Steps 55 through 96. The formula on the left finishes in 85. On the right, disabling the override for move 74 alone gets it there in 96.
{: style="font-size:.86em;color:var(--muted);line-height:1.7;max-width:640px;margin:0 auto 1.8em"}

What I like about HL here is how little work it takes to turn my explanation into a test. I thought 52 must work better than 51. I had another about how much credit to give a branch that ran once. A few lines of code let me check both. I can override a DQN's action just as easily. I'd have a much harder time finding and deleting the part of the network responsible for braking late in a swing.

One loose end. Uncover that last column in the table for move 59.

Three 65s.

Acrobot has always let us turn the motor off. In the six-line version, line three assigns either +1 or −1 to `a`. We spent millions of runs and the better part of two kilobytes working out when to multiply it by −1.

There's no way to get to zero by doing that.

I went back to the 1,412 snapshots, switched the motor off for one step and handed control back to the full program. In **140 cases**, coasting beat both directions outright.

Coasting every time the first override came up would be a bad patch. Over those 1,412 runs, it took 81.50 steps on average. The original program took 77.87.

Before I ask Codex for another rewrite, I want to know what those 140 cases have in common. Then we can get to work on line three.
