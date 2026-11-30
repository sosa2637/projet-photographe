/* Interactions communes du site Delor Maxime Photographe. */
(() => {
  "use strict";
  document.documentElement.classList.add("js");

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  // Theme: fonctionne aussi sur les pages qui n'affichent pas le contrôle.
  const themeToggle = $("#themeToggle");
  const savedTheme = localStorage.getItem("theme");
  if (savedTheme === "light") document.documentElement.classList.add("light-mode");

  const updateThemeIcon = () => {
    if (!themeToggle) return;
    const isLight = document.documentElement.classList.contains("light-mode");
    themeToggle.textContent = isLight ? "🌙" : "☀️";
    themeToggle.setAttribute("aria-label", isLight ? "Activer le thème sombre" : "Activer le thème clair");
    themeToggle.setAttribute("title", isLight ? "Thème sombre" : "Thème clair");
  };
  updateThemeIcon();
  themeToggle?.addEventListener("click", (event) => {
    event.preventDefault();
    document.documentElement.classList.toggle("light-mode");
    localStorage.setItem("theme", document.documentElement.classList.contains("light-mode") ? "light" : "dark");
    updateThemeIcon();
  });

  // Navigation mobile accessible.
  const menuToggle = $("#menuToggle");
  const sidebar = $(".sidebar");
  const closeMenu = () => {
    document.body.classList.remove("sidebar-open");
    menuToggle?.setAttribute("aria-expanded", "false");
  };
  menuToggle?.setAttribute("aria-expanded", "false");
  menuToggle?.setAttribute("aria-label", "Ouvrir le menu");
  menuToggle?.addEventListener("click", () => {
    const open = document.body.classList.toggle("sidebar-open");
    menuToggle.setAttribute("aria-expanded", String(open));
    menuToggle.setAttribute("aria-label", open ? "Fermer le menu" : "Ouvrir le menu");
  });
  $$(".sidebar a").forEach((link) => link.addEventListener("click", closeMenu));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenu();
  });

  // Apparition progressive, avec fallback pour navigateurs anciens.
  const revealElements = $$(".reveal");
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries, currentObserver) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("active");
          currentObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    revealElements.forEach((element) => observer.observe(element));
  } else {
    revealElements.forEach((element) => element.classList.add("active"));
  }

  // Effet typographique uniquement sur l'accueil.
  const typingEl = $("#typingText");
  if (typingEl && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const phrases = ["Photographe de mariages", "Portraits & familles", "Événements & corporatif"];
    let phraseIndex = 0, charIndex = 0, deleting = false;
    const type = () => {
      const phrase = phrases[phraseIndex];
      charIndex += deleting ? -1 : 1;
      typingEl.textContent = phrase.slice(0, charIndex);
      let delay = deleting ? 45 : 85;
      if (!deleting && charIndex === phrase.length) { deleting = true; delay = 1500; }
      else if (deleting && charIndex === 0) { deleting = false; phraseIndex = (phraseIndex + 1) % phrases.length; delay = 350; }
      window.setTimeout(type, delay);
    };
    type();
  } else if (typingEl) {
    typingEl.textContent = "Mariages · Portraits · Événements";
  }


  // Filtres de la galerie portfolio.
  const portfolioFilters = $(".portfolio-filter");
  const portfolioCount = $("#portfolioCount");
  const portfolioItems = $(".gallery img");
  let activePortfolioFilter = "all";
  const visiblePortfolioItems = () => portfolioItems.filter((image) => !image.hidden);
  const updatePortfolioFilter = (filter) => {
    activePortfolioFilter = filter;
    portfolioFilters.forEach((button) => {
      const active = button.dataset.filter === filter;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    portfolioItems.forEach((image) => {
      image.hidden = filter !== "all" && image.dataset.category !== filter;
    });
    if (portfolioCount) {
      const count = visiblePortfolioItems().length;
      portfolioCount.textContent = count + (count > 1 ? " photographies" : " photographie");
    }
  };
  portfolioFilters.forEach((button) => {
    button.addEventListener("click", () => updatePortfolioFilter(button.dataset.filter || "all"));
  });

  // Galerie: lightbox pilotable au clavier.
  const galleryImages = $(".gallery img");
  const currentGalleryImages = () => galleryImages.filter((image) => !image.hidden);
  const lightbox = $("#lightbox");
  const lightboxImg = $("#lightboxImg");
  let currentIndex = 0;
  const showImage = (index) => {
    const visibleImages = currentGalleryImages();
    if (!visibleImages.length || !lightboxImg) return;
    currentIndex = (index + visibleImages.length) % visibleImages.length;
    const source = visibleImages[currentIndex];
    lightboxImg.src = source.currentSrc || source.src;
    lightboxImg.alt = source.alt || "Photographie en plein écran";
  };
  const closeLightbox = () => {
    if (!lightbox) return;
    lightbox.style.display = "none";
    lightbox.setAttribute("aria-hidden", "true");
    document.body.classList.remove("lightbox-open");
  };
  if (lightbox && lightboxImg && galleryImages.length) {
    galleryImages.forEach((image, index) => {
      image.tabIndex = 0;
      image.setAttribute("role", "button");
      image.setAttribute("aria-label", "Agrandir : " + (image.alt || "photographie"));
      const open = () => {
        const visibleIndex = currentGalleryImages().indexOf(image);
        if (visibleIndex < 0) return;
        showImage(visibleIndex);
        lightbox.style.display = "flex";
        lightbox.setAttribute("aria-hidden", "false");
        document.body.classList.add("lightbox-open");
        $("#lightboxClose")?.focus();
      };
      image.addEventListener("click", open);
      image.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") { event.preventDefault(); open(); }
      });
    });
    $("#lightboxClose")?.addEventListener("click", closeLightbox);
    $("#prevImg")?.addEventListener("click", () => showImage(currentIndex - 1));
    $("#nextImg")?.addEventListener("click", () => showImage(currentIndex + 1));
    lightbox.addEventListener("click", (event) => { if (event.target === lightbox) closeLightbox(); });
    document.addEventListener("keydown", (event) => {
      if (lightbox.getAttribute("aria-hidden") === "false") {
        if (event.key === "Escape") closeLightbox();
        if (event.key === "ArrowLeft") showImage(currentIndex - 1);
        if (event.key === "ArrowRight") showImage(currentIndex + 1);
      }
    });
  }

  // Date de réservation: indication uniquement, aucune fausse disponibilité garantie.
  const rdvDate = $("#rdvDate");
  const dateMessage = $("#dateMessage");
  if (rdvDate && dateMessage) {
    rdvDate.min = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    rdvDate.addEventListener("change", () => {
      if (!rdvDate.value) { dateMessage.textContent = ""; return; }
      const selected = new Date(rdvDate.value + "T12:00:00");
      dateMessage.textContent = selected.getDay() === 0
        ? "Les dimanches peuvent nécessiter une confirmation particulière."
        : "Date souhaitée enregistrée — elle sera confirmée après vérification.";
      dateMessage.style.color = "#b88a32";
    });
  }

  // La demande RDV passe maintenant par la même API fiable que le contact.
  const rdvForm = $("#rdvForm");
  const rdvConfirm = $("#rdvConfirm");
  const submitBooking = async (event) => {
    event.preventDefault();
    if (!rdvForm || !rdvConfirm) return;
    const button = $('button[type="submit"]', rdvForm);
    const originalText = button?.textContent;
    if (button) { button.disabled = true; button.textContent = "Envoi…"; }
    rdvConfirm.textContent = "";
    try {
      const form = new FormData(rdvForm);
      const payload = Object.fromEntries(form.entries());
      if (!window.photographySupabase) throw new Error("Le service de réservation n'est pas configuré.");
      const { error: bookingError } = await window.photographySupabase.from("booking_requests").insert({
        full_name: payload.nom,
        email: payload.email,
        phone: payload.telephone || null,
        session_type: payload.type,
        preferred_date: payload.date,
        preferred_time: payload.heure || null,
        message: payload.message || null,
        status: "pending"
      });
      if (bookingError) throw new Error("Votre demande n'a pas pu être enregistrée. Réessayez dans quelques instants.");
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          sujet: "Demande de rendez-vous photo",
          message: [
            "Nouvelle demande de rendez-vous",
            "Type : " + (payload.type || ""),
            "Date : " + (payload.date || ""),
            "Heure : " + (payload.heure || "À définir"),
            "Téléphone : " + (payload.telephone || "Non fourni"),
            "Détails : " + (payload.message || "Aucun")
          ].join("\n")
        })
      });
      const result = await response.json().catch(() => ({}));
      const emailNotice = response.ok
        ? ""
        : " Votre demande est bien enregistrée, mais l'avis courriel n'a pas pu être envoyé. Le photographe pourra la consulter dans son espace d'administration.";
      rdvConfirm.textContent = "Merci " + (payload.nom || "") + " ! Votre demande a bien été enregistrée. Le photographe vous contactera pour confirmer la disponibilité." + emailNotice;
      rdvConfirm.setAttribute("role", "status");
      rdvForm.reset();
      if (dateMessage) dateMessage.textContent = "";
    } catch (error) {
      rdvConfirm.textContent = error.message || "Impossible d'envoyer la demande. Réessayez ou contactez directement le photographe.";
      rdvConfirm.setAttribute("role", "alert");
    } finally {
      if (button) { button.disabled = false; button.textContent = originalText || "Envoyer la demande"; }
    }
  };
  rdvForm?.addEventListener("submit", submitBooking);

  // Contact: retours intégrés, sans alert bloquante.
  const contactForm = $("#contactForm");
  if (contactForm) {
    const status = document.createElement("p");
    status.className = "form-status";
    status.setAttribute("role", "status");
    contactForm.append(status);
    contactForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const button = $('button[type="submit"]', contactForm);
      const originalText = button?.textContent;
      if (button) { button.disabled = true; button.textContent = "Envoi…"; }
      status.textContent = "";
      status.className = "form-status";
      try {
        const payload = Object.fromEntries(new FormData(contactForm).entries());
        const response = await fetch("/api/contact", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || "L'envoi a échoué.");
        status.textContent = "Merci ! Votre message a bien été envoyé.";
        status.classList.add("success");
        contactForm.reset();
      } catch (error) {
        status.textContent = error.message || "Impossible d'envoyer le message. Réessayez plus tard.";
        status.classList.add("error");
      } finally {
        if (button) { button.disabled = false; button.textContent = originalText || "Envoyer"; }
      }
    });
  }
})();
