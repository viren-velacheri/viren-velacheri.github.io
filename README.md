# Viren Velacheri — Personal Portfolio

A responsive portfolio with a GitHub Pages frontend and a small publishing/contact backend. Its atmospheric blue-and-amber light field, floating navigation, and spacious image-led sections take visual cues from [Microsoft AI](https://microsoft.ai/). The artwork and animation are original, and the portfolio’s existing photos, logos, projects, research, writing, and one-page resume are preserved.

The browser-local terminal and saved light/dark controls remain available. The terminal sits below the main content so the immersive opening stays focused.

The project explorer searches all projects by name, topic, and technology, with focus filters and shareable filtered views. It uses the existing project content, so image links and the full collection remain available without JavaScript.

Recent public GitHub repositories update automatically. A Cloudflare Worker and D1 database provide a contact inbox and an owner-only editor for publishing notes. The original essay remains a standalone page.

## Preview locally

From this directory, run:

```sh
python3 -m http.server 3000
```

Open `http://localhost:3000`. The frontend needs no build step or package installation. When the backend is unavailable, the original email links and essay remain available.

## Publish notes and read messages

Open [the portfolio editor](https://viren-velacheri-portfolio.vvelache.chatgpt.site/admin/) and sign in with the Site owner's ChatGPT account. Create a note, save a draft, or publish it. Published notes appear automatically in the Writing section and receive their own reading page. Drafts remain private. The Inbox shows contact-form submissions; messages are stored there rather than emailed automatically. You can reply through the provided email link or delete a message.

The editor checks ownership on every private API request. The configured `OWNER_EMAIL` is stored as a hosted secret, never in this repository. Public contact submissions have server-side validation, size limits, an origin allowlist, a honeypot, and rate limiting. No API tokens are required in browser code.

The backend must allow public visitors before its form and published notes can be used from the public GitHub Pages site. The existing Sites preview stays private during review. Its editor and inbox also require owner authorization when the backend is public.

Run `node --test backend/test.mjs` with Node.js 24 or newer to check the API against an in-memory SQLite database. Tests cover publishing, owner access, message privacy, request validation, origin rules, and rate limits without sending messages or modifying hosted data.

## Edit or deploy

- `index.html` contains all portfolio content and metadata.
- `writing/ai-accountability/index.html` is the essay page linked from the Writing section. To add another essay, copy that folder, replace the content, and add an entry to the Writing section in `index.html`.
- `assets/css/style.css` provides the base reading layout, and `assets/css/interactive.css` supplies theme and terminal controls. `assets/css/microsoft.css` defines the atmospheric hero, floating navigation, and shared palette. `assets/css/showcase.css` lays out the homepage’s image-led sections.
- `assets/js/main.js` provides the mobile menu, active-section navigation, and email-copy controls. Content, image links, and navigation remain available without JavaScript.
- `assets/js/projects.js` enhances the existing project grid with search, focus filters, a result count, and an empty state. Search and filters work together, include earlier projects, support browser Back/Forward, and preserve their state in the URL. `assets/css/explore.css` styles the controls in both themes.
- `assets/js/github.js` loads recent public repositories from GitHub near the section's viewport, validates links, caches a snapshot for 30 minutes, and retains selected project links when GitHub is unavailable.
- `assets/js/backend.js` defines the hosted API origin. `contact.js` submits messages only when the inbox is available; `notes.js` adds published notes to Writing. `admin/` and `assets/js/editor.js` provide the owner editor.
- `backend/worker.mjs` implements the API and note pages. `backend/drizzle/` contains ordered schema migrations; keep applied migrations unchanged. `node backend/build.mjs` creates the dependency-free Worker under ignored `backend-dist/`, with text assets embedded and binary assets served from the pinned GitHub source commit. The Sites source manifest declares the `DB` binding and omits static hosting for this Worker build.
- `assets/js/theme.js` applies system, light, or dark mode before styles paint and remembers the selection. It runs on both the portfolio and essay pages.
- `assets/js/motion.js` renders an original atmospheric light field on the homepage and keeps the folded-plane artwork on essay pages. The pause control persists its setting, respects reduced motion, and suspends animation when hidden or offscreen.
- `assets/js/terminal.js` provides the homepage terminal. It reads portfolio content directly from the page and uses a fixed list of local commands. Type `help` for commands, use Up/Down for history, Tab for completion, or Ctrl/Command+K to focus it. It does not execute shell commands or call an AI service.
- `assets/img/` contains the retained project photography, headshot, company logos, and skill icons. `assets/img/illustrations/folded-lines.svg` is the essay’s decorative margin illustration. `assets/img/editorial/` contains the original abstract research and writing covers.
- `assets/resume/Viren_Velacheri_Resume.pdf` is linked from navigation and experience.
- Fonts are served locally from `assets/fonts/`; the included SIL Open Font License files cover DM Sans, Newsreader, and the retained Source Serif 4 files.

Publish these files to the repository’s GitHub Pages source branch as usual. Existing Google Tag Manager, analytics, and search verification settings have been retained. Experience, research, projects, education, and community details were reconciled with the supplied resumes. The public resume link serves the one-page PDF only. The long resume is not included in the published files. Modeling and acting appear only as past creative work.
