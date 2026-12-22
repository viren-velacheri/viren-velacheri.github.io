# Viren Velacheri — Personal Portfolio

A responsive portfolio with a GitHub Pages frontend and a small publishing/contact backend. Its atmospheric blue-and-amber light field, floating navigation, and spacious image-led sections take visual cues from [Microsoft AI](https://microsoft.ai/). The artwork and animation are original, and the portfolio’s existing photos, logos, projects, research, writing, and one-page resume are preserved.

The browser-local terminal and saved light/dark controls remain available. The terminal sits below the main content so the immersive opening stays focused.

The project explorer searches all projects by name, topic, and technology, with focus filters and shareable filtered views. Project dialogs add larger images, structured case studies, and source links. The career timeline combines research and industry roles, and writing has topic filters, search, and related reading. Gentle scroll transitions respect reduced motion and the global pause control. Original content and links remain available without JavaScript.

Recent public GitHub repositories update automatically. The contact form submits directly to FormSubmit for Gmail delivery, including its spam check. A Cloudflare Worker and D1 support tagged note publishing. The original essay remains a standalone page.

## Preview locally

From this directory, run:

```sh
python3 -m http.server 3000
```

Open `http://localhost:3000`. The frontend needs no build step or package installation. When the backend is unavailable, the original email links and essay remain available.

## Publish notes

Open [the portfolio editor](https://viren-velacheri-portfolio.vvelache.chatgpt.site/admin/) and sign in with the Site owner's ChatGPT account. Create a note, add up to eight topic tags, save a draft, or publish it. Published notes appear automatically in the Writing section and receive their own reading page. Drafts remain private. Related reading uses shared tags and excludes the current piece.

The editor checks ownership on every private API request. The configured `OWNER_EMAIL` is stored as a hosted secret, never in this repository. FormSubmit handles contact delivery, recipient verification, and spam protection; the form also uses native field validation and a honeypot. No API tokens are required in browser code.

The backend is public so visitors to GitHub Pages can load published notes. Editing and drafts require owner authorization. Contact delivery works independently of that backend.

## Email delivery

The fixed recipient is `viren.velacheri@gmail.com`. The browser submits the form directly to FormSubmit's standard form endpoint. Its reCAPTCHA remains enabled; after the spam check, the provider returns the visitor to `contact/thanks/`. New contact submissions never pass through the portfolio backend and are not saved as website inbox messages. Replies use the visitor's email address. Existing direct email and Gmail links remain available.

FormSubmit requires the recipient to activate its verification email once. The provider handles verification and delivery confirmation; the portfolio does not announce success before handing the form over. There is no backend verification switch or email relay. The old contact API returns a helpful retirement message for cached clients, and the website inbox interface is removed. Previously applied migrations stay immutable. FormSubmit has its own [submission retention policy](https://formsubmit.co/help).

Run `node --test backend/test.mjs` with Node.js 24 or newer to check the publishing API against an in-memory SQLite database. Tests prohibit outbound email requests and cover retired contact handling, no website message copies, tagged publishing, owner access, and origin rules without sending messages or modifying hosted data.

## Edit or deploy

- `index.html` contains all portfolio content and metadata.
- `writing/ai-accountability/index.html` is the essay page linked from the Writing section. To add another essay, copy that folder, replace the content, and add an entry to the Writing section in `index.html`.
- `assets/css/style.css` provides the base reading layout, and `assets/css/interactive.css` supplies theme and terminal controls. `assets/css/microsoft.css` defines the atmospheric hero, floating navigation, and shared palette. `assets/css/showcase.css` lays out the homepage’s image-led sections.
- `assets/js/main.js` provides the mobile menu, active-section navigation, and email-copy controls. Content, image links, and navigation remain available without JavaScript.
- `assets/js/projects.js` enhances the existing project grid with search, focus filters, a result count, and an empty state. Search and filters work together, include earlier projects, support browser Back/Forward, and preserve their state in the URL. `assets/css/explore.css` styles the controls in both themes.
- `assets/js/case-studies.js` adds accessible project dialogs and shareable project URLs. The original card images and source links are retained.
- `assets/js/timeline.js` reads the existing role content into a chronological timeline, with focus filters and a detailed-view switch. The original research and experience articles are the content source.
- `assets/js/writing.js` supplies writing search, topic filters, and related reading. `notes.js` refreshes the writing collection after published notes load; `editor.js` edits tags alongside note content.
- `assets/js/reveal.js` adds optional scroll transitions. `motion.js` emits `portfolio:motionchange` so the global pause control also immediately reveals pending content.
- `assets/js/github.js` loads recent public repositories from GitHub near the section's viewport, validates links, caches a snapshot for 30 minutes, and retains selected project links when GitHub is unavailable.
- `assets/js/backend.js` defines the publishing API origin. `contact.js` validates the email form before its normal browser submission; `notes.js` adds published notes to Writing. `admin/` and `assets/js/editor.js` provide the owner editor.
- `backend/worker.mjs` implements the API and note pages. `backend/drizzle/` contains ordered schema migrations; keep applied migrations unchanged. `node backend/build.mjs` creates the dependency-free Worker under ignored `backend-dist/`, with text assets embedded and binary assets served from the pinned GitHub source commit. The Sites source manifest declares the `DB` binding and omits static hosting for this Worker build.
- `assets/js/theme.js` applies system, light, or dark mode before styles paint and remembers the selection. It runs on both the portfolio and essay pages.
- `assets/js/motion.js` renders an original atmospheric light field on the homepage and keeps the folded-plane artwork on essay pages. The pause control persists its setting, respects reduced motion, and suspends animation when hidden or offscreen.
- `assets/js/terminal.js` provides the homepage terminal. It reads portfolio content directly from the page and uses a fixed list of local commands. Type `help` for commands, use Up/Down for history, Tab for completion, or Ctrl/Command+K to focus it. It does not execute shell commands or call an AI service.
- `assets/img/` contains the retained project photography, headshot, company logos, and skill icons. `assets/img/illustrations/folded-lines.svg` is the essay’s decorative margin illustration. `assets/img/editorial/` contains the original abstract research and writing covers.
- `assets/resume/Viren_Velacheri_Resume.pdf` is linked from navigation and experience.
- Fonts are served locally from `assets/fonts/`; the included SIL Open Font License files cover DM Sans, Newsreader, and the retained Source Serif 4 files.

Publish these files to the repository’s GitHub Pages source branch as usual. Existing Google Tag Manager, analytics, and search verification settings have been retained. Experience, research, projects, education, and community details were reconciled with the supplied resumes. The public resume link serves the one-page PDF only. The long resume is not included in the published files. Modeling and acting appear only as past creative work.
