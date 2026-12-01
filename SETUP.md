# Setup

## 1. Publish publicly

1. Open **Settings > Pages** for this repository.
2. Under **Build and deployment**, choose **GitHub Actions**.
3. Push to `main`; the Deploy tracker workflow publishes the app.

The tracker data file is public. Do not put card numbers, shipping addresses, receipt images, or order numbers in it.

## 2. Allow exactly the two editors

1. Open **Settings > Environments > github-pages > Environment variables**.
2. Create `VITE_EDITOR_LOGINS` with the lowercase GitHub usernames, separated by commas, for example `perfarny,wifeusername`.
3. Re-run the Deploy tracker workflow.

Public visitors and signed-out users can load the app and data, but cannot change it. A token is only able to save if its GitHub user is listed above and the token has repository write access.

## 3. Create editor tokens

Each editor performs these steps:

1. Open GitHub **Settings > Developer settings > Personal access tokens > Fine-grained tokens**.
2. Choose **Generate new token**, select this repository, and grant **Contents: Read and write**.
3. Set an expiry and save the token.
4. Open the deployed app, choose **Connect to edit**, and paste the token.

Do not share or commit tokens. The app stores the token only in that browser's local storage.

## 4. Import the project data

The repository already contains `bathroom-remodel-tracker-old/data/tracker-data.json`. On the deployed app:

1. Connect an approved editor account.
2. Open **Backup**.
3. Open `bathroom-remodel-tracker-old/data/tracker-data.json`, copy its contents, and paste it into **Restore**.
4. Confirm the replacement.

Every save updates the JSON file through the GitHub API and verifies the previous file SHA to reduce conflicting overwrites.
