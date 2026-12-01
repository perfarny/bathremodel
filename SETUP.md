# Email sign-in setup

The app stays on GitHub Pages. Shared data moves to Supabase: **anyone can
read it**, while only the two approved email addresses can edit. Do not enter
card numbers, shipping addresses, order numbers or receipt images. The old
GitHub data and its history remain public after migration.

## 1. Create a Supabase project

1. Create a project at [Supabase](https://supabase.com/).
2. In **Authentication > URL Configuration**, set the Site URL to
   `https://perfarny.github.io/bathremodel/` and add that same URL to the
   Redirect URLs.
3. In **Authentication > Sign In / Providers > Email**, enable email sign-in
   and sign-ups. Editors sign in using a magic link; they do not need a GitHub
   account.
4. Configure a custom SMTP provider under **Authentication > SMTP Settings**
   to reliably deliver sign-in emails to both addresses. Supabase's default
   sender is for testing: it only sends to the project's organization team
   addresses and is rate limited. See
   [Supabase SMTP documentation](https://supabase.com/docs/guides/auth/auth-smtp).
   Put SMTP credentials in Supabase settings, **never in GitHub**.

## 2. Create the database and approve editors

1. Open the Supabase **SQL Editor**, paste the contents of
   `supabase/setup.sql` from this repository and run it once. It creates a
   public-readable tracker, a private editor list, and a protected save
   function.
2. In the SQL Editor, run the following after replacing both example
   addresses with your real lowercase email addresses. Do not commit the
   addresses to this repository.

   ```sql
   insert into private.tracker_editors (email)
   values ('first@example.com'), ('second@example.com');
   ```

3. To change an editor later, use the SQL Editor to remove the old address
   and insert the new lowercase address. Only verified Supabase accounts whose
   addresses are in this private list may save. Other people can sign up but
   cannot write to the tracker.

## 3. Connect GitHub Pages

1. In Supabase, find your **Project URL** and **Publishable key** (or legacy
   `anon` key) in the project Connect/API settings. These are public client
   values, not the `service_role` or secret key.
2. On GitHub, open **Settings > Environments > github-pages > Environment
   variables**. Create `VITE_SUPABASE_URL` with the Project URL and
   `VITE_SUPABASE_ANON_KEY` with the publishable or legacy anon key.
3. Run **Actions > Deploy tracker > Run workflow** on `main`. The values are
   compiled into the public app; never put a service-role key there.

## 4. Import the current project

1. Open the deployed app, choose **Sign in to edit**, and enter an approved
   email address. Open the sign-in link on the same device.
2. The app initially displays the current GitHub copy. Choose **Import it
   into shared storage**. This creates the shared record once; a concurrent
   import cannot overwrite it.
3. Have your wife repeat the email sign-in on her device. Subsequent edits
   save to Supabase, not to the GitHub JSON file. Export JSON backups
   periodically. If an edit conflicts with another device, reload before
   trying again.

If you created a GitHub personal access token for the previous version, revoke
it in GitHub **Settings > Developer settings > Personal access tokens**. The
new app removes its old stored token from the browser, but cannot revoke it.

If sign-in fails, check SMTP delivery, the redirect URL, and the private
editor list. If the deployed app says setup is required, check both GitHub
environment variables and rerun the deployment.
