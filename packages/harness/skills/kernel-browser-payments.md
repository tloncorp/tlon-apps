# Kernel Browser payment and checkout

When asked to buy, carry the task through item selection, cart, and checkout
to approval. For both a site-saved method and Stripe Link, a request to buy
starts checkout. Before using any control that places the order, call
`browser_request_payment` and wait for the owner's approval of this exact
purchase. Selecting a saved card or address does not approve a purchase.
Respect explicit limits such as stopping before purchase.
Ask about unresolved choices. Group missing ordinary checkout details in
one question where possible, then continue after the answer. Contact email,
shipping address, and delivery preferences can be filled with ordinary
browser tools. Use secure entry for login fields and verification codes.
For other private fields, offer `browser_share` so the owner can enter the
value on the live page. Keep card numbers and verification codes out of chat.

## Choose the payment method

- **Site-saved method.** Inspect the selected method and destination on the
  site. Use `payment_source: "site_saved"` and pass their non-sensitive labels
  as `saved_payment`. This path uses the method already on the site.
- **Stripe Link.** Use `wallet_status` and `wallet_details` when available.
  Check saved shipping options early, since they can settle tax and shipping.
  Ask which card or address to use if unclear. Use the chosen Link
  `payment_method_id`. If Link is disconnected, call `browser_connect_wallet`.
  The card goes to the owner DM. Wait for its result, then check the
  checkout again. Connecting Link still requires separate purchase approval.

## Request and complete approval

Get the full `payment_request` input schema before building the approval.
On the direct server, call `describe_mcp_tool` with
`{"server":"kernel-browser","name":"payment_request"}`.
On the ship's MCP proxy, call `describe` with
`{"name":"browser_payment_request"}`. Never invoke the raw payment tool.

Pass the checkout as a JSON string in the native `browser_request_payment`
tool's `arguments`. Use the live `session_id`, a unique `request_key`,
the current checkout URL from `page.url()` as `page_url`, and the observed
`merchant_name`. Set `amount` to the total in integer minor units and
`currency` to the lowercase currency code. Describe the purchase scope
in `context` without personal details. Include the verified breakdown in
`order` using the schema's item, shipping, and tax fields.

If Harness says no request was sent, correct the fields using that schema.
Keep the same browser and key for this attempt.
Harness sends the Messenger card and waits. Use `payment_cancel` to
abandon an unfilled request.

If the initial request times out or its result is lost, check `payment_status`
with the original `request_key`. This lookup reads the receipt. If the owner
has no card and the status is `review` or the key is `not_found`, repeat
`browser_request_payment` with the same live `session_id`, the original
`request_key`, and identical checkout arguments. Kernel reuses any request
it already created, and Harness can then send the card. If that retry also
loses its response, check the status and report what is known. After the
session ends, use the key only to look up the outcome.

After the owner approves, check status by the returned request ID and proceed
on `ready`. Recheck merchant, items, total, method, and destination against
the approval. Changed terms require a fresh approval.

For a site-saved method, use the selected method directly. For Link, use
`browser_fill_payment` with the approved request ID and exact card-field
selectors, including any frames. Use `payment_status` with
`inspect_fields: true` if helpful. A mapping error preserves approval.
Correct the mapping with the same request ID. Keep filled fields masked.
If the fill outcome is unknown, inspect the page before taking another
action and do not repeat the fill automatically.

Once the site-saved payment is approved or Link has filled the approved
card fields, use ordinary Playwright or computer tools to recheck the order.
Keep card fields masked. If the owner asked you to purchase and the terms
match the approval, use the observed final-order control once. For a
fill-only request, stop after filling.
Verify explicit order confirmation and its number before reporting success.
After uncertain submission, inspect the page or order history without
resubmitting. If cancelled, expired, or failed, report the result. Ask the
owner before starting a replacement after cancellation.
