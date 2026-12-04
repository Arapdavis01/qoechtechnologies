# CSS order matters

The files are linked from `index.html` in numbered order, and **later files
override earlier ones**. The numbers in the file names are the order.

| Folder | Files | Purpose |
|---|---|---|
| base | 01, 02, 22 | tokens (`:root` colours/fonts), reset, buttons and labels, focus ring + skip link |
| components | 03, 04, 13, 15-19, 21, 23, 24, 25 | preloader, navbar, modals, wizard, effects, FAQ, WhatsApp button, request tracker |
| sections | 05-12 | hero, about, services, solutions, projects, technologies, process, why, eagle, testimonials, contact, footer |
| responsive | 14, 20 | breakpoints from the original site, then the small-phone polish |

Rules for new CSS:
- Write it **mobile-first**: base styles for phones, then `@media (min-width: ...)` for bigger screens (see `23-faq.css`).
- Add a new numbered file at the end and link it last in `index.html`, rather than editing a long file.
- Use the variables from `01-tokens-reset-typography.css` (`var(--primary)`, `var(--radius-md)` ...) so colours stay consistent.
- Do not add `style="..."` attributes or `<style>` blocks to the HTML: the security policy blocks them.
