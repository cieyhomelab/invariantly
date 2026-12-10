# Interview guide: agents breaking intended rules (E01-T02, E01-T02b)

Goal: find out whether developers who build with AI coding agents have had an agent break, or nearly break, a rule their application is meant to keep, how they noticed, what it cost, and what they do about it today (A01, A01′, Q02).

This is about **their last real case**, not about invariantly. Do not describe or show the tool until the questions below are done.

## Who to talk to

- Developers who use AI coding agents (Claude Code, Codex, Cursor, Copilot agent or similar) on an application with real users or real data.
- Mix: solo developers (first group), people on teams with code review, people running agent pipelines with little human review, maintainers who receive AI-written PRs.
- 30 minutes. Record only with consent; otherwise take notes.

## Before you start

- Check connection and recorder before starting.
- Say the consent sentence (below) on the recording.
- Ask questions 7–9 before describing the idea.

## Consent (say at the start)

"I'm collecting experiences of working with AI coding agents. With your permission I'll write a short note. It names your role, not you or your company, and it may be published in an open-source project's repository. Is that OK?" If they say no to publishing, keep the note private and record only that an interview took place.

## Questions

1. Context: what are you building, and how much of the code do agents write today?
2. "Think of the last time an agent changed something it shouldn't have, not a syntax error but something your app is supposed to guarantee." If nothing comes to mind: "What rules in your app would really hurt if they broke?" Ask the case as a sequence, one step at a time, and let them finish each step before the next:
   1. What changed?
   2. What was expected instead?
   3. When and how did you find out? (review, a test, a user, production, by chance) How long after the change?
   4. What did it cost? (time, money, data, trust, nothing)
   5. How did you fix it?
3. Why didn't something catch it earlier?
4. What do you do now to prevent it? (instructions to the agent, tests, review, nothing) How well does it work?
5. Where are those rules written down today, if anywhere? Who decides when one may change?
6. When an agent's PR touches something important, how do you notice? How much of the diff do you actually read?
7. Which rules does your team assume CI enforces?
8. How would you know if that check stopped running?
9. Last time a rule turned out not to be enforced — what happened?
10. Is there anything else you'd want to tell me about it?

Only after question 10, optionally: describe invariantly in two sentences and ask "What would make you not use something like this?"

## Avoid

- Leading questions ("Wouldn't it be useful if…?", "Do you worry that…?").
- Asking about the future ("Would you use…?") instead of the past.
- Pitching. Opinions about the idea are weak evidence; past behaviour and money or time spent are strong evidence.

## Note (one per interview)

Save in `.ai/specs/research/interviews/` using `.ai/specs/research/templates/interview-note.md`, tagged `[INTERVIEW]`:
- date; role and team size (no names, no company names); agents used;
- the case in their words: what broke, how found, delay, cost;
- current workaround and how well it works;
- where their rules live and who may change them;
- quotes (short, with consent);
- what this supports or contradicts: A01, A01′ (rules believed enforced but not enforced, #32), target group, A04 (gate fatigue).
