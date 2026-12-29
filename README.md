# YahiyaPortfolio

Glass-neon (red neon, frosted-glass panels) Django + PostgreSQL portfolio with a Swarmline-inspired, website-native build animation.
Django Templates, HTML, CSS and vanilla JavaScript (GSAP + ScrollTrigger, Canvas). No React / Next.js / Vue.

## Quick start

```bash
python -m venv venv
source venv/bin/activate            # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                # Windows: copy .env.example .env  -> then edit it
```

Create the PostgreSQL database and set `DB_*` in `.env`:

```sql
CREATE DATABASE yahiyaportfolio;
```

(If `DB_NAME` is empty the project falls back to SQLite — for quick local trials only.)

```bash
python manage.py migrate
python manage.py seed_profile       # loads ONLY the details from your brief (name, role, location, intro, skills, B.Sc. IT entry)
python manage.py createsuperuser
python manage.py runserver
```

Open http://127.0.0.1:8000/ and manage content at http://127.0.0.1:8000/admin/.

## Editing content (Django Admin)

| Want to change | Admin section |
|---|---|
| Name, headline, intro, biography, location, availability, portrait, **resume (PDF)**, public email, site URL, SEO text | Core → Profile |
| Social links (GitHub, LinkedIn, …) | Core → Social links |
| Projects, thumbnails, gallery images, YouTube video, live/GitHub links | Projects |
| Skills (Backend / Frontend / Database / Tools) | Skills |
| Work experience, education, learning milestones | Experience |
| Awards, testimonials (hidden until real + approved) | Experience → Awards / Testimonials |
| Messages from the contact form (mark read / unread) | Contact → Contact messages |

**Nothing is invented.** Sections without real data are hidden (no email, resume, socials, projects, awards or testimonials appear until you add them). The seed command does not add employment history — add it under *Experience → Experiences*.

## Build animation & toolbar

Plays once per browser session on desktop (≥ 900px) when Motion is ON and the visitor has not asked for reduced motion.
Toolbar: Motion ON/OFF · Auto-tour · Pause/Resume · 1x/2x/3x · Finish · Replay · Sound (off by default, never autoplays) · Exit · Hide. The toolbar is draggable (grip, or arrow keys on the grip).
- **Finish** fast-forwards to the finished page; **Exit** stops immediately; both restore the original page.
- Any manual scroll during an auto-tour scroll pauses the animation (press Resume).
- Auto-tour OFF: cursors only build what you scroll into view.
- Marked elements use `data-build="text|image|card|box"` (+ `data-build-group` for duplication, `data-build-section` / `data-label` for sections) — add them to new template blocks to include them.
- Preference stored under `localStorage["yahiyaportfolio:motion"]`.

## Tests

```bash
DJANGO_DEBUG=True python manage.py test
```

## Production notes

- Set `DJANGO_DEBUG=False`, a long random `DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS`, `DJANGO_CSRF_TRUSTED_ORIGINS`.
- `python manage.py collectstatic` ; run with `gunicorn config.wsgi`. Static files are served by WhiteNoise.
- **Uploaded media** (`/media/`) is served by Django only when `DEBUG=True`. In production serve `MEDIA_ROOT` with your web server / object storage. The resume button downloads through Django (`/resume/`) and works either way.
- The contact rate-limit uses Django's local-memory cache (per process). With several Gunicorn workers use a shared cache (Redis / database cache).
- Fonts, GSAP and Lucide load from Google Fonts / cdnjs / unpkg. Self-host them under `static/` if you need to work offline (the site still works without GSAP/Lucide; fonts fall back to system fonts).

## Credits & licence note

The build animation is an original implementation of the *idea* shown by https://github.com/imperfec-t/swarmline; no code was copied. The visual design is inspired by, not copied from, https://touquirakhtar.com/.

## Design tokens (glass-neon)

All colours, glass backgrounds, glows and fonts are CSS variables at the top of `static/css/main.css` (`--red`, `--glass`, `--glass-border`, `--glow`, `--display`, `--mono`). Change `--red` / `--red-2` to recolour the whole site. Panels use the reusable `.glass` class; buttons use `.btn--neon` and `.btn--glass`.
The hero code-card shows only your real name, role and location. The About stat tiles show real counts from Admin data (projects, technologies, work roles, learning milestones) and hide when zero — no made-up numbers or skill percentages.
