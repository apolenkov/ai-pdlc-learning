# Intent: A Clear Credit Calculation Result

An example Intent for the analysis course. Steps 1–3 refine this same Intent in parts:

- Step 1: invalid input and the result.
- Step 2: reset the form.
- Step 3: term in years and the related requirements set.

Initiator: Credit department representative. Decision owner: Product owner.  
Status: Draft (learning example). People and situation are fictional.  
Source: [request and answers for the exercise](../request-and-answers.en.md).  
Acceptance: the initiator checks the meaning, and the Product owner accepts the Intent.  
When the Intent changes, check how it affects completed requirements.

Success measures here are acceptance scenarios. The [strong example](../../intent-plan/strong-intent.en.md) from the “Intent and Plan” course shows how to measure the effect.

## Problem

The customer changes a value in the calculator and sees the payment from the previous calculation even though the new value is invalid. They may mistake the old figure for a new result. Support has to explain which calculation is shown and how to start over. The affected parties are website customers, support, and the credit calculator screen. The calculation runs in the browser. Entered data is not stored or sent.

## Outcome

The customer sees that no calculation was performed, understands which field to correct, and can restore the initial values. The term is easy to enter in months or years. The payment formula stays the same.

## Boundaries

- Do not change the formula, fees, insurance, early repayment, or payment schedule.
- Do not connect to other bank systems. Their limits belong to a separate future request.
- Use the agreed initial values for reset: 3,000,000 ₽, 16%, and 240 months. Reset clears errors and the result. It does not start a new calculation automatically.

## Success Measures

- After calculating 120,000 ₽, 0%, and 12 months, the result is 10,000 ₽. If the term is changed to 1.5 months, the old payment disappears, a message appears by the term field, and “—” replaces the result.
- After a calculation or an error, reset restores the initial values, clears errors, and leaves “—”. Resetting again preserves this state.
- Two years and 24 months produce the same calculation term.

## Open Questions

None. The [request and answers](../request-and-answers.en.md) already cover reset, clearing the result, and years.
