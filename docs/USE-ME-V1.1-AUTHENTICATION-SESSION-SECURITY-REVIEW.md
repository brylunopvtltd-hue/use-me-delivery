# USE ME V1.1 — Authentication, Login, Registration & Session Security Review

Date: 2026-12-15
Scope: Read-only production Supabase catalog/config-advisor inspection and static review of the release-branch customer app and owner dashboard.
Branch: `release/v1.0-preparation`

## Executive summary

No confirmed customer-to-owner role escalation was found in the inspected profile trigger and RLS policies. New Auth users receive a profile with the server-assigned `customer` role. Profile self-insert and self-update policies require both `id = auth.uid()` and `role = 'customer'`; the owner administration policy separately requires `is_owner()`. The public profile table has RLS enabled and no anon-targeted policies.

The customer app currently supports email/password sign-in, email/password registration, signup confirmation resend, email magic-link sign-in, sign-out, and auth-state refresh. The inspected source contains no password-reset flow (`resetPasswordForEmail`) or password-update flow (`updateUser`). The password login handler also lacks local exception handling and button/loading-state protection.

Supabase's Security Advisor confirms leaked-password protection is disabled. Current connector access does not expose the project's Auth dashboard configuration (password policy, email confirmation toggle, allowed redirect URLs, rate limits, session lifetime/refresh settings, or MFA enrollment policy), so those settings could not be independently verified here.

## Evidence and checks

### Auth account/profile consistency (aggregate only)

- Auth users: 3
- Confirmed users: 3
- Unconfirmed users: 0
- Active banned users: 0
- Deleted users: 0
- Anonymous users: 0
- Sessions: 5
- Sessions with expired `not_after`: 0
- MFA factors enrolled: 0
- Profiles: 3
- Auth users missing a profile: 0
- Orphan profiles: 0

No email addresses, user IDs, session tokens, IP addresses or user-agent values were retrieved for this report.

### Signup trigger and role safety

- `auth.users` has an INSERT trigger `on_auth_user_created_useme` calling `public.create_customer_profile()`.
- The trigger is SECURITY DEFINER with fixed `search_path = public`.
- It inserts `new.id`, the display name from user metadata, and a literal `customer` role; it does not accept a role from user metadata.
- Existing profile row is left unchanged on conflict.
- The profile table has RLS enabled.
- Customer self-insert policy requires `id = auth.uid()` and `role = 'customer'`.
- Customer self-update policy requires the same conditions in both USING and WITH CHECK, preventing a customer from changing their own role to owner/staff.
- Profile SELECT policy is self-or-owner; owner administration policy requires `is_owner()`.
- No anon-targeted profile RLS policy was found. Although table grants include anon/authenticated privileges, RLS remains enabled and the inspected policies target authenticated users only.
- `update_my_profile` checks `auth.uid()` is non-null and updates only the row with `id = auth.uid()`. It does not accept a user ID or role argument.
- No inspected application authorization path used user-editable `user_metadata` or `raw_user_meta_data` as an owner/staff authorization claim. Owner dashboard role lookup calls the server-side `my_useme_role()` RPC.

### Customer app Auth flows (static source review)

Observed Supabase Auth SDK calls in the deployed-source asset:
- `signInWithPassword`
- `signUp`
- `resend({ type: 'signup' })`
- `signInWithOtp` (email magic link; `shouldCreateUser: true`)
- `getUser`
- `signOut`
- `onAuthStateChange`

Registration validates email shape, non-empty name (minimum 2 characters) and a client-side password length of at least 8 characters. It stores only `display_name` in user metadata; database trigger still assigns the role as customer. With email confirmation enabled, the UI tells the user to check email/spam. This is consistent with the observed account confirmation state, but the actual Auth confirmation setting was not accessible from this connector.

The email magic-link flow uses the current origin and pathname plus `#account` as `emailRedirectTo`, and permits account creation. This can create an account without the normal registration name field; the profile trigger then uses an empty display name. Decide whether passwordless registration should be allowed and, if so, add a profile-completion step before checkout/shop application.

### Gaps / risks

1. **Password recovery is missing from the customer UI (release gap).** No `resetPasswordForEmail` or `updateUser` call or recovery form was found in the reviewed customer app asset. A customer who loses a password has no visible password-reset route. Magic-link sign-in is a workaround, not a password reset.
2. **Password login error handling is weaker than registration.** `usemeSignIn()` does not use try/catch, does not disable the login button while pending, and passes the SDK error message directly to the status text. A rejected network promise can leave the user without a clear in-app message.
3. **Leaked-password protection is disabled.** Supabase Security Advisor reports `auth_leaked_password_protection` as a warning. Enable it after confirming the setting and user-facing validation behavior in a controlled test.
4. **Auth dashboard settings not inspectable through current connector.** Password policy, email confirmation, redirect allow-list, SMTP configuration, rate limits/CAPTCHA, session lifetime, refresh-token reuse settings and MFA policy remain unverified. Do not assume these are secure or insecure based only on database catalog queries.
5. **Passwordless signup can produce blank profile names.** `signInWithOtp` uses `shouldCreateUser: true`; the profile trigger falls back to an empty string when display_name metadata is absent.
6. **No enrolled MFA factors.** The current count is zero. This does not prove that MFA is disabled at project level; no user is currently enrolled. Owner MFA policy should be decided before public launch.

### No confirmed issue in inspected areas

- No profile role escalation through the inspected self-update/self-insert policies.
- No missing profile rows for the current Auth users.
- No expired sessions were reported by the aggregate query.
- No direct client-side use of the Supabase service-role key was identified in the reviewed customer asset; the browser client uses a publishable key.
- Owner dashboard role visibility is supplemented by server-side role lookup and must not be treated as authorization based solely on hidden UI.

## Recommended actions (not applied)

1. Add a complete password recovery journey:
   - Request reset email with `resetPasswordForEmail`.
   - Use a narrowly scoped allowed redirect URL.
   - Handle the recovery callback and show a password update form using `updateUser({ password })`.
   - Confirm success, then return to sign-in; test expired/reused links and wrong redirect.
2. Harden `usemeSignIn()` with email/password validation, a disabled/loading button, try/catch/finally, and user-safe error messages.
3. Decide whether email magic-link sign-in may create new accounts. If yes, require profile completion (display name and any mandatory contact details) before checkout or seller onboarding.
4. Enable leaked-password protection in Supabase Auth after checking password policy compatibility and testing weak/compromised-password rejection in an isolated environment.
5. Review Auth dashboard settings directly in Supabase Dashboard: email confirmation, minimum password length/strength, allowed redirect URLs, rate limits/CAPTCHA, SMTP delivery, session/refresh-token settings and MFA policy.
6. Enroll and test an Owner MFA factor in a controlled environment before requiring MFA for Owner accounts.
7. Add tests for email confirmation, resend, magic-link sign-in, account enumeration-safe messages, recovery link expiry/reuse, password update, session refresh, sign-out, and owner/customer role separation.

## Verification limits

- This is a static code and read-only database catalog/config-advisor review, not an end-to-end browser test.
- No real password-reset email, magic link, registration, login or sign-out flow was executed.
- No dedicated test accounts or isolated Auth environment were available.
- Supabase dashboard Auth settings were not available through the connected management tools.
- No Auth settings, users, sessions, profiles, triggers, policies, grants, secrets or production data were changed.


## Release-branch implementation update (2026-12-15)

Implemented on `release/v1.0-preparation` only:

- Added a customer-facing **Forgot password?** entry from the existing sign-in form.
- Added reset request email input and calls `auth.resetPasswordForEmail(email, { redirectTo: origin + '/profile' })`.
- Added a password recovery panel that is shown only after the Supabase `PASSWORD_RECOVERY` auth event.
- Added new-password and confirmation fields; validates minimum 8 characters and matching values before calling `auth.updateUser({ password })`.
- Uses a neutral reset-request confirmation message to avoid revealing whether an email is registered.
- Hardened password sign-in with email/password validation, disabled/loading button state, try/catch/finally, and a generic credential failure message rather than exposing raw Auth errors.
- Updated the core asset cache-busting query string.

### Deployment prerequisites and limitations

- Supabase Auth **Redirect URLs** must allow the exact production origin's `/profile` URL (and any intended staging URL) before the reset email can complete. This setting was not changed because dashboard configuration is not available through the current connector.
- The implementation is committed to the release branch but is **not deployed** to the production Cloudflare Worker.
- No password reset email was sent and no user password/session was changed.
- Browser/device testing, expired/reused-link tests, and confirmation of the actual redirect allow-list remain pending.
