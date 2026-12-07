# Strong Intent: a Stale Payment After Invalid Input (Learning Example)

A strong example of an Intent for the course “Intent and Plan”: it describes the problem in the user’s words without prescribing a solution, gives an effect with a measure and review date, states the boundaries, and names an owner and source for each question. The people, situation, and figures are fictional. Original request:
[Request and answers](../credit-calculator-intents/request-and-answers.en.md).

Initiator: Credit department representative
Decision owner: Product owner
Assistant (analyst): Calculator team analyst
Status: Draft
Source: Credit department request and initiator’s answers

## Problem

After invalid input, the customer sees the previous payment and mistakes the old figure for a new result: “I clicked ‘Calculate,’ but the old figure is still there.” Support has to explain which calculation is shown and how to start over. The affected parties are website customers, support, and the credit calculator screen.

## Outcome

The customer can see that no calculation was performed, understand which field to correct, and restore the form to its initial values.

## Success Measures

- Metric: weekly support requests caused by a stale payment
- Baseline: 42 requests per week (fictional learning value)
- Target: 25 requests per week by March 2027 (fictional learning value)
- Review date: 2027-03-31 (learning example value)
- Measurement method: the topic recorded in the support request log
- Owner: Product owner

The “Observation” stage will check this figure. The course does not guarantee the result.

## Boundaries

- Leave unchanged: the formula, fees, and the bank’s other products.
- Do not connect to other bank systems.
- Constraint: calculate in the browser and do not send data anywhere (source: the request and the initiator’s answers).

## Open Questions

- How should a term entered in years be shown: in a separate field or in the same field as the term in months? Owner: Product owner. Source: request. Due: by the end of the week.
- Which validation message for an invalid field will customers understand best? Owner: Support. Source: request. Due: by the end of the week.

## Change Plan

| Identifier | Change | Outcome | Role | Depends on | Acceptance signal |
|---|---|---|---|---|---|
| change-1 | On invalid input, remove the stale payment, show “—” instead of a result, and display a message by the invalid field | The customer sees that no calculation was performed and understands which field to correct | Development team | None | After a calculation, changing the term to 1.5 months removes the stale payment, shows a message, and displays “—” |
| change-2 | Reset the form to the initial values from the request: 3,000,000 ₽, 16%, 240 months; clear errors and results without starting a calculation | The customer can restore the initial values and start over | Development team | None; the product owner decides whether this follows change-1 (learning example condition) | Resetting after a calculation or an error restores the initial values; resetting again preserves the state |
| change-3 | Allow the term to be entered in years: two years means 24 months, and the calculation uses the same term | The customer can enter a term in years or months and get the same result | Development team | None; the product owner decides whether this follows change-2 (learning example condition) | Two years and 24 months produce the same calculation term |

## Risks

- Customers may not understand the validation message. Refine the text with Support, the owner already named in “Open Questions.”
- A term entered in years may be understood differently from a term in months. The Product owner confirms the interpretation before analysis.
- The March target may not be met. Check the support request log as described under “Success Measures.”
