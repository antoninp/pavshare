# Pavshare

*Everyone gets their slice.*

Splits a shared house's utility bills room by room, works out what everyone
owes, and keeps track of who has paid. One bill can be shared by more than one
house, a room is only charged for the days someone lived there, and whoever
collects the money sees at a glance who still owes.

It runs entirely on free services: a static web page plus Firebase's free
tier. There is no server to pay for, no API key and no subscription, and a
household sits far inside the free daily allowance with no credit card.

---

## How a bill is split

A **bill** holds one supplier's invoice and as many **charges** as it has
lines. Each charge carries its own rule: which houses share it, and how it
divides between their rooms. So a household like this one needs no special
handling:

| What arrives | Charges on it | Who pays |
|---|---|---|
| **Power bill** | Electricity | The rooms of the main house |
| | Internet | The main house **and** the flat |
| **Water bill** | Water | The main house **and** the flat |
| **The flat's own power bill** | Electricity | The flat, paid straight to the supplier: recorded, not collected |

- Every charge is split by **weight**: people per room by default, equally
  per room, or weights you set yourself.
- Money is kept in whole cents and shared out by largest remainder, so the
  shares **always add back up to the bill exactly**. When rooms tie for a
  spare cent, which one takes it changes from bill to bill.
- Rooms have **moved-in** and **moved-out** dates, and a room is only charged
  for the days of a bill it was lived in. Adding a room never changes an
  older bill.

All of this is covered by tests: `npm test`.

---

## Try it

**<https://antoninp.github.io/pavshare/>** opens a made-up household in your
browser only, with one-click sign-in as the admin, a manager or any room.
Nothing in it is real, and nothing leaves the browser: add a bill, record a
payment, and Settings → Reset demo data starts it again.

The same demo runs from a copy of the code:

```bash
npm install
npm run dev:demo
```

---

## Run your household's own copy

About an hour, once. At the end your household has its own address,
`https://<your-project>.web.app`, its own free database, and a private
repository on GitHub that publishes the app whenever you merge to it and
offers you each new version of Pavshare as a pull request.

You need a GitHub account, a Google account, [Git](https://git-scm.com),
[Node 26](https://nodejs.org) and the [GitHub CLI](https://cli.github.com),
signed in with `gh auth login`.

```text
your-repository/            private, yours
  app/                      Pavshare, pinned to one version
  household/
    firebase.config.json    which Firebase project is yours
    public/                 your name and pictures, laid over the app's
  .github/                  publishing, checks, new versions, backups
```

### 1. Try the demo

As above. If it suits your household, carry on.

### 2. Create the free database

1. **Create a Firebase project** at <https://console.firebase.google.com> on
   the free **Spark** plan: no card, no expiry. Analytics is optional.
2. **Turn on email sign-in.** Build → Authentication → Get started →
   Email/Password → enable → Save.
3. **Create the database.** Build → Firestore Database → Create database →
   **Start in production mode** → pick a location near you. It refuses every
   read and write until step 4 publishes the app's rules.
4. **Add a web app.** On **Project Overview**, click the **`</>`** (Web) icon,
   give it any nickname, and leave Firebase Hosting unticked. Keep the
   `firebaseConfig` values it shows for the next step.

### 3. Make your household's repository

On GitHub, create a new **private** repository with nothing in it (no README,
no licence). Then:

```bash
git clone https://github.com/<you>/<your-repository>.git
cd <your-repository>
git submodule add https://github.com/antoninp/pavshare.git app
cp -r app/starter/. .
```

That copies in the [`starter/`](./starter) folder. Make it yours:

- **`household/firebase.config.json`**: replace the values with the ones from
  step 2.4. They are safe to commit: Firebase web settings are public by
  design, and the rules protect the data.
- **`household/public/site.webmanifest`**: `name` titles the browser tab;
  `short_name` goes under the icon on a phone and on the sign-in screen.
- **Your own pictures**, if you like: put them in `household/public/` under
  the app's own names, the ones in [`public/`](./public): `login-picture.jpg`
  for the sign-in screen, `icon-192.png`, `icon-512.png`,
  `icon-maskable-512.png`, `apple-touch-icon.png` and the `favicon` files.
  Anything you leave out comes from the app, `privacy.html` included.

To look at it on your computer first:

```bash
cd app
npm ci
PAVSHARE_SITE=../household npm run dev
```

In PowerShell: `$env:PAVSHARE_SITE = '../household'; npm run dev`. This is
your real database, so anything you do there is real.

Then save it to GitHub, from the repository's top folder:

```bash
git add .gitmodules app household .github
git commit -m "Set up our household's Pavshare"
git push
```

Every push to `main` runs **Deploy**, which tests and builds the app with your
files. It publishes nothing until the next step.

### 4. Publish it from GitHub

1. **A key that can publish.** In the [Google Cloud
   console](https://console.cloud.google.com), choose your Firebase project at
   the top, then **IAM & Admin → Service Accounts → Create service account**.
   Any name, such as `github-deploy`, with the roles **Firebase Hosting
   Admin**, **Firebase Rules Admin**, **Service Usage Consumer** and **API
   Keys Viewer**.
2. **Store it on GitHub.** Open the account, **Keys → Add key → Create new key
   → JSON**, then from your repository's folder store it and delete the file:
   `gh secret set FIREBASE_SERVICE_ACCOUNT < key.json`
   (in PowerShell: `Get-Content -Raw key.json | gh secret set FIREBASE_SERVICE_ACCOUNT`).
3. **Publish.** On GitHub, **Actions → Deploy → Run workflow**. It publishes
   the security rules first and the app only once they are in place. When it
   is done, your app is at `https://<your-project>.web.app`.

> **Hosting, not App Hosting.** The Firebase console lists both. *App Hosting*
> asks for the paid Blaze plan; this app does not need it. Plain **Hosting**
> is free on the Spark plan.

### 5. Sign up first, then add your housemates

Open your address and sign up. **The first account becomes the admin**, so
create yours before telling anyone else. Under **Settings → Houses**, name
your house (and add a second if a flat or a house next door shares bills);
under **People → Rooms**, add the rooms.

Then invite everyone: open a room under **People → Rooms** and make its
invite link, which works for a week. Whoever signs up with it goes straight
into that room. Anyone who signs up without one appears under **People**,
where you put them in a room; until then they can sign in but see nothing.

To remove someone for good, delete their row under People *and* their login in
the Firebase console under Authentication → Users.

### 6. Get new versions

Each week, Dependabot checks for a new version of Pavshare and, when there is
one, opens a pull request in your repository moving `app/` to it. Its checks
test and build that version with your files. **Merging it publishes it**;
leaving it open changes nothing.

To try a new version first, with your own data:

```bash
gh pr checkout <number>
git submodule update
cd app && npm ci && PAVSHARE_SITE=../household npm run dev
```

If a release goes wrong anyway: Firebase console → Hosting → release history →
Roll back.

### 7. Nightly backups (optional)

Your repository already has the backup workflow. [Backups](#backups) says what
it saves and how to turn it on.

---

## Who can do what

| | Housemate | Manager | Admin |
|---|---|---|---|
| See their own share, record a payment | ✓ | ✓ | ✓ |
| Add bills, collect payments, record paying the landlord | | ✓ | ✓ |
| Say a payment never arrived | | ✓ | ✓ |
| Change a bill, delete bills or payments, edit settings | | admin mode | ✓ |
| Rooms, who lives in which, making someone a manager | | admin mode | ✓ |
| Making someone an admin, deleting a room or a login | | | ✓ |

A **manager** runs the bills day to day and collects the money. The riskier
things wait behind **admin mode** (the padlock at the top), which asks before
opening and shuts again on sign-out or reload, so a bill never changes by
accident.

There can be **more than one manager**: one collecting the shared bills,
another collecting the flat's own. Each bill names who collects it, and
housemates see who to pay with that person's own payment details. Whoever
collects a bill never owes on it themselves: their share is already in their
account.

Roles are enforced by [`firestore.rules`](./firestore.rules), not by the app:
admin mode guards against slips, it is not the security boundary.

---

## Using it

**As a manager:**

1. **Bills → Add a bill.** Choose the PDF or a screenshot. It is read on your
   own device, and the name, dates, due date and charges are filled in for you
   to check. Mercury and Watercare bills and water statements are read in
   full; any other bill gets whatever can be found on it. **No file? Enter it
   by hand** starts an empty one.
2. The invoice stays with the bill, so anyone in the house can check the
   charges against it.
3. Check **the split**, then publish it to the house. **Tell the house** sends
   a ready-written message to the group chat.
4. **Collect** lists the rooms still to pay, then the ones that have paid,
   each with the screenshot from their bank. If money never arrived, press
   **Not received…** under the screenshot; only then does that housemate hear
   about it.
5. Once you have paid the whole bill on to the landlord, press **I've paid
   it** and add your bank's screenshot. Housemates see the bill was paid on.

**As a housemate:** **My share** lists every bill still waiting on you, with
the arithmetic behind your share. **I've paid this** takes the screenshot from
your bank app and reads the amount, date and reference off it, on your phone
(tested with ANZ, ASB, BNZ and Kiwibank screenshots).
A payment counts the moment you record it. If it fits another of your bills
better, or several at once, the app says so before you save; if one still ends
up on the wrong bill, it offers to swap, move or split it, and shows what each
bill will get first.

**Everyone** can open a bill in full, with every room's payments, and the
**Stats** tab: what one person pays a week and whether that is going up, each
month's cost, where the money goes, and every room side by side. Bills are
spread over the days they cover, so each calendar month gets its own share.

---

## Putting it online

The built app is a plain static site, hosted free on **Firebase Hosting** in
the same project as the database. [Run your household's own
copy](#run-your-households-own-copy) is the way to publish it and keep it up
to date. A few things hold however you publish it:

- `PAVSHARE_SITE` names the folder with your settings and pictures; the dev
  server, the build and the backup and restore scripts all read it. Without
  it they use this repository's own [`firebase.config.json`](./firebase.config.json),
  Pavshare's example project.
- **From your computer** instead of GitHub: `npx firebase-tools login` once,
  then in `app/`, `PAVSHARE_SITE=../household npm run build` and
  `npx firebase-tools deploy --only firestore:rules,hosting --project <your-project>`.
- **Your own domain:** Hosting → Add custom domain, then add it under
  Authentication → Settings → Authorised domains, or sign-in is refused.

---

## Backups

[`.github/workflows/backup.yml`](./.github/workflows/backup.yml) can copy
everything in the live app to Google Drive every night, as one zip, e.g.
`pavshare-2026-10-12.zip`:

- `files/`: the bills, receipts and payment screenshots, a folder per bill;
- `data.json`: the whole household, the same file Settings → Download a copy
  saves;
- `documents.json`: every document exactly as stored, which a restore writes
  back;
- `logins.json`: who can sign in (email and name, no passwords).

The last 30 days are kept, and the first backup of each month for good. It
runs on GitHub, so no computer has to be on, and its key can only read.
`npm run dev:sandbox` opens a backup zip as it is, in your browser only, to
look around safely.

### Setting it up (once)

Do this in your household's repository. The backup stays off until its
variable `NIGHTLY_BACKUP` is `on`
(**Settings → Secrets and variables → Actions → Variables**). Two more
variables change the defaults: `BACKUP_FOLDER` (`gdrive:Pavshare backups`)
and `TIME_ZONE`, the zone whose date names each zip (set it to yours, e.g.
`Europe/London`).

1. **A key that can only read.** Google Cloud console → **IAM & Admin →
   Service Accounts → Create service account**, with the roles **Cloud
   Datastore Viewer** and **Firebase Authentication Viewer**. **Keys → Add
   key → JSON**, then store it and delete the file:
   `gh secret set BACKUP_SERVICE_ACCOUNT < key.json`
   (in PowerShell: `Get-Content -Raw key.json | gh secret set BACKUP_SERVICE_ACCOUNT`).
2. **A Google sign-in of your own for Drive.** Enable the **Google Drive API**.
   In **Google Auth Platform**, fill in **Branding** (your site as the home
   page, and its `/privacy.html` as the privacy policy), **Audience → Publish
   app** (or the sign-in expires after a week), and **Clients → Create client
   → Desktop app**.
3. **Connect Drive.** Install [rclone](https://rclone.org/downloads/), sign it
   in with that client, allowed to see only the files it creates, and store
   the sign-in:

   ```bash
   rclone config create gdrive drive scope=drive.file client_id=<id> client_secret=<secret>
   rclone config show gdrive | gh secret set RCLONE_CONFIG
   ```

**Actions → Backup → Run workflow** takes one straight away.

### Restoring

In `app/`, with `PAVSHARE_SITE=../household` set as in step 3:

```bash
npm run restore -- path/to/pavshare-2026-10-12.zip           # shows what would change
npm run restore -- path/to/pavshare-2026-10-12.zip --apply   # changes it
```

This uses your own Firebase login (`npx firebase-tools login`), and undoes
everything done since that backup, so download a copy first. Run on the newest
backup without `--apply`, it should find next to nothing to change: a quick
check that the backups are sound. If the logins themselves were lost, unzip the
backup and run `npx firebase-tools auth:import logins.json`; passwords are not
kept, so everyone then uses "Forgot password" once.

---

## Under the hood

```
src/
  domain/      types, the calculation engine, money maths: pure, no framework
  import/      reading bills and bank receipts: pdf.js for PDFs, Tesseract for screenshots
  storage/     one backend interface, with demo, sandbox and Firebase behind it
  ui/          React screens
firestore.rules   who may read and write what: the actual security boundary
```

- **No AI service.** Bills and bank screenshots are read by pattern matching,
  in the browser. The text recogniser's files are served by the app itself, so
  reading a screenshot reaches no one else's servers. Each supplier the app
  reads in full has a reader of its own in `src/import/bills/`; any other bill
  falls back to listing the amounts it finds, for you to pick. To read
  another supplier's bills, add a reader there and list it in
  `bills/index.ts`.
- **The original files are kept.** Bills and screenshots live in Firestore,
  split into chunks, because Cloud Storage needs the paid plan: up to 10 MB a
  file, well inside the free 1 GiB.
- **The backend is swappable.** The screens only know
  `src/storage/backend.ts`, so moving off Firebase means writing one file.
- **Your data is yours.** Settings → Download a copy, whenever.

```bash
npm test             # the calculation engine and the readers
npm run typecheck
npm run build
npm run test:browser # the demo, driven at phone and desktop size
```

---

## If something looks wrong

**A charge says "no room to pay it".** Nobody is in scope: check which houses
share it, and that their rooms have people and days.

**The split is not what you expected.** Check the charge's split (per person
or per room), the houses sharing it, and each room's people under People.

**Someone cannot see their bill.** The bill is still a draft, or their login
is not linked to a room under People.

**A manager cannot change a bill or find Settings.** Those wait behind
**admin mode**, the padlock at the top.

**Sign-in fails on your own domain.** Add the domain under Firebase →
Authentication → Settings → Authorised domains.

**You found a security problem.** Report it privately, as
[`SECURITY.md`](./SECURITY.md) says, not in a public issue.

## Licence

Pavshare is copyright (C) 2026 Antonin ([github.com/antoninp](https://github.com/antoninp)).

It is free software: you can redistribute it and/or modify it under the
terms of the GNU Affero General Public License as published by the Free
Software Foundation, either version 3 of the License, or (at your option)
any later version. It is distributed in the hope that it will be useful, but
WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
FITNESS FOR A PARTICULAR PURPOSE. See [LICENSE](./LICENSE) for the full text.

In short: run it, change it and share it as you like. If you run a changed
version for other people to use over a network, you must offer them its
source code under the same licence. Every login finds a **Source code** link in
their account sheet: point `SOURCE_CODE_URL` in `src/about.ts` at your own
copy and that is done.

It includes [Tabler Icons](https://github.com/tabler/tabler-icons) (MIT,
copyright (c) 2020-2024 Paweł Kuna) and the
[Bricolage Grotesque](https://github.com/ateliertriay/bricolage) font (SIL
Open Font License 1.1, see `public/fonts/OFL.txt`).
