# Kernel Browser secure entry

First check if the site is already signed in. If it
needs input, inspect the intended form with Playwright. Choose each visible
input by its observed label, name, or enclosing form. Require one match.
Mark the input itself without changing the site's labels, names or IDs:

```js
const input = page.getByLabel('Email', { exact: true });
if (await input.count() !== 1 || !await input.isVisible()) {
  throw new Error('Inspect the current login form again');
}
return await input.evaluate(el => {
  const marker = crypto.randomUUID();
  el.setAttribute('data-tlon-input', marker);
  return marker;
});
```

Substitute the observed locator and repeat for each input. Keep the
returned markers. Use `{"name":"tlon-mark:<marker>"}` to select a marked
input for `browser_login`. Use just the marker for `browser_secure_entry`.
If a marker fails to match, inspect and mark the current inputs again.
If Kernel reports `unsupported_field`, offer `browser_share` for the same
session so the owner can enter that value directly. Keep it out of chat.

## Saved login or manual entry

1. Navigate to the site's login page before calling `browser_login` with
   `session_id` and `action: "list"`. Match the site's records using source
   field metadata. Ask which account to use if unclear. On
   `invalid_credential_origin`, navigate to the intended HTTPS login page,
   inspect it, and retry. An empty list means no saved login matched. On
   `vault_unavailable` or `saved_login_unavailable`, tell the owner that
   saved-login lookup is unavailable. For either an empty list or an
   unavailable lookup, continue with manual secure entry in this session.
2. If a saved record matches, call `browser_login` with `session_id`,
   `action: "prepare"`, and the exact marked `fields`. Keep the returned
   `formId` and each input's `fN` ID.
3. Call `browser_approve_login` with `session_id`, `form_id` set to that
   `formId`, `record: {id, revision}`, and one explicit binding for each
   prepared input. For example, `{"sourceField":"email","targetField":"f0"}`.
   Use the observed field purpose and Vault field metadata. Never map a
   password into a visible text field or select `tlon_` metadata.
4. For manual entry, call `browser_secure_entry` with `session_id` and
   `markers` containing the exact marker strings. Select only this visible
   step. Prepare each step separately for email-first login. Verification
   codes are temporary. Keep login identifiers, passwords, and codes out
   of chat.

Harness sends the card privately to the owner. The result resumes the
requesting conversation, including a channel or thread. Keep
the same session and let the call finish. Ask before requesting a new card
after cancellation.

## After the fill

Filling leaves submission to the next step. Call `kernel_secure_form_observe`
and use the observed numeric `control` index with `kernel_secure_form_act`.
Observe again before another action. If fill is unknown or partially failed,
check `kernel_secure_form_status` and inspect the same page before deciding
how to continue. Never read field values to check a fill. Clear the protected
step with `kernel_secure_form_clear` before abandoning it for a fresh attempt.

If the site rejects the credentials, report the observed error and stop.
Verify authenticated content after the form is gone.

## When Next leaves the same sign-in step

Give the page a moment to advance. If the same step remains with no error
or new field, a native passkey dialog may be covering the page. Neither
the DOM nor masked form observations show browser dialogs. Do not click
Next again, request a second fill of the same step, or script WebAuthn.

1. Stay in the same session. If the completed email step still reports
   `protected: true`, ordinary computer tools are blocked. Use
   `kernel_secure_form_clear` to empty that stale field and confirm
   `protected: false` before inspecting the display. If the fill is
   uncertain, resolve its status first.
2. Take a `kernel_computer_screenshot`. Only if the image shows a passkey
   dialog, use `kernel_computer_click` on its visible password option or
   Cancel control. Never guess coordinates or approve passkey enrollment.
3. Inspect the page again. If a password field appears, mark just that
   field and request secure entry in this session. If a passkey is required
   or you cannot inspect the dialog, offer the owner the same live browser.
