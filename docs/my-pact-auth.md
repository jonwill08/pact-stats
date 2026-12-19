# My Pact Discord login

My Pact can use Supabase Auth with Discord. Signed-out visitors can still preview a player and team on their device. Signed-in preferences are private and follow the account across devices. Only accounts confirmed by a PactBot admin receive a verified gamertag and captain status.

## Owner: configure Discord OAuth

1. Open [Discord Developer Portal](https://discord.com/developers/applications) and create a separate application named Pact Elite (or use your existing application).
2. Open its OAuth2 settings. Add this exact redirect URL:
   `https://feysahzjwqfyeaqbvojo.supabase.co/auth/v1/callback`
3. Copy the OAuth2 Client ID and Client Secret directly into the Discord provider under Authentication in the [Pact Elite Supabase project](https://supabase.com/dashboard/project/feysahzjwqfyeaqbvojo). Enable the provider and save. Do not share the secret in Discord, GitHub, or an AI chat.
4. Under Authentication > URL Configuration, set the Site URL to `https://jonwill08.github.io/pact-stats/` and allow this additional exact redirect: `https://jonwill08.github.io/pact-stats/?pact-auth=1`.

## Maintainer: activate after owner approval

- Apply the reviewed auth-only migration 004 from pact-bot. Do not import league data or enable the live league database cutover as part of this step.
- The deploy workflow defaults to the Pact Elite project URL and browser publishable key, with `VITE_PACT_AUTH=1`. GitHub Actions repository variables with the same names override these defaults. Never use a service-role key. The browser publishable key is not a secret; RLS and RPC permissions enforce account isolation.
- Rebuild and deploy. Test hosted Discord sign-in, verified and unlinked accounts, preferences after reload, a second account, and sign-out.
- Have a PactBot admin explicitly reconfirm existing chat identity links (for example, tag PactBot and request that it link a Discord member to their gamertag). Self-reported chat links do not establish verified website identity.
- Set the GitHub Actions repository variable `VITE_PACT_AUTH=0` and rebuild if login needs to be paused. Guest mode remains available.

This setup is independent of live league reads and writes. The OAuth client secret belongs only in Supabase's provider settings.


## My Pact gamertag requests

Signed-in players without a verified gamertag submit a request directly from My Pact. The private request uses the Discord provider ID from Supabase Auth, never a nickname. Requests do not grant identity until a league admin approves.

- `/my-pact-requests` lists pending requests privately for admins, with the Discord member and requested gamertag.
- `/my-pact-review request_id:<id> approve:True` confirms the link; use `approve:False` to decline. Confirm the member and gamertag before approving. Conflicting links require a commissioner correction.
- The member clicks **Refresh account** after approval. Later username or nickname changes do not affect the link.
- Apply `005_my_pact_link_requests.sql` after migration 004. Rolling back 005 removes the queue but preserves previously verified identity links. Neither migration changes league data authority.
