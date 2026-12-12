# Peggy Daly: website

A plain static site (HTML, CSS and a little JavaScript). No build step, no CMS. Everything you will normally change is in **one file: `content.json`**, plus photos in the `images/` folder.

## The paintings spreadsheet (where you edit paintings)

All painting details (title, size, framed size, price, status, descriptions) live in a Google Sheet, **not** in this folder. The year a painting was made stays in the sheet only: Peggy doesn't want it shown, so it is never copied to the site. Once an hour a GitHub job copies the sheet into `content.json`, and GitHub Pages republishes the site. Don't edit the `"artworks"` list in `content.json` by hand: the next sync overwrites it.

- **Paintings** tab: one row per painting, in the order shown on the site, plus your costs and sales columns. Edit here. Never published.
- **Website (publish this tab)**: filled in automatically by one formula from the Paintings tab, with only the public columns (no costs, commission or profit). Price is RP 2, or RP 1 if RP 2 is empty. This is the only tab published to the web as CSV. Don't type in it.
- **Private** tab: buyers, locations, notes. Never published.
- **Print link** (optional): the painting's own print listing, e.g. its Etsy page. Prints are never sold on this site, only linked to.
- **Status**: `available`, `sold` or `not for sale`. Sold paintings still offer prints.
- **Size** is the painting itself; **Framed size** is the outside of the frame (blank if unframed).
- If a row has a mistake (no title, no image for the ID, unknown status), nothing changes on the site and GitHub emails you the list of problems.

### Adding a painting

1. Make the web copy of the scan (see "Preparing images"), named after the painting's ID, e.g. `images/torc-waterfall.jpg`. In-situ photos too, e.g. `images/torc-waterfall-insitu-01.jpg`.
2. Upload the new image files to the repository on GitHub (Add file > Upload files).
3. Add a row to the sheet with that ID. It goes live at the next hourly sync.

### Setting up the sync (once)

1. Google Sheets: File > Share > Publish to web > choose the **Website (publish this tab)** tab and **Comma-separated values (.csv)** > Publish. Copy the link.
2. GitHub repo: Settings > Secrets and variables > Actions > Variables > New variable: name `SHEET_CSV_URL`, value the link.
3. Actions tab > "Sync paintings from sheet" > Run workflow, to sync straight away.

To sync by hand instead: `python3 tools/sheet-to-json.py "<the CSV link>"`.

## Preparing images

Use the full-quality scan from the scanning shop (not their low-res social media version) and your in-situ photos, and let the script make the web copies:

1. Put the full-size files in the `originals/` folder. Name them how you want them on the site, e.g. `torc-waterfall.tif`, `torc-waterfall-room.jpg`.
2. From this folder, run `python3 tools/make-web-images.py` (first time only: `python3 -m pip install Pillow`).
3. The web copies appear in `images/` as `.jpg`, with two smaller copies of each in `images/sizes/`. Phones and tablets load the smaller ones, so upload `images/sizes/` too. (If they are missing the site still works, just slower on phones.)

Each copy is 2000 px on its longest side: crisp on any screen, including phones and big monitors, but too small to make a decent print at any real size. It is converted to standard web colour (sRGB), tagged with Peggy as artist and copyright holder, and stripped of other hidden data, including the GPS location phones add to photos. Use `--size 1600` if you want copies smaller still.

`originals/` is listed in `.gitignore`, so the full scans are never uploaded to GitHub. Keep a backup of them somewhere else. iPhone HEIC photos need converting to JPEG first (set the camera to "Most Compatible", or export as JPEG).

## Marking a painting sold, or removing one

Change its Status in the sheet to `sold`, or delete its row.

## Changing print prices

Edit the `"prints"` list in `content.json`. These prices apply to every painting.

## Print photos

Photos of framed or mounted prints for the Prints page go in the `"printPhotos"` list in `content.json`, each as `{ "src": "images/....jpg", "alt": "..." }`.

## Email and Instagram

- `printShop`: your print shop's address (e.g. the Etsy shop). Used for any painting with no Print link of its own. While both are empty, the buttons say "Order a print" and go to the contact form.

At the top of `content.json`:

- `email`: the address shown on the Contact page.
- `instagram`: the handle without the @.
- `showPreviewBanner`: set to `false` once the placeholders are all replaced, to hide the yellow banner.

## Changing the About text

Edit the paragraphs in `about.html`.

## Privacy notice

`privacy.html` explains what the contact form collects and why (GDPR). It is linked from the footer and the contact form, and fills in the email from `content.json`. Update it if you add anything that collects data or tracks visitors (a newsletter, analytics, a shop), or if enquiries are kept differently. It is a plain-English notice, not legal advice.

## Checking your edit

A broken comma or quote in `content.json` makes the gallery go blank. If that happens, paste the file into jsonlint.com and it will point to the line. To preview on your own computer, run `python3 -m http.server` in this folder and open http://localhost:8000 (opening the files directly won't load the data).

## Contact form

The form is our own, free, and runs in your Google account: a small Google Apps Script attached to the paintings sheet (`tools/contact-form.gs`). Each message is emailed to Peggy (press Reply to answer the visitor) and saved in an **Enquiries** tab of the sheet. Enquiries older than 12 months are deleted automatically each month, as the privacy notice says. A hidden spam-trap field catches most bots, and past 20 messages an hour it stops emailing (they are still saved).

One-time setup (about 10 minutes):

1. Open the paintings sheet → **Extensions → Apps Script**. Delete anything in the editor, paste in the whole of `tools/contact-form.gs`, and change `SEND_TO` to the email address enquiries should go to. Save.
2. Choose `setUp` in the function menu at the top and press **Run**. Google asks for permission (sheet + send email): allow it. You'll get a test email, and an Enquiries tab appears.
3. **Deploy → New deployment** → type **Web app**. Execute as: **Me**. Who has access: **Anyone**. Deploy, and copy the **Web app URL** (it starts `https://script.google.com/macros/s/`).
4. Paste that URL into `content.json` as `"formEndpoint"` and commit. Until it's filled in, the form shows a note asking people to email instead.
5. Send a test message from the live Contact page.

If you edit the script later, use **Deploy → Manage deployments → Edit → New version**, so the URL stays the same. Never publish the Enquiries tab.

Gmail accounts can send about 100 emails a day from a script, far more than this form will need.

## Hosting

Free, on GitHub Pages. There is no build step: GitHub publishes the files as they are.

- First-time setup: create a **public** repository (Pages is free for public ones; the site is public anyway, and `originals/` is never uploaded), add these files, then **Settings → Pages → Deploy from a branch → main, / (root)**. The site appears at `https://<your-username>.github.io/<repo>/` within a minute or two.
- In the repository, **Settings → Secrets and variables → Actions → Variables**, add `SHEET_CSV_URL` (the published CSV link of the sheet's Website tab). The hourly copy from the sheet then runs on its own, free.
- To update by hand, edit files on github.com and commit; the site updates within a couple of minutes.
- Custom domain (peggydalyartist.ie, once the .ie validation clears; not before, or the github.io address will redirect to a domain that doesn't work yet): **Settings → Pages → Custom domain**, then add the DNS records GitHub shows at your registrar, and tick **Enforce HTTPS**.

