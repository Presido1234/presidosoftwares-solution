/* PresidoSoftwaresSolution — shared site behaviour */
(function () {
  "use strict";

  /* ------------------------------------------------------------------
     CONFIG — replace BUSINESS_EMAIL with your real email address once
     the domain is confirmed. WhatsApp number is fixed to the one given.
  ------------------------------------------------------------------- */
  const BUSINESS_EMAIL = "info@presidosoftwaressolution.com";
  const WHATSAPP_NUMBER = "2348139390725";
  const WHATSAPP_MESSAGE = "Hello PresidoSoftwaresSolution, I need a quote.";
  const FORM_ENDPOINT = "/api/quote"; // Vercel serverless function; falls back to email.

  function businessEmail() {
    const content = window.PSContent && window.PSContent.get && window.PSContent.get();
    return (content && content.email) || BUSINESS_EMAIL;
  }

  const yearEls = document.querySelectorAll(".year");
  yearEls.forEach(function (el) { el.textContent = String(new Date().getFullYear()); });

  /* Header shadow on scroll */
  const header = document.querySelector(".site-header");
  function onScroll() {
    if (!header) return;
    header.classList.toggle("scrolled", window.scrollY > 8);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* Mobile navigation */
  const toggle = document.querySelector(".nav-toggle");
  const menu = document.getElementById("primary-menu");
  function closeMenu() {
    if (!menu || !toggle) return;
    menu.classList.remove("open");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "Open navigation menu");
  }
  if (toggle && menu) {
    toggle.addEventListener("click", function () {
      const open = menu.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu");
    });
    menu.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", closeMenu);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeMenu();
    });
    window.addEventListener("resize", function () {
      if (window.innerWidth > 760) closeMenu();
    });
  }

  /* Mark the current page in the navigation */
  const currentPage = document.body.dataset.page;
  if (currentPage) {
    const active = document.querySelector('.nav-link[data-page="' + currentPage + '"]');
    if (active) active.classList.add("active");
  }

  /* Reveal-on-scroll */
  const reveals = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    reveals.forEach(function (el) { observer.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add("is-visible"); });
  }

  /* WhatsApp floating button: pre-fill from enquirer if desired */
  const waLinks = document.querySelectorAll('a[href^="https://wa.me/"]');
  const presetText = new URLSearchParams(window.location.search).get("message");
  if (presetText) {
    waLinks.forEach(function (link) {
      const base = link.getAttribute("href").split("?")[0];
      link.setAttribute("href", base + "?text=" + encodeURIComponent(presetText));
    });
  }

  /* Portfolio filters */
  const filterButtons = document.querySelectorAll(".filter-btn");
  const projects = document.querySelectorAll(".project-card[data-category]");
  if (filterButtons.length && projects.length) {
    filterButtons.forEach(function (button) {
      button.addEventListener("click", function () {
        const filter = button.dataset.filter;
        filterButtons.forEach(function (b) { b.classList.toggle("active", b === button); });
        projects.forEach(function (card) {
          card.hidden = !(filter === "all" || card.dataset.category === filter);
        });
      });
    });
  }

  /* Client review carousel: auto-advances, pauses on hover/focus, and has manual controls. */
  document.querySelectorAll(".testimonial-carousel").forEach(function (carousel) {
    const slides = Array.prototype.slice.call(carousel.querySelectorAll(".testimonial-track > .testimonial"));
    if (slides.length < 2) return;

    const track = carousel.querySelector(".testimonial-track");
    const dots = Array.prototype.slice.call(carousel.querySelectorAll(".carousel-dot"));
    const live = carousel.querySelector(".carousel-live");
    const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let index = Math.max(0, slides.findIndex(function (slide) { return slide.classList.contains("active"); }));
    let timer = null;

    function show(next) {
      index = (next + slides.length) % slides.length;
      slides.forEach(function (slide, i) {
        const active = i === index;
        slide.classList.toggle("active", active);
        slide.setAttribute("aria-hidden", String(!active));
      });
      dots.forEach(function (dot, i) {
        dot.classList.toggle("active", i === index);
        dot.setAttribute("aria-current", i === index ? "true" : "false");
      });
      if (track) track.style.transform = "translateX(-" + (index * 100) + "%)";
      if (live) live.textContent = "Review " + (index + 1) + " of " + slides.length;
    }

    function stop() {
      if (timer) { window.clearInterval(timer); timer = null; }
    }

    function start() {
      if (reduceMotion || document.hidden) return;
      stop();
      timer = window.setInterval(function () { show(index + 1); }, 5000);
    }

    dots.forEach(function (dot) {
      dot.addEventListener("click", function () {
        show(Number(dot.dataset.slide) || 0);
        start();
      });
    });

    const prev = carousel.querySelector(".carousel-prev");
    const next = carousel.querySelector(".carousel-next");
    if (prev) prev.addEventListener("click", function () { show(index - 1); start(); });
    if (next) next.addEventListener("click", function () { show(index + 1); start(); });

    carousel.addEventListener("mouseenter", stop);
    carousel.addEventListener("mouseleave", start);
    carousel.addEventListener("focusin", stop);
    carousel.addEventListener("focusout", function (event) {
      if (!carousel.contains(event.relatedTarget)) start();
    });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) stop(); else start();
    });

    show(index);
    start();
  });

  /* Quote form */
  const form = document.getElementById("contact-form");
  if (form) {
    const status = document.getElementById("form-status");
    const serviceSelect = document.getElementById("service");

    // Pre-fill service from links such as contact.html?service=App%20Development#quote
    const presetService = new URLSearchParams(window.location.search).get("service");
    if (presetService && serviceSelect) {
      Array.from(serviceSelect.options).forEach(function (option) {
        if (option.value.toLowerCase() === presetService.toLowerCase()) option.selected = true;
      });
    }

    function setStatus(message, type) {
      if (!status) return;
      status.textContent = message;
      status.className = "form-status" + (type ? " " + type : "");
    }

    function buildMailto(values) {
      const subject = "Quote request: " + values.service;
      const itemLines = (values.items || []).map(function (item) {
        return "- " + item.qty + " x " + item.name + (item.price ? " (" + item.price + ")" : "");
      });
      const body = [
        "Full name: " + values.name,
        "Email: " + (values.email || "Not provided"),
        "Phone: " + (values.phone || "Not provided"),
        "Service needed: " + values.service,
        "Budget range: " + (values.budget || "Not provided"),
        "",
        "Quote basket:",
        itemLines.length ? itemLines.join("\n") : "No items added",
        "",
        "Project details:",
        values.details
      ].join("\n");
      return "mailto:" + businessEmail() + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      const values = {
        name: form.elements.name.value.trim(),
        email: form.elements.email.value.trim(),
        phone: form.elements.phone.value.trim(),
        service: form.elements.service.value,
        budget: form.elements.budget ? form.elements.budget.value : "",
        details: form.elements.details.value.trim(),
        items: window.PSBasket ? window.PSBasket.get() : [],
        source: "quote-form",
        website: form.elements.website ? form.elements.website.value : "" // honeypot — must stay empty
      };

      const missing = [];
      if (!values.name) missing.push("full name");
      if (!values.email && !values.phone) missing.push("email or phone");
      if (!values.service) missing.push("service needed");
      if (!values.details) missing.push("project details");

      if (missing.length) {
        setStatus("Please complete: " + missing.join(", ") + ".", "error");
        return;
      }

      // Bots fill the hidden field; accept silently without sending anything.
      if (values.website) {
        setStatus("Thanks! Your request has been received.", "success");
        form.reset();
        return;
      }

      setStatus("Sending your request…", "");

      fetch(FORM_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values)
      })
        .then(function (response) { return response.json().catch(function () { return {}; }).then(function (data) { return { ok: response.ok, data: data }; }); })
        .then(function (result) {
          if (result.ok && result.data && result.data.ok) {
            setStatus("We received your request and will reply within one business day.", "success");
            if (window.PSBasket) window.PSBasket.clear();
            form.reset();
          } else {
            // No backend configured yet — open the visitor's email app so no lead is lost.
            setStatus("Our form service is not connected yet, so we've opened your email app with your request ready to send.", "success");
            window.location.href = buildMailto(values);
          }
        })
        .catch(function () {
          setStatus("We couldn't send online, so we've opened your email app with your request ready to send.", "success");
          window.location.href = buildMailto(values);
        });
    });
  }
})();
