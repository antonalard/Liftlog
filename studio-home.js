const studioHeader = document.querySelector('#site-header');
const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
let sectionObserver;
const activeReveals = new Set();

function updateHeader() {
  studioHeader?.classList.toggle('is-scrolled', window.scrollY > 24);
}

function configureMotion() {
  sectionObserver?.disconnect();
  for (const animation of activeReveals) animation.cancel();
  activeReveals.clear();
  if (motionPreference.matches || !('IntersectionObserver' in window) || !Element.prototype.animate) return;
  sectionObserver = new IntersectionObserver((entries) => {
    if (motionPreference.matches) return;
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const animation = entry.target.animate([
        { opacity: 0.88, transform: 'translateY(12px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ], { duration: 520, delay: Number(entry.target.dataset.motionOrder || 0) * 70, easing: 'cubic-bezier(.2,.6,.2,1)' });
      activeReveals.add(animation);
      animation.finished.then(() => activeReveals.delete(animation), () => activeReveals.delete(animation));
      sectionObserver.unobserve(entry.target);
    }
  }, { threshold: 0.12 });
  for (const section of document.querySelectorAll('[data-motion]')) sectionObserver.observe(section);
}

window.addEventListener('scroll', updateHeader, { passive: true });
motionPreference.addEventListener?.('change', configureMotion);
updateHeader();
configureMotion();
