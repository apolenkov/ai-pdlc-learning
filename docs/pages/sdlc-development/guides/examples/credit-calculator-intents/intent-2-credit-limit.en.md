# Change Intent: Amount Limit from the Bank System

> Learning example. All people and dates are fictional.
> A second, independent request for the same calculator. This is the input for step 5, “Product Context,” of the analysis course. The `limit-credit-amount` change folder refers to this document.

Initiator: Credit department representative.  
Decision owner: Product owner of “Credit Calculator.”  
Status: Draft (learning example).  
Date: 2026-05-19 (fictional).  
Source: Fictional request from the credit department. In a real project, link to the actual request or task.

## Problem

The Credit department asks the calculator to show results only for amounts the bank allows. The calculator currently works for any amount, whether 500 ₽ or 5 billion ₽, even though loans of those amounts are not available. A person sees a payment for a loan that does not exist and visits a branch with false hope. A separate program, the bank system, stores the limits for who may receive how much. Affected parties are customers, support staff, the calculator, and that system.

## Outcome

The calculator gets its boundaries from the bank system: a minimum of 10 000 ₽ and a maximum of 100 000 000 ₽. Amounts within the boundaries are calculated as before. An amount outside the boundaries is an error, and a dash replaces every result, however many there are. The boundaries are not entered manually. The calculator gets them from the bank system.

## Boundaries

Do not change the limits themselves. The bank sets them in its system. Do not change the formula. The figure on screen is an estimate, not a promise from the bank. A branch still issues the loan.

## Success Measures

Checks for the future implementation:

- 10 001 ₽, 0%, 2 months: a calculation is shown, with a payment of 5 001 ₽.
- 101 ₽: an error and a dash are shown.
- The bank system’s limit changes: after an agreed refresh, the calculator applies the new value without changing the formula.

## Open Questions

- Are the minimum and maximum amounts included in the allowed range?
- When does the calculator receive new limits?
- Can it use the most recently known values if the bank system is unavailable?
- Who owns the interface for retrieving the limits and its security?

Transfer answers into the requirements after the decision owner and technical participants confirm them.
