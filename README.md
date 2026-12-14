# Viren Velacheri — Personal Portfolio

A static, responsive portfolio for GitHub Pages. The design takes inspiration from the quiet editorial typography, warm paper palette, reading column, and side index of [Forethought’s research articles](https://www.forethought.org/research/preparing-for-the-intelligence-explosion). Original project images, company logos, and skill icons are preserved. The marginal line illustration is original artwork. Its subtle animation, the local terminal, and light/dark controls take cues from [Kevin Chao’s portfolio](https://khchao.com/), adapted to this site’s existing identity.

## Preview locally

From this directory, run:

```sh
python3 -m http.server 3000
```

Open `http://localhost:3000`. There is no build step or package installation.

## Edit or deploy

- `index.html` contains all portfolio content and metadata.
- `writing/ai-accountability/index.html` is the essay page linked from the Writing section. To add another essay, copy that folder, replace the content, and add an entry to the Writing section in `index.html`.
- `assets/css/style.css` controls the reading layout. `assets/css/interactive.css` supplies theme colors, terminal styling, and responsive controls.
- `assets/js/main.js` provides the mobile menu, active-section navigation, and email-copy controls. Content, image links, and navigation remain available without JavaScript.
- `assets/js/theme.js` applies system, light, or dark mode before styles paint and remembers the selection. It runs on both the portfolio and essay pages.
- `assets/js/motion.js` animates the existing folded-plane artwork. The pause control persists its setting, respects reduced motion, and suspends animation when hidden or offscreen.
- `assets/js/terminal.js` provides the homepage terminal. It reads portfolio content directly from the page and uses a fixed list of local commands. Type `help` for commands, use Up/Down for history, Tab for completion, or Ctrl/Command+K to focus it. It does not execute shell commands or call an AI service.
- `assets/img/` contains the retained project photography, headshot, company logos, and skill icons. `assets/img/illustrations/folded-lines.svg` is the small decorative margin illustration.
- `assets/resume/Viren_Velacheri_Resume.pdf` is linked from navigation and experience.
- Fonts are served locally from `assets/fonts/`; the included SIL Open Font License files cover DM Sans, Newsreader, and the retained Source Serif 4 files.

Publish these files to the repository’s GitHub Pages source branch as usual. Existing Google Tag Manager, analytics, and search verification settings have been retained. Experience, research, projects, education, and community details were reconciled with the supplied resumes. The public resume link serves the one-page PDF only. The long resume is not included in the published files. Modeling and acting appear only as past creative work.
