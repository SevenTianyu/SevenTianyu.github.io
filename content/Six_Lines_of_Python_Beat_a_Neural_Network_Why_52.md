---
title: "Can Codex Write an Acrobot Controller That Beats a DQN?"
category: Tech
order: 1798619601395
date: "2026-12-30"
description: "My 2,007-byte Python controller beat a DQN by 12.36 steps on average. With one link 20% lighter, it lost by 10.18 over the same 100 starts."
image: "/assets/social/Six_Lines_of_Python_Beat_a_Neural_Networ-7f11ba57de59.png"
image_alt: "2,007 bytes vs. a DQN. Over 1,600 Acrobot runs, the Python controller averaged 77.16 steps and the DQN averaged 79.58. An orange trail crosses blue contour lines."
published: true
---

I had Codex write a controller for a double pendulum. The whole thing, coefficients and all, fits in **2,007 bytes** of Python. I picked 100 starting positions and ran both my program and a pretrained [deep Q-network (DQN)](https://huggingface.co/sb3/dqn-Acrobot-v1) from each one. My program finished 12.36 steps sooner on average.

Then I made the second link 20% lighter.

Same program, same DQN, same 100 starts. This time the DQN won by 10.18 steps on average.

The pendulum is [Acrobot](https://gymnasium.farama.org/environments/classic_control/acrobot/), a classic control problem in reinforcement learning. Picture an arm hanging at your side. The shoulder swings freely. The only motor is at the elbow. At each step you can apply torque in either direction or let the arm coast. Draw a line one link length above the shoulder. How quickly can you swing the hand over it? A timeout costs 500 steps.

I wanted to try an idea Jiayi Weng calls Heuristic Learning (HL). Have Codex write a function that controls the arm. Run a batch of trials, show it where the function falls short, and let it edit the code. By the time we race the DQN, the Python function is on its own. No calls to Codex, no simulating the next few moves.

I also varied the strength of the motor and the probability of losing a command on any given step. Here are the mean step counts. Lower is better.

| Test | Python | DQN |
|:---|---:|---:|
| Standard arm | **65.56** | 77.92 |
| Eight fixed settings | **77.16** | 79.58 |
| Random settings | 77.34 | 77.39 |
| Second link 20% lighter | 75.92 | **65.74** |
{: style="overflow-wrap:normal"}

I keep coming back to those middle two rows. Take eight combinations of motor strength and command loss we'd tried before, give us fresh starts, and **the program saves 2.42 steps per run, about 3%**. Draw those two numbers at random before each run and the gap shrinks to 0.05 steps. Too close to call.

Developing that 2,007-byte version alone took about 5.72 million simulated runs. What did we learn in all that time?

**One line of arithmetic can pick a direction. What's worth learning is when to overrule it.**

## What changes when you learn?

Weng gives a number of examples in [Learning Beyond Gradients](https://trinkle23897.github.io/learning-beyond-gradients/) and [Beating Neural Nets with Code](https://trinkle23897.github.io/beating-neural-nets/). For Acrobot, a good way to see how HL works is to ask what changes after a batch of trials.

When you train a DQN, you use the states, actions and rewards from those trials to update the network weights. In HL the feedback goes to a coding agent. It can edit the function that controls the arm. It can also edit the program that *finds* that function.

Say I ask Codex to change a 3 to a 4 in a formula and see if that saves a couple of steps. It could just as well write a loop and try a few thousand sets of coefficients. Suppose the hand still falls just short of the line on a few runs. We could save a snapshot just before each near miss, try pushing both ways, and see what the exceptions have in common. Maybe the formula needs an `if`.

Now, did adding that `if` break any of the runs that used to work? Run them again. The results tell the agent what to try next. That whole process is the learning in HL.

## How far can six lines of Python get us?

What would you try first?

I'd start with the way you pump a swing. Whichever way the elbow is already turning, give it a push in that direction. On the standard arm that got us over the line in 1,020 out of 1,024 runs and averaged 90.12 steps. The DQN averaged 77.29.

We also know how fast the shoulder is turning and the angle between the two links. Codex tried 7,875 sets of coefficients on a handful of these quantities and their products. The expression that came out of the search is on line three below. Using just that line to pick the direction brought the average down to 73.95 steps.

Lines four and five got it down to 69.66. Here's that entire version, all 178 bytes of it.

<pre style="padding:.85em .75em;line-height:1.45"><code style="font-size:clamp(9px,2.96vw,16px);letter-spacing:-.02em">def action(obs, t):
    _, s, d, _, u, v = map(float, obs)
    a = 1 if v-u+3*s+(u+v)*d &gt; 0 else -1
    if t &gt;= 52 and a*v &lt; -0.75 and d &gt;= -0.875:
        a = -a
    return 1+a
</code></pre>

Here `u` and `v` are the angular velocities of the shoulder and elbow. The sine of the upper arm's angle from straight down is `s`, and the cosine of the relative angle at the elbow is `d`. Line three picks a direction. Lines four and five can reverse it.

If this were a pull request, I'd leave one comment on line four.

> Where did 52 come from?

To come up with that rule, Codex had the simulator look a few steps ahead for cases where reversing the torque would get the hand over the line sooner. It fit a small decision tree to those examples. The tree kept splitting on the same two quantities, `a*v` and `d`.

I could make sense of those. The more negative `a*v` is, the harder the proposed torque would brake the elbow. A value of `d` near −1 means the arm is almost folded in half. So late in a run, if we're about to brake hard and the arm isn't folded too tightly, reverse the torque.

How late is late? Codex tried nine thresholds for time, twelve for braking and fourteen for the angle. That's 9 × 12 × 14 = 1,512 combinations. Here are all nine values it tried for time.

<pre style="padding:.7em .85em"><code style="font-size:clamp(11px,3.55vw,16px)">52, 54, 55, 56, 57, 58, 59, 60, 63</code></pre>

52 was the smallest number on the list. We'd never even tried 51.

I went back and tried all 76 integers from 0 to 75, keeping the other two thresholds fixed. Then I gave the motor 10% more torque and repeated the sweep on the same 1,024 starts.

![Mean steps as the threshold varies from 0 to 75. At 52, the policy averages 69.66 steps with standard torque and 88.25 with 10% more torque.](/assets/articles/acrobot/sweep-en.png)

**52 went from tied for first to dead last.**

With the standard motor, pick any integer from 51 through 56 and you get identical finish times, run for run. I checked the other two clauses of the `if`. At times 51 through 55, they never once held simultaneously.

With the stronger motor, the best thresholds were 19 through 23, at 71.32 steps. With the threshold still at 52, the arm took 88.25 steps on average. The unmodified DQN needed 61.22.

I'd set out to document a constant. By now I wanted to get rid of the clock.

## Learning when to reverse the torque

The counter `t` starts at zero, so the first chance to override line three comes on move 53. With a different motor, the right moment could be long gone by then. Why not just look at what the arm is doing?

I tried something extravagant. We know the equations of motion. Once the arm has built up some energy, we can simulate a few ways the next ten steps might play out. Try both initial directions and vary the timing of a single optional switch. Of the sequences that clear the line, pick the quickest and execute just its first move. Replan on the next step.

I set the motor to 78%, 94%, 106% and 122% of its usual torque. At each setting I ran one test where every command got through and another where each command had an 8% chance of being replaced by zero torque. I used the same 160 starts in all eight tests.

Six lines of Python took 92.14 steps on average. The DQN took 80.86. The planner with ten steps of lookahead took just **72.00**.

One catch. To take those 72 steps, the planner took another 952 in simulation, on average.

I gave myself two constraints. The controller had to fit in 2 KiB, and it couldn't simulate a single step at decision time. Could we do the work of those 952 steps during development?

I had the planner demonstrate 5,000 runs. At every step, I also asked line three of the little Python function what it would do. Out of 360,266 decisions, the two disagreed just 9,228 times.

If the test were imitation accuracy, I could copy and paste line three and score 97.44%.

So we kept line three. The interesting problem was spotting the other 2.56%. We fit a logistic regression to predict when to reverse the torque, then spent 24 rounds tweaking coefficients and thresholds, selecting on how quickly the arm actually finished. Here's the decision in shorthand.

```python
if e >= 21.8 and d < 0.13:
    if score(z) > 0:
        a = -a
```

Here `e` estimates the mechanical energy. The entries of `z` include the height and upward velocity of the tip and an estimate of the motor torque from successive observations. Counting a constant 1, there are 28 numbers. Form all pairwise products, including squares, and you get 406 terms. Their weighted sum is `score`.

With all 406 coefficients tucked into the Python file, we were at 2,007 bytes. That's the program in the opening table. The decision to reverse the torque finally had no `t` in it.

## Would it still win from fresh starts?

I froze the program and ran the same eight settings from 200 new starts. In each run the program and the DQN lost commands on exactly the same steps.

Both finished all 1,600 runs. The program averaged 77.16 steps to the DQN's 79.58. **We saved 2.42 steps per run, about 3%.** The 95% confidence interval for the saving was 1.43 to 3.36 steps, using a paired bootstrap over starting positions.

![The program finished sooner on average in seven of eight conditions. At 106% torque with no dropped commands, the DQN was faster by 5.55 steps.](/assets/articles/acrobot/races-en.png)

That's a result about how many steps it takes to swing the arm up. We had the equations of motion and those 5.72 million development runs. For the DQN I used one public Stable-Baselines3 checkpoint trained on the standard arm. I didn't retrain it on a matching budget. I can't tell you which approach would take less compute.

The starts were new, but I'd seen those eight settings in the previous round. Would I still bet on my program if you showed up with a motor at 103% torque and a connection that dropped 3% of the commands?

I took another 100 starts. Before each run I drew the torque uniformly from 78% to 122% of normal and the drop probability uniformly from 0 to 8%. Both stayed fixed for the duration of that run.

77.34 steps against 77.39. The program came out ahead by 0.05 steps, with a 95% confidence interval stretching from 4.87 steps behind to 4.37 steps ahead. **I couldn't pick a winner from those 100 runs.**

## I can read the branch. Can I explain it?

Weng lists interpretability as one of the attractions of HL in his first post. I think I took a little too much for granted.

Take out the last `if` and rerun the 1,600 trials. The mean goes from 77.16 steps to 92.21. I'd keep the branch.

Here's a run that ought to make it easy to tell how much the branch helped. Torque was at 94%, every command got through, and the program executed `a = -a` exactly once, on move 59. With the branch, it finished in 74 steps. Without it, 96.

Did move 59 save us 22 steps?

<video controls muted playsinline preload="metadata" poster="/assets/articles/acrobot/poster-en.png" src="/assets/articles/acrobot/move-59-en.mp4" style="display:block;width:100%;max-width:640px;height:auto;margin:1.65em auto .55em" aria-label="Three replays from one start. The formula finishes in 96 steps and the full program in 74. Suppressing the override just on move 59 gets the arm there in 65."></video>

Left to right, the formula alone, the full program, and the full program with the override disabled for move 59 only. Slow motion on moves 59 and 60.
{: style="font-size:.86em;color:var(--muted);line-height:1.7;max-width:640px;margin:0 auto 1.8em"}

**Skip that one override and the arm finishes in 65 steps. Taking the branch on move 59 cost us nine.**

This bothered me. How could deleting a branch and skipping its only execution possibly give different results?

I pulled up the trace for the arm on the right. It took the branch on move 60.

Of course. Change the motor command on move 59 and the code gets a different input on move 60. “Executed once” was an observation about a particular run. There was no such constraint in the program.

I saved the simulator state at the end of step 58. From that snapshot I tried all three legal actions. For each one I let three different controllers finish the job, starting on move 60. The table gives total steps from the start of the run.

| From move 60 | −1 | +1 | 0 |
|:---|---:|---:|---:|
| Formula only | 96 | 74 | **65** |
| Full program | **65** | 74 | **65** |
| DQN | 87 | 95 | **65** |
{: style="overflow-wrap:normal"}

Line three picks −1. The program changes it to +1. Look at the first two columns. If the formula takes over, switching to +1 saves 22 steps. If the full program takes over, the very same switch costs nine.

**Which way to push now depends on who gets the controls next.** That's the little π in the notation for the [action-value function](https://spinningup.openai.com/en/latest/spinningup/rl_intro.html), `Q^π(s, a)`. It tells you which policy you follow after taking action a in state s. Each cell here is just one rollout. I didn't estimate expected returns.

How often would my answer change? Of the 1,600 runs, 138 never triggered an override. In another 50 the first override coincided with a dropped command. That left 1,412 snapshots, one just before the first override in each remaining run.

At each snapshot I compared the formula's proposed direction with its opposite. I tried each action twice, once with the formula in charge from the next step and once with the full program. I kept the schedule of future dropped commands fixed.

![Switching from the formula to the full program for subsequent steps reversed the ranking in 481 of 1,412 cases. It stayed strictly the same in 511. The other 420 had at least one tie.](/assets/articles/acrobot/switch-en.png)

In the upper right are 352 cases where following the formula was faster if the formula kept control, but reversing its decision was faster if the full program took over. The 129 cases in the lower left went the other way. Move 59 is one of those.

That's **481 out of 1,412, or 34.1%**, where changing the policy for the *rest* of the run flipped the ranking of the two actions *now*.

## Back to the lighter arm

I left a number out of the opening table. With the second link 20% lighter, my program won 53 of the 100 races, tied seven and lost 40.

How do you win more often and still lose by ten steps on average?

![The 53 wins saved 344 steps in total. A single timeout cost the program 431 steps against the DQN.](/assets/articles/acrobot/mass-en.png)

Those 53 wins saved a total of 344 steps. On the one run where my program timed out at 500 steps, the DQN finished in 69. There went all 344 steps and then some.

Here's that `if` again. On step 64 the tip reached a height of 0.9911. It needed to clear 1. On move 74 the program overruled line three for the first time. By the time the simulator cut it off at step 500, its best height was still 0.9911.

<video controls muted playsinline preload="metadata" poster="/assets/articles/acrobot/lighter-en.png" src="/assets/articles/acrobot/move-74-en.mp4" style="display:block;width:100%;max-width:640px;height:auto;margin:1.65em auto .55em" aria-label="The lighter arm from step 55 to step 96. The formula finishes in 85 steps, the full program times out, and disabling just the first override yields 96 steps."></video>

Steps 55 through 96. The formula on the left finishes in 85. On the right, disabling the override for move 74 alone gets it there in 96.
{: style="font-size:.86em;color:var(--muted);line-height:1.7;max-width:640px;margin:0 auto 1.8em"}

Could I blame the whole loss on that one timeout? I dropped that run from both sides. Across the other 99 starts, my program averaged 71.64 steps and the DQN 65.71. I still lost.

I ran three more tests. In one I made the second link 20% heavier. In the other two I changed the moments of inertia of both links, first up 20% and then down 20% from the standard values. Giving each of those tests and the lighter arm equal weight, the program took 83.34 steps to the DQN's 78.98.

## What I learned

On standard Acrobot, six lines of Python were enough to beat this DQN. For motors of varying strength and the occasional dropped command, I got to keep the line that starts the arm swinging. It already agreed with the planner 97.44% of the time. That left us with one question. When should we push the other way?

Across the eight settings, that one correction took the mean from 92.21 steps down to 77.16. The code and all its coefficients still fit in 2 KiB.

In hindsight, I know why I was so surprised by the lighter arm. Over millions of runs I'd tried motor after motor and left the mass of each link at its default. **Another ten thousand starting positions would never have told me what happens when I change a link.**

There's one more thing I like about HL. I can stare at those 406 coefficients all day and still have no idea why the arm timed out. But I can take a hunch about the code and turn it into a very small experiment.

Leave the first 73 moves alone. On move 74, go with line three. From 75 on, give the program back the controls.

The arm that couldn't get over the line in 500 steps made it in 96.
