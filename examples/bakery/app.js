document.addEventListener('DOMContentLoaded', function() {
  const navLinks = document.querySelectorAll('.nav-link');
  const header = document.querySelector('.site-header');
  
  navLinks.forEach(function(link) {
    link.addEventListener('click', function(e) {
      const targetId = this.getAttribute('href');
      if (targetId && targetId.startsWith('#')) {
        e.preventDefault();
        const targetElement = document.querySelector(targetId);
        if (targetElement) {
          targetElement.scrollIntoView({ behavior: 'smooth' });
        }
      }
    });
  });
  
  let lastScrollTop = 0;
  window.addEventListener('scroll', function() {
    const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
    
    if (scrollTop > 100 && !header.classList.contains('scrolled')) {
      header.classList.add('scrolled');
    } else if (scrollTop <= 100 && header.classList.contains('scrolled')) {
      header.classList.remove('scrolled');
    }
    
    lastScrollTop = scrollTop;
  });
  
  const cards = document.querySelectorAll('.card');
  cards.forEach(function(card) {
    card.setAttribute('tabindex', '0');
    
    card.addEventListener('keydown', function(e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.focus();
      }
    });
  });
  
  const focusableElements = document.querySelectorAll('a, button, input, textarea');
  focusableElements.forEach(function(el) {
    el.setAttribute('tabindex', el.getAttribute('tabindex') || '0');
  });
  
  const isMobile = window.innerWidth <= 640;
  if (isMobile) {
    const hero = document.querySelector('.hero');
    if (hero) {
      hero.style.paddingTop = '2.5rem';
    }
  }
});
