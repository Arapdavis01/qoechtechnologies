/* ============================================================
   Adds the approved comments from js/data/testimonials.js to the
   testimonial carousel. Runs before the carousel starts. Uses
   textContent only, so the data file cannot inject markup.
   ============================================================ */
import { clientComments } from '../data/testimonials.js';

export function initTestimonialData() {
  const track = document.getElementById('testimonialTrack');
  const dots = document.getElementById('testimonialDots');
  if (!track || !dots) return;

  clientComments.filter((c) => c && c.approved === true && c.quote && c.org).forEach((c) => {
    const slide = document.createElement('div');
    slide.className = 'testimonial-slide';

    const mark = document.createElement('div');
    mark.className = 'testimonial-quote';
    const icon = document.createElement('i');
    icon.className = 'fas fa-quote-left';
    mark.appendChild(icon);

    const text = document.createElement('p');
    text.textContent = c.quote;

    const who = document.createElement('div');
    who.className = 'testimonial-client';
    const name = document.createElement('strong');
    name.textContent = c.name || 'Client';
    const org = document.createElement('span');
    org.textContent = c.org;
    who.append(name, org);

    slide.append(mark, text, who);
    track.appendChild(slide);

    const n = dots.querySelectorAll('.dot').length;
    const dot = document.createElement('button');
    dot.className = 'dot';
    dot.dataset.index = String(n);
    dot.setAttribute('aria-label', 'Testimonial ' + (n + 1));
    dots.appendChild(dot);
  });
}
