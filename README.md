# Viren Velacheri — Personal Portfolio

A static, responsive portfolio for GitHub Pages. Its atmospheric blue-and-amber light field, floating navigation, and spacious image-led sections take visual cues from [Microsoft AI](https://microsoft.ai/). The artwork and animation are original, and the portfolio’s existing photos, logos, projects, research, writing, and one-page resume are preserved.

The browser-local terminal and saved light/dark controls remain available. The terminal sits below the main content so the immersive opening stays focused.

The project explorer searches all projects by name, topic, and technology, with focus filters and shareable filtered views. It uses the existing project content, so image links and the full collection remain available without JavaScript.

## Preview locally

From this directory, run:

```sh
python3 -m http.server 3000
```

Open `http://localhost:3000`. There is no build step or package installation.

## Edit or deploy

- `index.html` contains all portfolio content and metadata.
- `writing/ai-accountability/index.html` is the essay page linked from the Writing section. To add another essay, copy that folder, replace the content, and add an entry to the Writing section in `index.html`.
- `assets/css/style.css` provides the base reading layout, and `assets/css/interactive.css` supplies theme and terminal controls. `assets/css/microsoft.css` defines the atmospheric hero, floating navigation, and shared palette. `assets/css/showcase.css` lays out the homepage’s image-led sections.
- `assets/js/main.js` provides the mobile menu, active-section navigation, and email-copy controls. Content, image links, and navigation remain available without JavaScript.
- `assets/js/projects.js` enhances the existing project grid with search, focus filters, a result count, and an empty state. Search and filters work together, include earlier projects, support browser Back/Forward, and preserve their state in the URL. `assets/css/explore.css` styles the controls in both themes.
- `assets/js/theme.js` applies system, light, or dark mode before styles paint and remembers the selection. It runs on both the portfolio and essay pages.
- `assets/js/motion.js` renders an original atmospheric light field on the homepage and keeps the folded-plane artwork on essay pages. The pause control persists its setting, respects reduced motion, and suspends animation when hidden or offscreen.
- `assets/js/terminal.js` provides the homepage terminal. It reads portfolio content directly from the page and uses a fixed list of local commands. Type `help` for commands, use Up/Down for history, Tab for completion, or Ctrl/Command+K to focus it. It does not execute shell commands or call an AI service.
- `assets/img/` contains the retained project photography, headshot, company logos, and skill icons. `assets/img/illustrations/folded-lines.svg` is the essay’s decorative margin illustration. `assets/img/editorial/` contains the original abstract research and writing covers.
- `assets/resume/Viren_Velacheri_Resume.pdf` is linked from navigation and experience.
- Fonts are served locally from `assets/fonts/`; the included SIL Open Font License files cover DM Sans, Newsreader, and the retained Source Serif 4 files.

Publish these files to the repository’s GitHub Pages source branch as usual. Existing Google Tag Manager, analytics, and search verification settings have been retained. Experience, research, projects, education, and community details were reconciled with the supplied resumes. The public resume link serves the one-page PDF only. The long resume is not included in the published files. Modeling and acting appear only as past creative work.
