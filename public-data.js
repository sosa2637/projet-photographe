/* Synchronisation des contenus publics avec Supabase.
   Seuls les contenus explicitement publiés dans l'administration sont affichés. */
(() => {
  "use strict";
  const config = window.PHOTOGRAPHY_CONFIG || {};
  const supabase = window.supabase;
  const client = supabase?.createClient && config.supabaseUrl && config.supabasePublishableKey
    ? supabase.createClient(config.supabaseUrl, config.supabasePublishableKey)
    : null;

  const text = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = value || "";
    return node;
  };
  const message = (container, value, isError = false) => {
    if (!container) return;
    container.replaceChildren(text("p", "public-data-message" + (isError ? " is-error" : ""), value));
  };
  const safeImage = (image, fallback) => {
    image.addEventListener("error", () => {
      image.removeAttribute("src");
      image.classList.add("image-unavailable");
      image.alt = fallback || "Photographie momentanément indisponible";
      image.closest(".public-photo-card, .service-card")?.classList.add("has-image-error");
    }, { once: true });
  };
  const categoryLabels = { portrait: "Portrait", art: "Artistique", other: "Autres séries" };

  async function loadPortfolio() {
    const gallery = document.querySelector("#publicPhotoGallery");
    const filtersHost = document.querySelector("#portfolioFilters");
    const count = document.querySelector("#portfolioCount");
    if (!gallery || !client) {
      if (gallery) message(gallery, "La galerie est momentanément indisponible. Veuillez réessayer plus tard.", true);
      return;
    }

    const [{ data: albums, error: albumsError }, { data, error }] = await Promise.all([
      client.from("photo_albums").select("id,title,slug,sort_order").eq("is_published", true).order("sort_order", { ascending: true }),
      client.from("photos").select("id,title,category,image_url,alt_text,album_id,sort_order,created_at")
        .eq("is_published", true).order("sort_order", { ascending: true }).order("created_at", { ascending: false })
    ]);
    if (error || albumsError) {
      message(gallery, "Impossible de charger la galerie pour le moment. Veuillez réessayer plus tard.", true);
      if (count) count.textContent = "Galerie indisponible";
      return;
    }

    const photos = (data || []).filter(photo => photo.image_url);
    const albumById = new Map((albums || []).map(album => [album.id, album]));
    if (count) count.textContent = photos.length + (photos.length > 1 ? " photographies" : " photographie");
    if (!photos.length) {
      message(gallery, "La galerie est en préparation. Les photographies apparaîtront ici dès leur publication dans l’espace d’administration.");
      if (filtersHost) filtersHost.replaceChildren();
      return;
    }

    gallery.replaceChildren();
    const usedAlbums = new Set(photos.map(photo => photo.album_id).filter(Boolean));
    const visibleAlbums = (albums || []).filter(album => usedAlbums.has(album.id));
    const filters = [];
    if (filtersHost) {
      filtersHost.replaceChildren();
      const addFilter = (label, value, active = false) => {
        const button = text("button", "portfolio-filter" + (active ? " is-active" : ""), label);
        button.type = "button";
        button.dataset.albumFilter = value;
        button.setAttribute("aria-pressed", String(active));
        filtersHost.append(button);
        filters.push(button);
      };
      addFilter("Tout voir", "all", true);
      visibleAlbums.forEach(album => addFilter(album.title, album.id));
    }

    photos.forEach(photo => {
      const image = document.createElement("img");
      image.src = photo.image_url;
      image.alt = photo.alt_text || photo.title || "Photographie de Delor Maxime";
      image.title = photo.title || albumById.get(photo.album_id)?.title || "Delor Maxime Photographe";
      image.loading = "lazy";
      image.decoding = "async";
      image.dataset.albumId = photo.album_id || "";
      image.dataset.photoId = photo.id;
      image.tabIndex = 0;
      image.setAttribute("role", "button");
      image.setAttribute("aria-label", "Agrandir : " + image.alt);
      safeImage(image);
      gallery.append(image);
    });

    let activeAlbum = "all";
    const visibleImages = () => [...gallery.querySelectorAll("img")].filter(image => !image.hidden && image.getAttribute("src"));
    const updateCount = () => {
      const visible = visibleImages().length;
      if (count) count.textContent = visible + (visible > 1 ? " photographies" : " photographie");
    };
    filters.forEach(button => button.addEventListener("click", () => {
      activeAlbum = button.dataset.albumFilter || "all";
      filters.forEach(item => {
        const active = item === button;
        item.classList.toggle("is-active", active);
        item.setAttribute("aria-pressed", String(active));
      });
      [...gallery.querySelectorAll("img")].forEach(image => {
        image.hidden = activeAlbum !== "all" && image.dataset.albumId !== activeAlbum;
      });
      updateCount();
    }));

    const lightbox = document.querySelector("#lightbox");
    const lightboxImage = document.querySelector("#lightboxImg");
    if (!lightbox || !lightboxImage) return;
    let index = 0;
    const show = next => {
      const visible = visibleImages();
      if (!visible.length) return;
      index = (next + visible.length) % visible.length;
      lightboxImage.src = visible[index].currentSrc || visible[index].src;
      lightboxImage.alt = visible[index].alt;
    };
    const close = () => {
      lightbox.style.display = "none";
      lightbox.setAttribute("aria-hidden", "true");
      document.body.classList.remove("lightbox-open");
    };
    const open = image => {
      const visible = visibleImages();
      const position = visible.indexOf(image);
      if (position < 0) return;
      show(position);
      lightbox.style.display = "flex";
      lightbox.setAttribute("aria-hidden", "false");
      document.body.classList.add("lightbox-open");
      document.querySelector("#lightboxClose")?.focus();
    };
    gallery.addEventListener("click", event => {
      const image = event.target.closest("img");
      if (image) open(image);
    });
    gallery.addEventListener("keydown", event => {
      if ((event.key === "Enter" || event.key === " ") && event.target.matches("img")) {
        event.preventDefault();
        open(event.target);
      }
    });
    document.querySelector("#lightboxClose")?.addEventListener("click", close);
    document.querySelector("#prevImg")?.addEventListener("click", () => show(index - 1));
    document.querySelector("#nextImg")?.addEventListener("click", () => show(index + 1));
    lightbox.addEventListener("click", event => { if (event.target === lightbox) close(); });
    document.addEventListener("keydown", event => {
      if (lightbox.getAttribute("aria-hidden") !== "false") return;
      if (event.key === "Escape") close();
      if (event.key === "ArrowLeft") show(index - 1);
      if (event.key === "ArrowRight") show(index + 1);
    });
  }

  async function loadServices() {
    const container = document.querySelector("#publicServices");
    if (!container) return;
    if (!client) { message(container, "Les services sont momentanément indisponibles.", true); return; }
    const { data, error } = await client.from("services")
      .select("id,title,slug,description,sort_order")
      .eq("is_published", true).order("sort_order", { ascending: true });
    if (error) { message(container, "Impossible de charger les services pour le moment.", true); return; }
    if (!data?.length) { message(container, "Les prestations seront présentées ici prochainement."); return; }
    container.replaceChildren();
    const serviceImages = {
      portraits: "P1.jpg",
      mariages: "31.jpg",
      evenements: "33.jpg",
      "seances-creatives": "A2.jpg",
      "photos-corporatives": "P3.jpg",
      "retouches-professionnelles": "P4.jpg"
    };
    const fallbackImages = ["P5.jpg", "P6.jpg", "32.jpg", "34.jpg"];
    data.forEach((service, index) => {
      const article = text("article", "service-card");
      const number = String(index + 1).padStart(2, "0");
      const imageWrap = text("div", "service-card-image");
      const image = document.createElement("img");
      const imageFile = serviceImages[service.slug] || fallbackImages[index % fallbackImages.length];
      image.src = "image/" + imageFile;
      image.alt = service.title + " — photographie par Delor Maxime";
      image.loading = "lazy"; image.decoding = "async";
      safeImage(image);
      imageWrap.append(image);
      article.append(imageWrap, text("span", "service-number", number + " / PHOTOGRAPHIE"));
      article.append(text("h2", "services-h3", service.title));
      article.append(text("p", "services-p", service.description || ""));
      const link = document.createElement("a");
      link.className = "text-link";
      link.href = "rendez-vous.html";
      link.textContent = "Parler de votre projet ↗";
      article.append(link);
      container.append(article);
    });
  }

  async function loadTestimonials() {
    const container = document.querySelector("#publicTestimonials");
    if (!container) return;
    if (!client) { message(container, "Les témoignages sont momentanément indisponibles.", true); return; }
    const { data, error } = await client.from("testimonials")
      .select("id,client_name,context,quote,sort_order,created_at")
      .eq("is_published", true).order("sort_order", { ascending: true })
      .order("created_at", { ascending: false });
    if (error) { message(container, "Impossible de charger les témoignages pour le moment.", true); return; }
    if (!data?.length) { message(container, "Les témoignages vérifiés seront affichés ici prochainement."); return; }
    container.replaceChildren();
    data.forEach(item => {
      const article = text("article", "testimonial-card");
      article.append(text("span", "testimonial-quote-mark", "“"));
      const content = text("div", "testimonial-content");
      content.append(text("p", "testimonial-text", item.quote));
      const person = text("div", "testimonial-person");
      person.append(text("h3", "", item.client_name), text("span", "testimonial-category", item.context || "Témoignage client"));
      content.append(person);
      article.append(content);
      container.append(article);
    });
  }

  loadPortfolio();
  loadServices();
  loadTestimonials();
})();
