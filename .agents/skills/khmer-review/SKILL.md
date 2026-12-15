---
name: khmer-review
description: Review Cambodian Khmer storefront copy, checkout instructions and UI labels for clarity, accuracy, Unicode and layout.
---

Use [Awesome Khmer Language](https://github.com/seanghay/awesome-khmer-language) to locate Khmer dictionaries, orthography references and encoding tools. This is a local review workflow, independent of that resource directory.

1. Trace each message to its screen and compare it to the English source. Use short, familiar Khmer action labels. Use កន្ត្រក for the shopping cart, មកយកនៅហាង for pickup and ទំនិញដែលបានរក្សាទុក for saved items.
2. Preserve variable names, currency units, amounts, eligibility conditions, timing, draft notices and the distinction between cash refunds and balance credited to the account. Keep account verification separate from payment confirmation.
3. Check both static copy and API labels in Khmer mode. Respect merchant edits and retain official brand and map names.
4. Run python3 .agents/skills/khmer-review/check.py from the storefront root. This read-only check uses the Python source from a sibling checkout of https://github.com/seanghay/betterkhmer (tested with 9c44d37). Inspect differences manually. Normalization cannot check grammar.
5. Run the dictionary and help tests and check mobile and desktop wrapping with Khmer fonts loaded. Ask a native reviewer to check legal drafts before publishing.
