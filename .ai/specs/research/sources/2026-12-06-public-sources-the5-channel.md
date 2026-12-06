# Public sources: The 5 YouTube channel, review for E01-T02 (secondary)

- Date reviewed: 2026-12-06
- Tag: `[DOCUMENT]` public videos; **not interviews conducted for this project**
- Channel: https://www.youtube.com/@the5org (playlist "The 5", 32 videos, plus channel uploads)
- Method: titles of all listed videos screened; transcripts of the six most relevant videos searched and read in the relevant parts by the owner with an AI assistant. Timestamps refer to each video; content is paraphrased. The speakers did not answer our questions, so nothing here answers Q02 directly.

## Videos checked

| Video | Relevance to #8 | Link |
|---|---|---|
| AI_TechLeaders webinar (Open Mercato core team, ~1:22 h) | high: how a team ships with autonomous agents, review and QA | https://www.youtube.com/watch?v=WuX_W72RXwQ |
| How Piotr Karwatka builds open-source hits and what Open Mercato is (~1 h) | medium: covered in `2026-12-06-public-source-ai-coding-podcast.md` | https://www.youtube.com/watch?v=N1ozBqw6Ryc |
| What AI enthusiasts won't tell you (Maciej Cielecki, 10Clouds, ~11 min) | medium: human review being removed from the loop | https://www.youtube.com/watch?v=Eoa_tokRi24 |
| AI-native agency with Open Mercato (Maciej Greń, ~15 min) | medium: accountability for AI-generated code in enterprise | https://www.youtube.com/watch?v=7Iwjydw7hGI |
| Open source x AI (Sebastian Wróbel, ~11 min) | low: a three-person team running 12 agent terminals | https://www.youtube.com/watch?v=lPRs4r9ucmM |
| Agency in the times of AI (Tomasz Karwatka, ~29 min) | none: business models and pricing | https://www.youtube.com/watch?v=1CxU_pRdi58 |

The other videos are about growth, sales, leadership, succession and pricing, and were not opened.

## Findings

**No concrete case of an agent breaking a domain promise** appears in any checked video. The evidence below is about how teams handle agent output, not about incidents.

1. **Humans no longer review every PR; human attention is rationed.** The Open Mercato team says agents review all pull requests and people do not, because reviewing everything would be impossible and would remove the speed gain. People run manual tests only on PRs the automated review flags as needing QA. That made QA a bottleneck as contributions grew, and the team is tuning which PRs really need a human, since some could merge without manual testing. (WuX_W72RXwQ, 1:15:26–1:16:32)
2. **Testers were overwhelmed by agent-made PRs.** After autonomous skills fixed many issues at once, the testers received more UI-touching PRs than they could handle; the team added an automated QA skill that posts screenshots and agent-written manual test instructions to each PR. (WuX_W72RXwQ, 1:17:30–1:18:58)
3. **The team relies on a large test net to catch agent mistakes.** Every skill makes sure a change is tested, giving thousands of tests; the speaker says this leaves almost no risk from hallucinations, because tests catch an agent that gets lost. Long autonomous sessions (one over 40 hours and 290 commits) run with periodic review and tests. (WuX_W72RXwQ, 30:03–31:54)
4. **Governance is the gap teams have.** AI know-how in teams sits with individuals, without orchestration or governance beyond a narrow group. (WuX_W72RXwQ, 4:08–4:23)
5. **Practitioners are removing humans from the loop on purpose.** One speaker reviewed agent code to keep technical debt down, then felt newer models removed most of that need; he describes the human in an autonomous loop as a "brake" that systems will be designed to need less. (Eoa_tokRi24, 3:16–3:30, 5:25–6:13)
6. **Enterprise buyers need someone accountable for AI-generated code.** A person has to take responsibility for a production system and needs to know what they vouch for; the Open Mercato enterprise offer includes architecture audits and code reviews to give that confidence. (7Iwjydw7hGI, 2:30–2:54, 11:42–13:42)

Evidence strength for A01: **weak for "agents silently break promises"** (no incident described); **moderate to strong for "teams cannot review everything and need to decide where human attention goes"** (findings 1, 2, 5).

## Implications for invariantly (owner to decide)

- **Reframe the core pain.** The observed problem is not "agents break promises" but "humans can no longer look at everything, so which changes need a human?". The contract-change gate answers exactly that: route human attention to the PRs that change a promise. Finding 1 describes a team doing this by hand.
- **Position against "the test net is enough" (finding 3).** A large test suite catches regressions, but not a test that an agent weakens or deletes, nor a promise that no test guards. invariantly's link between rules and tests, and treating test removal as a contract change, is the answer to that belief.
- **Keep the gate narrow (finding 5).** Teams are removing humans from loops; a gate that stops many PRs will be switched off (A04). It must stop only promise changes.
- **Enterprise accountability is a later segment (finding 6).** It supports the "regulated companies / audit" group in axis 4, not the first group.

## Interview candidates for #8

- Open Mercato core team members and especially its testers: they live with the QA bottleneck from finding 2.
- A practitioner who removed human review from the loop (finding 5): useful as a contrarian interview.
