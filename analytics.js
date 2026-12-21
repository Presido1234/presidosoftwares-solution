/* Google Analytics — add your real measurement ID to enable tracking. */
(function () {
  "use strict";

  var GA_MEASUREMENT_ID = ""; // PLACEHOLDER: paste your Google Analytics ID, e.g. G-XXXXXXXXXX

  if (!GA_MEASUREMENT_ID || GA_MEASUREMENT_ID.indexOf("XXXX") !== -1) return;

  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  gtag("js", new Date());
  gtag("config", GA_MEASUREMENT_ID);

  var script = document.createElement("script");
  script.async = true;
  script.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(GA_MEASUREMENT_ID);
  document.head.appendChild(script);
})();
