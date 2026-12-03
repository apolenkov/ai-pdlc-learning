# Analyst’s Notes After Testing the Screen

> Learning example. All people and dates are fictional.
> These notes record the inputs and results of each check on 2026-04-22. Repeat the checks after changing the product.

- **Tester:** Oleg Sidorenko, analyst
- **Date:** 2026-04-22
- **What was tested:** the credit calculator on the bank’s website in Google Chrome
- **How it was tested:** opened the page, entered values in three fields, clicked “Calculate,” and recorded what appeared in the result line. The code was not inspected. The test snippet in section 2 was provided by the course organizer as an additional learning source.

## 1. Initial Field Values

Opened the page. The amount was 3 000 000 ₽, the annual rate was 16%, the term was 240 months, and the result line showed “—”. Clicked “Calculate.” The result line showed 41 738 ₽.

The screen has three fields labelled “Loan amount, ₽,” “Annual rate, %,” and “Term, months,” and a “Calculate” button. There is no “Reset” button.

## 2. Term: No Bounds Shown

- 120 000 ₽, 0%, 1 month → 120 000 ₽, no message.
- 120 000 ₽, 0%, 361 months → 332 ₽, no message.
- 120 000 ₽, 0%, “1,5” in the term field → the message “Check the entered values”; no new payment.

In the tested cases, terms of 1 and 361 months were accepted, while the fractional term entered as “1,5” was rejected. These examples do not prove that every whole-number term is allowed. More checks or confirmation from the code are needed to establish the full range.

The following test snippet from the learning reference was also provided for analysis:

```ts
if (!Number.isInteger(months) || months < 1) {
  fail(monthsField);
  return;
}
```

Together with the observations, the snippet confirms the validator rule: the number of months must be an integer of at least 1. This check has no upper bound.

## 3. Amount: No Bounds Shown

- 500 ₽, 0%, 10 months → 50 ₽, no message.
- 5 000 000 000 ₽, 0%, 100 months → 50 000 000 ₽, no message.
- 10 001 ₽, 0%, 2 months → 5 001 ₽, no message.

The minimum and maximum amount are not checked. The screen shows no kopecks. For a loan of 10 001 ₽ over 2 months, the calculated payment is 5 000.5 ₽ and the screen shows 5 001 ₽.

## 4. What Happens on an Error

The screen showed a payment of 10 000 ₽ (120 000 ₽, 0%, 12 months). I entered “1,5” in the term field and clicked “Calculate”:

- A message appeared: “Check the entered values.”
- The message did not say which field to correct.
- The previous payment of 10 000 ₽ remained on screen. No new result appeared.

The same result occurred with an empty amount, a rate of −5, and a rate of 101. The message did not name the field. Focus moved to the first invalid field.

This is poor for the customer. It is easy to mistake the old payment for a new result.

## 5. What the Page Remembers

Closed and reopened the page. It showed 3 000 000 ₽, 16%, 240 months, and “—” again. The previous calculation did not return. In the developer tools’ Network tab, no new requests were observed when clicking “Calculate.” This does not prove that the page never sends data in other scenarios.

## 6. What the Screen Does Not Show

- **Browsers.** The screen says nothing about supported browsers, so this could not be checked. Information from the Product owner and checks in the stated browsers are needed.
- **Who the calculator is for.** The screen does not say whether it is for a customer on the website or a call centre operator.

## 7. When the Result Changes

Calculated the initial values of 3 000 000 ₽, 16%, and 240 months. The screen showed 41 738 ₽. Changed the amount to 1 000 000 ₽ without clicking the button. The previous payment of 41 738 ₽ remained on screen. Clicked “Calculate.” The result changed to 13 913 ₽.
