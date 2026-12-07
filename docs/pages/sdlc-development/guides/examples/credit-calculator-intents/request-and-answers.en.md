# Request and Answers

A fictional request about a credit calculator and the initiator’s answers. Use them to write your own Intent.

## Request

“After invalid input, the customer sees the old payment and thinks the calculator has recalculated. Add a ‘Clear’ button so they can start a new calculation, explain errors clearly, and allow the term to be entered in years. Leave the formula and the bank’s other products unchanged.”

## Initiator’s Answers for the Exercise

| Analyst question | Confirmed answer |
|---|---|
| What should happen to the old result after an error? | Remove it. Show “—” and a message by the invalid field. |
| What does “start over” mean? | Restore 3,000,000 ₽, 16%, and 240 months. Clear errors and the result. Do not run the calculation automatically. |
| What should another reset do? | Keep the form in the same initial state. |
| How are months and years related? | Two years means 24 months. Use the same term for the calculation. |
| Should values be stored or sent to the bank system? | No. This request changes the screen only. |
| How do we accept the result? | Check an error after a successful calculation, reset after a calculation and after an error, a repeated reset, and equal terms in years and months. |

## Your Task

What to do depends on the course.

- “Intent and Plan” course: save your file as `intent.md` using the [course template](../intent-plan/intent-template.en.md). Example: [strong Intent](../intent-plan/strong-intent.en.md).
- Analysis course: this is a separate learning example based on the same request. Create a separate `intents/clear-calculation-result.md` file using the [short analysis template](intent-template.en.md), then compare it with the [worked example](intents/clear-calculation-result.en.md). Do not change the accepted Intent from the previous course.

Check each conclusion against the request and answers, and leave unknowns as open questions. In real work, the initiator confirms the answers. The next lessons continue working with your document.
