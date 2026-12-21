/* Account page - simplified static version */
(function () {
  "use strict";

  // Minimal initialization - no forms to attach event listeners to
  // Account functionality removed; use contact form for quotes

  // Skip link focus
  const skipLink = document.querySelector('.skip-link');
  if (skipLink) {
    skipLink.addEventListener('focus', function() {
      this.parentElement.parentElement.focus();
    });
  }

  // Reveal-on-scroll already handled by script.js
  // No account-specific JS needed

})();