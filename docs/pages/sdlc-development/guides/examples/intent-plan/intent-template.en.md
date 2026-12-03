# intent.md Template for the “Intent and Plan” Course

This template extends the analysis course template. It keeps the same header and sections, adds measurement fields under “Success Measures,” and adds “Change Plan” and “Risks.” The Product owner writes and accepts the document. The analyst helps and opens the MR from their own account.

The linter checks the structure. See the command for checking it in [step 4 of the “Review and Approval” course](../../i4-accept.html). A reviewer checks the meaning: does it describe a problem instead of a solution? Before the final approval, the analyst records “Status: Accepted” in the final commit. The same step 4 describes approval and handoff order.

Initiator: <who reported the need>  
Decision owner: <who is accountable for the product, writes and accepts the document>  
Assistant (analyst): <who helps with questions and boundaries; optional field>  
Status: Draft  
Source: <request, task, or interview>

## Problem

Who has the problem, what happens now, and how does it get in the way? Which users and parts of the product are affected? Do not record the solution here.

## Outcome

What will a person be able to do after the change? Do not choose a technical solution in advance.

## Success Measures

What observable result will show the Product owner that the need has been met? State how each effect will be measured:

- Metric: <a number that shows the effect>
- Baseline: <today’s value; if unknown, say “not determined” and why>
- Target: <the value to reach>
- Review date: <when to check the result>
- Measurement method: <where the number comes from>
- Owner: <who checks the number by the due date; “not determined” with a reason is acceptable>

If there is no baseline value, record the measurement method, owner, and review date. A critical gap becomes an acceptance condition or a reason to return the document to the Product owner.

## Boundaries

What must stay as it is? What is explicitly outside the work? Which systems will not change? Which constraints should be considered in advance, and where did each come from?

## Open Questions

Which answers are still unconfirmed? Who will confirm them (owner)? What is the source of each question? When is the answer expected? Leave unknowns as questions instead of presenting assumptions as decisions.

## Change Plan

Fill this in during step 3, “Change Plan.” Use one row per change.

| Identifier | Change | Outcome | Role | Depends on | Acceptance signal |
|---|---|---|---|---|---|
| change-1 | <what changes> | <what the person gets> | <who does it> | <what it depends on> | <when it is considered complete> |

## Risks

What could prevent the effect from being achieved? What will we do if the risk occurs?
