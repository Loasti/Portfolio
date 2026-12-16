# Loasti — Portfolio

A pastel, retro-styled portfolio for showcasing games and other projects. Each project gets its own page with screenshots, a trailer, a description and links out to where people can play or explore it.

The site is plain HTML, CSS and JavaScript with **no build step**, so it deploys straight to GitHub Pages:

```
https://loasti.github.io/Portfolio/
```

Content lives in two JSON files (`content/site.json` and `content/projects.json`) that you edit in the browser through a WordPress-style admin panel at `/admin/`:

```
https://loasti.github.io/Portfolio/admin/
```

The admin panel uses [Sveltia CMS](https://sveltiacms.app/) (a modern, open-source, Git-based CMS). Sign-in uses a GitHub access token scoped to this repository, and **only someone holding a valid token with write access can edit anything**. There is nothing to deploy or host.

---

## Editing the site

### Signing in (nothing to deploy)

Sign-in uses a **fine-grained GitHub access token** limited to `Loasti/Portfolio`. You only need to do this once per browser.

1. Open <https://loasti.github.io/Portfolio/admin/> and click **Sign In Using Access Token**.
   - Do this after the latest changes are pushed and deployed.
2. The prompt includes a link to GitHub's "New fine-grained personal access token" page. It pre-fills the token name and **Contents: Read and write**. On GitHub, also set:
   - **Repository access:** Only select repositories → `Loasti/Portfolio`
   - **Expiration:** your choice (for example 90 days or a year; you'll simply create a new token when it expires)
   - (Metadata: Read-only is added automatically.)
3. Click **Generate token**, copy it, paste it into the prompt and click **Sign In**.

The token is kept in that browser's local storage, so you stay signed in on that device until you sign out or clear site data. On another browser or computer, create a separate token (or paste the same one) the same way.

- **Revoking access:** delete the token at GitHub → Settings → Developer settings → Fine-grained personal access tokens, or click sign out in the CMS. Anyone without a valid token for this repository can't read or change anything through the admin.
- **Prefer one-click "Sign in with GitHub" later?** That needs an OAuth helper (Cloudflare Worker + GitHub App) as described in the [Sveltia GitHub backend docs](https://sveltiacms.app/docs/backends/github). It's optional — the site works exactly the same either way.

### Everyday editing

Once signed in you'll see two sections:

- **Projects** — add, edit, delete and drag-to-reorder projects in `content/projects.json`.
  - **Slug** is the project's web address (`project.html?slug=your-slug`); use lowercase letters, numbers and hyphens and keep it unique.
  - **Cover image** appears on the home page card and at the top of the project page (landscape 16:10, around 1200×750, works best).
  - **Links** — the first link becomes the main button on the project page. Links open in a new tab.
  - **Trailer** — paste a YouTube or Vimeo URL; it's embedded with a privacy-friendly player. Other sites are ignored.
  - **Screenshots** — extra gallery images that visitors can click to zoom. Add a short description (alt text) for each.
  - **Description** — simple Markdown: `## Headings`, `**bold**`, `*italic*`, lists, `[links](https://…)`, `> quotes`, fenced code blocks and images. The editor's image button inserts `<figure><img …><figcaption>…</figcaption></figure>` blocks directly into the description — those render inline with a centered caption (paths like `/assets/uploads/…` resolve automatically). You can also write `![alt](assets/uploads/…)`.
  - The order in the list is the order on the site. "Featured" adds a ★ badge.
- **Site Settings** — everything else in `content/site.json`: your name, role, hero text, ticker phrases, about text, skills, contact email, social links and footer.
  - **Hero image / About image** — the graphic in the retro player window beside the intro and the profile picture beside the About text. Both start empty and show a blank pastel panel; upload an image (and an alt-text description) to fill either frame. Hero images look best around 16:10 (about 1200×750); the About picture is square (about 600×600). Images crop to fit automatically, and clearing the image brings the blank panel back.

Click **Save**, and the CMS commits the change to `main`. GitHub Pages redeploys automatically — refresh the live site after about a minute. Uploaded images are converted to WebP, resized to at most 2000px, saved under `assets/uploads/` and referenced automatically. Image uploads are limited to 5 MB each.

> **Note:** Sveltia's in-editor preview is turned off because this site doesn't use a framework preview. Save, wait for the deploy, and check the live page.

### How the access control works

- `/admin/` is a public static page — anyone can load the login screen, but **nothing can be read or changed without a valid GitHub token**.
- The token is a fine-grained GitHub personal access token scoped to **only `Loasti/Portfolio`** with **Contents: Read and write**. GitHub rejects it for every other repository and for any account that doesn't have write access to this one. There are no secrets stored in this repository.
- If you give someone else a token, they can edit — so only create tokens for yourself, set an expiration you're comfortable with, and revoke a token on GitHub if a device is lost or shared. On a shared computer, sign out of the CMS when you're done (or use a private window).
- The Sveltia CMS script is pinned to an exact version and protected with a subresource integrity hash in `admin/index.html`. Only token sign-in is enabled in `admin/config.yml` (`auth_methods: [token]`), so the admin never talks to a third-party OAuth service.
- The public pages send a strict Content Security Policy, build all DOM from untrusted text safely, sanitise Markdown links and only embed YouTube/Vimeo players.
- `robots.txt` asks search engines to skip `/admin/`, but that is only a courtesy — the real protection is the token check on every GitHub API request.

If you ever want to lock everything down completely, remove the `admin/` folder from the repo and edit the JSON files directly.

---

## Previewing locally

The site loads its content with `fetch`, so it needs a local web server — double-clicking `index.html` won't work.

- **VS Code:** install the recommended **Live Server** extension and click **Go Live**.
- **Any other static server:** serve the repository root and open `http://localhost:<port>/`.

With Live Server the site works at the root (`http://localhost:5500/`), which is fine — all links and content paths are relative.

To preview the admin locally, Sveltia has a local-repository mode, but for this project it's usually easiest to edit on the deployed site or edit `content/*.json` directly.

## Publishing

This repository's GitHub Pages setting deploys **from the `main` branch** (Settings → Pages → Source → Deploy from a branch → `main` / `/ (root)`), so every push to `main` publishes the whole repository automatically — there is no custom workflow to maintain. The empty `.nojekyll` file tells Pages to serve the files as-is without running Jekyll. Keep the repository **public** on the free GitHub plan.

If you ever switch Settings → Pages → Source to **GitHub Actions** instead, you would need to add a Pages deploy workflow back; branch deployment works with no extra setup.

If you rename the repository or add a custom domain, update:

- `admin/config.yml` → `repo`, `site_url`, `display_url`
- `404.html` → the `<base href="/Portfolio/">` element
- `robots.txt` → the `Disallow` path (optional)

## Project structure

```
index.html               Home page: hero, work grid with filters, about, contact
project.html             Project page: project.html?slug=<slug>
404.html                 Friendly "page not found" page (redirects home)
favicon.svg              Pixel sparkle icon
robots.txt               Asks crawlers to skip /admin/
content/
  site.json              General site text (edited via Site Settings)
  projects.json          The projects list (edited via Projects)
admin/
  index.html             Sveltia CMS shell (loads the pinned script from unpkg)
  config.yml             CMS configuration: collections, fields, media folder
assets/
  css/styles.css         All styling; palette lives in the CSS variables at the top
  js/app.js              Loads content, renders pages, Markdown, filters, lightbox
  img/                   Pastel pixel-art covers and screenshots for the samples
  uploads/               Images uploaded through the admin panel land here
ReferenceImages/         Your original reference art (untouched)
.agents/skills/          Coding-agent notes from the original template (kept)
.nojekyll                Tells GitHub Pages to serve the files without Jekyll
```

## Changing the look

- **Colours and fonts:** edit the CSS variables at the top of `assets/css/styles.css` (`--paper`, `--ink`, `--lavender`, `--mint`, `--peach`, `--butter`, `--rose`, `--sky`).
- **Background texture:** the site uses a retro pixel-grid background — faint graph-paper lines with sparse pastel pixel dots (lavender, rose, mint, peach). It's defined in the `body` background rules near the top of `assets/css/styles.css`; adjust the line/dot colours or opacities there to change its intensity.
- **Sample artwork:** the covers and screenshots in `assets/img/` are SVGs made for the sample projects — replace them with your own uploads via the CMS. The hero and About graphics start blank; upload your own under **Site Settings**.
- **Vertical scroll parallax:** foreground pieces slide only **up and down** as you scroll — no rotation, tilt, zoom, warping or sideways motion, and no mouse-tilt effect. Each element shifts vertically a little faster than the page as it passes (strongest around the middle of its pass, back to normal off-screen): project cards up to ~15px with their cover image sliding up to 8px independently inside the frame; the hero player window ~26px (with an uploaded hero image sliding inside it, and the pastel decorations keeping their own drift); the About profile card ~22px; the Reach out contact card ~26px; toolbox chips and social link tiles ~10px; filter pills ~8px; project tag chips ~5px; profile/detail rows ~4px. The avatar inside the profile card moves with the card as one piece. The movement is boosted through the middle of the screen (`PARALLAX_MID_BOOST = 0.3` in `assets/js/app.js` gives about 1.9× the speed through the centre and up to ~1.6× the displacement mid-screen) while the limits at the screen edges stay the same. Everything is skipped automatically for visitors with `prefers-reduced-motion` enabled (and when JavaScript is unavailable). Tune the distances in `initDepth()` / `PARALLAX_MID_BOOST` in `assets/js/app.js` and the `--shift-y` / `--hero-shift` rules in `assets/css/styles.css`.
- **Sample content:** everything in `content/*.json` is placeholder text (including the `example.com` links, the `hello@example.com` email and the sample trailer) — swap it for your real work.

## The sample projects

The four starter entries (Starlight Tactics, Pixel Garden, Lo-Fi Radio, Comet Courier) exist to show off the layout: games and projects, featured badges, links, Markdown descriptions, a YouTube trailer and screenshot galleries. Delete or edit them in the admin panel.

## Skills for your coding agent

The `.agents/skills` folder still holds the two skills from the original template:

- `p5-phone` explains how p5-phone reaches the phone's sensors and asks for permissions.
- `p5js-2x` keeps the agent writing p5.js 2.x code, not the older 1.x code most models learned from.

They come from the [p5-phone repository](https://github.com/npuckett/p5-phone). They're not needed by this site, and you can delete them if you no longer want them.
