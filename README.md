# Srihari portfolio

The website is a walk along a granite temple wall. `public/js/wall.js` draws the wall with [three.js](https://threejs.org) (MIT licence, kept in `public/js/vendor/`), `public/js/stone.js` continues that wall behind the rest of the page, and `public/js/scenes.js` plays the scenes. Any element with `data-carve` gets a stone frame, a plaque or gold lettering cut behind it. The greeting is carved in Tamil, German and Lithuanian (வணக்கம், Hallo, Labas). `public/js/garland.js` hangs the mango leaf and marigold garland over it. The summary and the contact details (email, WhatsApp, resume, Behance) are in `public/js/content.js`; to change the resume, replace `public/resume/Srihari-J-Resume.pdf`. The carvings of Pillaiyar, Murugan and Nataraja are original shapes made by `sculpting/gods.py` and cut into stone by `sculpting/relief.py`; they are not photographs or scans of a real temple. To change one, run `pip install numpy scipy scikit-image fast-simplification pillow`, then `python relief.py panel_nataraja` in `sculpting/`, and copy the new files from `wall/` to `public/wall/`. The lettering is `sculpting/title.html`: save a 1650 x 1000 screenshot of it as `title.png` before running `python relief.py title`.

A portfolio website with its own database and backend.

- **Website** (`public/`): plain HTML, CSS and JavaScript. No build step.
- **Backend** (`src/worker.js`): a Cloudflare Worker that serves the projects, saves contact messages, counts likes and project opens, and runs the admin page.
- **Database** (`migrations/`): Cloudflare D1, which is SQLite. The tables are projects, pieces, messages, likes, views, attempts and settings.

## Put it online with GitHub Pages

This needs only a free GitHub account and a **public** repository.

1. Put these files in the repository, on the branch `main`. Name it `<username>.github.io` for the shortest address, `https://<username>.github.io/`.
2. Open **Settings > Pages** and set **Source** to **GitHub Actions**.
3. Open the **Actions** tab, choose **Publish website** and press **Run workflow**.

From then on, every change to `main` goes online by itself (`.github/workflows/pages.yml`).

GitHub Pages can only show files. It cannot run the backend or the database, so there the projects come from `public/data/projects.json`, the contact form opens the visitor's mail app, and likes and the admin page are left out.

## Add the database and backend with Cloudflare

This saves contact messages in the database, counts likes and turns on the admin page. The code stays on GitHub and Cloudflare runs it.

You need a free Cloudflare account and [Node.js](https://nodejs.org) 22.19 or newer.

1. `npm install`
2. `npx wrangler login`
3. `npx wrangler d1 create srihari-portfolio`, then copy the `database_id` it prints into `wrangler.jsonc`.
4. `npm run deploy`
5. `npx wrangler secret put ADMIN_PASSWORD` and type a long password for the admin page.

The site is then at the address that step 4 prints, and the admin page is at `/admin/`.

To deploy on every push, connect the repository in the Cloudflare dashboard (Workers > your Worker > Settings > Builds) and set the deploy command to `npm run deploy`.

## Run it on your computer

1. `npm install`
2. Copy `.dev.vars.example` to `.dev.vars` and choose a password.
3. `npm run dev`, then open http://localhost:8787

`npm test` checks the backend with a throwaway database.

## Change things

| What | Where |
| --- | --- |
| A project's title or description, or hide it | The admin page |
| Add a project or design | Put a large and a small `.webp` in `public/images/<project>/`, add it to `public/data/projects.json`, then deploy |
| About, jobs, tools, services | `public/js/content.js` and `public/index.html` |
| Colours | The first lines of `public/css/style.css` |

Text changed on the admin page is kept when you deploy again.

## Privacy

Contact messages are stored in the database and can be read only on the admin page. Visitors' addresses are never stored, only a salted hash that stops double likes and spam.
