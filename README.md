# Julz Scents and Skin Oasis

This is the standalone Next.js and Node.js edition for your own hosting account. It uses Supabase Auth for the owner, Postgres for the catalogue and customer reviews, and a private Storage bucket for uploads. There is no ChatGPT sign-in or dashboard link on the storefront. Bookmark /admin/ on the new host. New reviews publish as soon as they are submitted. The owner can turn that off, and can hide any review.

The original site remains separate. Its authorised Sites account is needed for the one-time export. The original store is still accepting changes until you choose Pause changes.

## 1. Prepare an empty destination

1. Install Node.js 24 and Git. Open a terminal in the extracted julz-vercel directory, where package.json is located. Commands below use macOS or Linux.
2. Create a fresh project at [Supabase](https://supabase.com/dashboard). Keep the database password in a password manager. The app does not use it. Leave the Data API enabled for the public schema.
3. Open SQL Editor, create a new query, paste **all** of supabase/setup.sql and run it. This creates julz_store and julz_reviews with row-level security, a private julz-media bucket and an import function restricted to the server. Use a dedicated project without existing public Storage policies.
4. In Authentication, enable the Email provider. Under Users, choose Add user and Create new user. Use the business owner's verified email and a strong password. Have the owner set it privately. Confirm the address after verifying ownership. Copy the user's UID from the user record. Turn off **Allow new users to sign up** in Authentication settings. Customers submit reviews without accounts.
5. Under project API Keys, copy a new publishable key and a new secret key. Copy the project URL from Connect. This build uses the standard project URL and modern key names.

~~~sh
node -v
npm ci
npm test
cp .env.example .env.local
~~~

Open .env.local in your editor. Use the five names unchanged.

| Variable | Value |
| --- | --- |
| SUPABASE_URL | https://YOUR-PROJECT-REF.supabase.co |
| SUPABASE_PUBLISHABLE_KEY | The key starting with sb_publishable_ |
| SUPABASE_SECRET_KEY | The key starting with sb_secret_. Keep it on the server. |
| JULZ_OWNER_ID | UUID of the confirmed user in Authentication → Users |
| JULZ_WRITES_ENABLED | false until verification succeeds |

Keep .env.local private. Never put the owner's password in it. Do not send keys in chat, expose the secret as NEXT_PUBLIC_, or add a database export to the repository. The login page uses the public config endpoint for the URL and publishable key. The API verifies the current Supabase Auth user and checks the configured UID on every admin operation.

~~~sh
npm run preflight
npm run build
~~~

Check the project hostname, owner confirmation and empty destination counts before pausing the shop. Existing environment variables take precedence over .env.local. A non-empty destination requires investigation. These scripts never reset it.

## 2. Prepare the host with editing disabled

For Vercel, create an empty private Git repository. Run the following in the project folder. Inspect the staged file list. Stop if it contains credentials or private backups. Replace the example repository URL with your own.

~~~sh
git init -b main
git add .
git diff --cached --name-only
git commit -m "Initial Julz storefront"
git remote add origin https://github.com/YOUR-ACCOUNT/julz-vercel.git
git push -u origin main
~~~

In [Vercel](https://vercel.com/new), import the private repository and select Next.js, Node.js 24.x and the directory containing package.json. Leave the output directory at the framework default. Add the five variable names and their values under Production. Mark the secret as sensitive. Keep JULZ_WRITES_ENABLED=false. Leave production credentials out of preview deployments. Use a plan that permits commercial storefronts.

Deploy to the assigned URL first. An empty destination has no catalogue until import. Keep the current public link in use. For your own Node server, provide the same runtime environment, run npm run build then npm start under a process manager and forward the original host through an HTTPS reverse proxy. No local disk is needed for application data.

For password recovery, set Supabase Authentication → URL Configuration → Site URL to the actual HTTPS origin. Add the exact https://YOUR-HOST/admin/ to Redirect URLs. Configure custom SMTP for delivery to the business owner's inbox. Open the emailed reset link on the same device and browser that requested it. Repeat the URL settings for your final domain. Direct password sign-in uses the password set when you created the account.

## 3. Transfer the current store

1. Finish any pending uploads and save all edits on the original Site. Close extra dashboard tabs. Sign in at the [original owner dashboard](https://julz-scent-and-skin-oasis.cms-dev-6400.chatgpt.site/admin/) with the existing Sites account.
2. Go to **Store details → Move to another host → Pause changes**. Customers can still browse, call and enquire. New reviews, uploads, edits and moderation pause until you explicitly resume them.
3. Wait for **Download backup** to appear, then download julz-backup.ndjson. The file contains the saved catalogue or its initial defaults, every review status and every uploaded object including unused uploads. It contains private unencrypted data. Keep two secured copies outside the project and outside public folders. Keep the source ZIP as well. It holds the static photos, both films, logos and icons.
4. Confirm the path matches your actual download. Run each command separately. Stop at the first error.

~~~sh
BACKUP="$HOME/Downloads/julz-backup.ndjson"
npm run check:backup -- "$BACKUP"
npm run migrate -- "$BACKUP"
npm run verify -- "$BACKUP"
~~~

The offline check verifies the file, all media references, checksums and asset inventory. Compare the displayed counts with the source, including unpublished products and hidden reviews. At preparation time the initial catalogue had 2 product listings, 2 categories, 3 services and 3 banners. Zero rows in the original store table means its initial catalogue was in code. Always use the fresh export for the final figures.

The importer copies uploaded media to julz-media under the original names. It reads back every byte and validates the digest. It inserts the catalogue and all review rows in one database transaction. It preserves the revision, prices, stock values, draft flags, original timestamps, duplicate keys and moderation states. Static assets stay in public/ under the same paths. Do not change them until verification is complete.

Run verify before turning on JULZ_WRITES_ENABLED. Once editing is on, every dashboard save deletes uploads the store no longer uses: replaced or removed photos and videos at once, and unsaved or unused uploads, including unused imported ones, once they are a day old. After that the bucket no longer matches the backup, so verify will report a difference.

A successful run prints VERIFIED. Running the importer again against populated tables compares the records without overwriting them. After an interrupted upload, retry the same file. Existing objects must match byte for byte. If the destination differs, use a fresh project or reconcile the differences privately. Never truncate the tables or overwrite the original backup.

## 4. Confirm and switch

- Check /, /shop/ and /admin/ on the assigned hostname. Test the owner login and sign-out. Compare the two stores, play both videos, check product photos and verify Pending, Published and Hidden counts. Check in a private window that drafts are absent and admin data requires a login.
- Keep both stores read-only until verification passes. Set JULZ_WRITES_ENABLED=true only for the new production host and redeploy. Leave the original paused. On a Node server restart the process with the new flag.
- Verify saving an unpublished product with an image and a review that publishes on submission. Turn auto-publish off and confirm the next review waits in Pending. Only publish real feedback with the customer's permission. Test password reset. Update your custom domain or links after checks pass. The chatgpt.site URL remains with Sites. A visitor's bag and wishlist are local to the old browser origin. The shop processes enquiries and has no order, payment or customer-password database to transfer.
- If moving a custom domain, copy the exact DNS values Vercel displays for that domain, preserve unrelated email records and verify HTTPS. Bookmarks for the owner should point to the new /admin/ URL. Keep the previous installation and backup until the owner has accepted the transfer.
- Before the new store has accepted any edits or reviews, rollback is simple. Keep writes disabled on the new host, return traffic to the original site and use Resume changes there. After new writes, stop writes on both sites, back up Supabase database and Storage independently, and reconcile changes before switching. The sites never sync automatically.

## Reference

- [Supabase password login](https://supabase.com/docs/guides/auth/passwords) and [email delivery](https://supabase.com/docs/guides/auth/auth-smtp)
- [Supabase key types](https://supabase.com/docs/guides/getting-started/api-keys), [redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls) and [database backup coverage](https://supabase.com/docs/guides/platform/backups)
- [Vercel Git deployment](https://vercel.com/docs/git), [environment settings](https://vercel.com/docs/environment-variables/managing-environment-variables), [function limits](https://vercel.com/docs/functions/limitations) and [commercial use](https://vercel.com/legal/terms)

The supplied tests use local fixtures. They cannot establish that your live credentials, mail delivery, storage policies, DNS or project limits are correct. Verify those in your accounts. The one-time importer targets a single shop. The database transaction sends its catalogue and all reviews in a single RPC request. If the dataset later grows beyond the service request limits, stop before cutover and arrange a staged import.
