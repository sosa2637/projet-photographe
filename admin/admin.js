(() => {
  "use strict";
  const CONFIG = window.PHOTOGRAPHY_CONFIG || {};
  const client = window.supabase?.createClient(CONFIG.supabaseUrl, CONFIG.supabasePublishableKey);
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const authScreen = $("#authScreen"), adminShell = $("#adminShell");
  const notice = $("#notice");
  const setNotice = (message, error = false) => {
    notice.textContent = message;
    notice.hidden = !message;
    notice.classList.toggle("error", error);
  };
  const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, char => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[char]);
  const formatDate = (value) => value ? new Date(value + (value.length === 10 ? "T12:00:00" : "")).toLocaleDateString("fr-CA") : "—";
  const statusLabel = {pending:"En attente",contacted:"Contacté",confirmed:"Confirmé",completed:"Terminé",cancelled:"Annulé"};
  let currentView = "overview";

  if (!client) {
    $("#authMessage").textContent = "La configuration Supabase est indisponible. Rechargez la page.";
    $("#loginButton").disabled = true;
    return;
  }

  async function checkAdmin(session) {
    if (!session) {
      authScreen.hidden = false;
      adminShell.hidden = true;
      return;
    }
    $("#userEmail").textContent = session.user.email || "Administrateur";
    const { data, error } = await client.from("admin_users").select("user_id,email").eq("user_id", session.user.id).maybeSingle();
    if (error || !data) {
      await client.auth.signOut();
      authScreen.hidden = false;
      adminShell.hidden = true;
      $("#authMessage").textContent = "Ce compte n'est pas encore autorisé. Demandez l'activation de votre accès administrateur.";
      return;
    }
    authScreen.hidden = true;
    adminShell.hidden = false;
    await loadAll();
  }

  $("#loginForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = $("#loginEmail").value.trim();
    const button = $("#loginButton");
    button.disabled = true;
    button.textContent = "Envoi du lien…";
    $("#authMessage").textContent = "";
    try {
      const { error } = await client.auth.signInWithOtp({
        email,
        options: {
          // Use the stable Vercel branch alias so magic links survive new Preview deployments.
          emailRedirectTo: new URL("/admin/", CONFIG.adminRedirectUrl || window.location.origin).toString(),
          shouldCreateUser: false
        }
      });
      if (error) throw error;
      $("#authMessage").textContent = "Lien sécurisé envoyé. Consultez votre boîte courriel et ouvrez le lien sur cet appareil.";
    } catch (error) {
      $("#authMessage").textContent = error.message || "Impossible d'envoyer le lien.";
    } finally {
      button.disabled = false;
      button.textContent = "Recevoir mon lien sécurisé";
    }
  });

  $("#logoutButton").addEventListener("click", async () => {
    await client.auth.signOut();
    window.location.reload();
  });

  client.auth.onAuthStateChange((_event, session) => {
    if (session) setTimeout(() => checkAdmin(session), 0);
  });

  $$(".nav-item").forEach(button => button.addEventListener("click", () => showView(button.dataset.view)));
  $$("[data-go]").forEach(button => button.addEventListener("click", () => showView(button.dataset.go)));

  function showView(view) {
    currentView = view;
    $$(".view").forEach(section => section.classList.toggle("active", section.id === "view-" + view));
    $$(".nav-item").forEach(button => button.classList.toggle("active", button.dataset.view === view));
    const titles = {overview:"Vue d'ensemble",albums:"Albums photo",photos:"Photographies","photo-ai":"Assistant IA photo",bookings:"Réservations",services:"Services",testimonials:"Témoignages"};
    $("#viewTitle").textContent = titles[view] || "Administration";
    if (view === "albums") loadAlbums();
    if (view === "photos") { loadAlbums(); loadPhotos(); }
    if (view === "photo-ai") loadPhotoAssistantLibrary();
    if (view === "bookings") loadBookings();
    if (view === "services") loadServices();
    if (view === "testimonials") loadTestimonials();
  }

  async function loadAll() {
    await Promise.all([loadAlbums(), loadPhotos(), loadBookings(), loadServices(), loadTestimonials()]);
    await loadOverview();
  }

  function renderDashboardCharts(bookings){
    const now=new Date(),months=[];
    for(let i=5;i>=0;i--){const date=new Date(now.getFullYear(),now.getMonth()-i,1);months.push({year:date.getFullYear(),month:date.getMonth(),label:date.toLocaleDateString("fr-CA",{month:"short"}),count:0});}
    bookings.forEach(item=>{if(!item.created_at)return;const date=new Date(item.created_at);const slot=months.find(m=>m.year===date.getFullYear()&&m.month===date.getMonth());if(slot)slot.count++;});
    const max=Math.max(1,...months.map(m=>m.count));
    $("#bookingTrend").innerHTML='<div class="trend-bars">'+months.map(m=>'<div class="trend-column"><strong>'+m.count+'</strong><div class="trend-track"><span style="height:'+Math.max(m.count?8:2,m.count/max*100)+'%"></span></div><small>'+escapeHtml(m.label)+'</small></div>').join("")+'</div><p class="chart-caption">Demandes reçues par mois, selon leur date de création</p>';
    const counts=Object.keys(statusLabel).map(key=>({key,label:statusLabel[key],count:bookings.filter(item=>item.status===key).length}));
    const total=bookings.length||1;
    $("#bookingStatusSummary").innerHTML=counts.map(item=>'<div class="status-summary-row"><div><span>'+escapeHtml(item.label)+'</span><strong>'+item.count+'</strong></div><div class="status-track"><span class="status-fill status-'+item.key+'" style="width:'+(item.count/total*100)+'%"></span></div></div>').join("");
  }
  async function loadOverview(){
    const [photos,bookings,services,albums]=await Promise.all([
      client.from("photos").select("id",{count:"exact",head:true}).eq("is_published",true),
      client.from("booking_requests").select("id,created_at,status,full_name,email,session_type,preferred_date").order("created_at",{ascending:false}),
      client.from("services").select("id",{count:"exact",head:true}).eq("is_published",true),
      client.from("photo_albums").select("id",{count:"exact",head:true}).eq("is_published",true)
    ]);
    $("#statPhotos").textContent=photos.count??"—";
    const bookingData=bookings.error?[]:(bookings.data||[]);
    $("#statTotalBookings").textContent=bookings.error?"—":bookingData.length;
    $("#statBookings").textContent=bookings.error?"—":bookingData.filter(item=>item.status==="pending").length;
    $("#statConfirmed").textContent=bookings.error?"—":bookingData.filter(item=>item.status==="confirmed").length;
    $("#statServices").textContent=services.count??"—";
    $("#statAlbums").textContent=albums.count??"—";
    if(bookings.error){$("#recentBookings").innerHTML='<p class="empty-state">Impossible de charger les demandes.</p>';$("#bookingTrend").innerHTML='<p class="empty-state">Statistiques indisponibles.</p>';$("#bookingStatusSummary").innerHTML='<p class="empty-state">Statistiques indisponibles.</p>';return;}
    renderDashboardCharts(bookingData);
    $("#recentBookings").innerHTML=bookingData.length?bookingData.slice(0,5).map(item=>'<div class="simple-row"><div><strong>'+escapeHtml(item.full_name)+'</strong><small>'+escapeHtml(item.session_type)+' · '+formatDate(item.preferred_date)+'</small></div><span class="draft">'+escapeHtml(statusLabel[item.status]||item.status)+'</span></div>').join(""):'<p class="empty-state">Aucune demande pour le moment.</p>';
  }

  let photoAlbums = [];
  function openEditorModal({title,fields,initial,onSave}) {
    let modal=$("#contentEditorModal");
    if(!modal){
      modal=document.createElement("div");modal.id="contentEditorModal";modal.className="editor-modal";
      modal.innerHTML='<div class="editor-modal-backdrop" data-modal-close></div><section class="editor-modal-card" role="dialog" aria-modal="true" aria-labelledby="editorModalTitle"><button type="button" class="editor-modal-close" data-modal-close aria-label="Fermer">×</button><p class="eyebrow">GESTION DU CONTENU</p><h2 id="editorModalTitle"></h2><form id="contentEditorForm" class="editor-modal-form"></form></section>';
      document.body.append(modal);modal.addEventListener("click",event=>{if(event.target.closest("[data-modal-close]"))modal.hidden=true;});
      document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!modal.hidden)modal.hidden=true;});
    }
    $("#editorModalTitle",modal).textContent=title;const form=$("#contentEditorForm",modal);
    form.innerHTML=fields.map(field=>{
      const value=initial[field.name]??"";const wide=field.wide?" field-wide":"";
      if(field.type==="select")return '<div class="field'+wide+'"><label for="modal_'+field.name+'">'+escapeHtml(field.label)+'</label><select id="modal_'+field.name+'" name="'+field.name+'">'+field.options.map(option=>'<option value="'+escapeHtml(option.value)+'" '+(String(value)===String(option.value)?"selected":"")+'>'+escapeHtml(option.label)+'</option>').join("")+'</select></div>';
      if(field.type==="checkbox")return '<label class="check-field field-wide"><input type="checkbox" name="'+field.name+'" '+(value?"checked":"")+'> '+escapeHtml(field.label)+'</label>';
      const control=field.type==="textarea"?'<textarea id="modal_'+field.name+'" name="'+field.name+'" rows="4" maxlength="'+(field.maxlength||1000)+'">'+escapeHtml(value)+'</textarea>':'<input id="modal_'+field.name+'" name="'+field.name+'" type="'+(field.type||"text")+'" value="'+escapeHtml(value)+'" '+(field.required?"required":"")+' maxlength="'+(field.maxlength||500)+'">';
      return '<div class="field'+wide+'"><label for="modal_'+field.name+'">'+escapeHtml(field.label)+'</label>'+control+'</div>';
    }).join("")+'<div class="editor-modal-actions field-wide"><button type="button" class="small-btn" data-modal-close>Annuler</button><button type="submit" class="primary-btn">Enregistrer les modifications</button></div>';
    modal.hidden=false;form.onsubmit=async event=>{event.preventDefault();const submit=form.querySelector('[type="submit"]');submit.disabled=true;submit.textContent="Enregistrement…";try{const values=Object.fromEntries(new FormData(form).entries());fields.filter(field=>field.type==="checkbox").forEach(field=>values[field.name]=form.elements[field.name].checked);if(await onSave(values))modal.hidden=true;}catch(error){setNotice(error.message||"Une erreur est survenue.",true);}finally{submit.disabled=false;submit.textContent="Enregistrer les modifications";}};form.querySelector("input,select,textarea")?.focus();
  }

  async function loadAlbums() {
    const {data,error} = await client.from("photo_albums").select("*").order("sort_order").order("created_at",{ascending:false});
    if(error){setNotice(error.message,true);return;}
    photoAlbums = data || [];
    $("#albumCount").textContent = photoAlbums.length;
    const albumSelect = $("#photoAlbum");
    if(albumSelect){
      const selected = albumSelect.value;
      albumSelect.innerHTML = '<option value="">Sans album</option>' + photoAlbums.map(album=>'<option value="'+escapeHtml(album.id)+'">'+escapeHtml(album.title)+'</option>').join("");
      if(photoAlbums.some(album=>album.id===selected)) albumSelect.value=selected;
    }
    $("#albumList").innerHTML = photoAlbums.length
      ? photoAlbums.map(album => `
          <div class="simple-row album-row">
            <div class="album-info">
              ${album.cover_image_url
                ? `<img src="${escapeHtml(album.cover_image_url)}" alt="" loading="lazy">`
                : '<span class="album-placeholder">DM</span>'}
              <div>
                <strong>${escapeHtml(album.title)}</strong>
                <small>${escapeHtml(album.slug)} · ${album.is_published
                  ? '<span class="published">Publié</span>'
                  : '<span class="draft">Brouillon</span>'}</small>
                <small>${escapeHtml(album.description || "Aucune description")}</small>
              </div>
            </div>
            <div class="album-actions">
              <button class="small-btn" data-album-edit="${escapeHtml(album.id)}">Modifier</button>
              <button class="small-btn" data-album-toggle="${escapeHtml(album.id)}" data-published="${album.is_published}">${album.is_published ? "Dépublier" : "Publier"}</button>
              <button class="small-btn danger" data-album-delete="${escapeHtml(album.id)}">Supprimer</button>
            </div>
          </div>`).join("")
      : '<p class="empty-state">Aucun album pour le moment. Créez votre première collection.</p>';
    $$("[data-album-toggle]").forEach(button=>button.addEventListener("click",async()=>{
      const {error}=await client.from("photo_albums").update({is_published:button.dataset.published!=="true"}).eq("id",button.dataset.albumToggle);
      if(error)setNotice(error.message,true);else{setNotice("Visibilité de l’album mise à jour.");await loadAlbums();}
    }));
    $$("[data-album-edit]").forEach(button=>button.addEventListener("click",()=>{
      const album=photoAlbums.find(item=>item.id===button.dataset.albumEdit);if(!album)return;
      openEditorModal({title:"Modifier l’album",initial:album,fields:[
        {name:"title",label:"Nom de l’album",required:true,maxlength:120},
        {name:"slug",label:"Identifiant URL",required:true,maxlength:140},
        {name:"description",label:"Description",type:"textarea",wide:true,maxlength:500},
        {name:"cover_image_url",label:"URL de couverture",type:"url",wide:true}
      ],onSave:async values=>{
        const slug=values.slug.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
        if(!values.title.trim()||!slug){setNotice("Le nom et l’identifiant de l’album sont obligatoires.",true);return false;}
        const {error}=await client.from("photo_albums").update({title:values.title.trim(),slug,description:values.description.trim()||null,cover_image_url:values.cover_image_url.trim()||null}).eq("id",album.id);
        if(error){setNotice(error.message,true);return false;}setNotice("Album modifié.");await loadAlbums();return true;
      }});
    }));
    $$("[data-album-delete]").forEach(button=>button.addEventListener("click",async()=>{
      const {count,error:countError}=await client.from("photos").select("id",{count:"exact",head:true}).eq("album_id",button.dataset.albumDelete);
      if(countError){setNotice(countError.message,true);return;}
      if(count>0){setNotice("Cet album contient "+count+" photographie(s). Retirez-les de l’album avant de le supprimer.",true);return;}
      if(!window.confirm("Supprimer cet album ?"))return;
      const {error}=await client.from("photo_albums").delete().eq("id",button.dataset.albumDelete);
      if(error)setNotice(error.message,true);else{setNotice("Album supprimé.");await loadAlbums();}
    }));
  }

  $("#albumForm").addEventListener("submit",async event=>{
    event.preventDefault();const formElement=event.currentTarget;const form=new FormData(formElement);
    const title=String(form.get("title")||"").trim();
    const slug=String(form.get("slug")||"").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
    if(!slug){setNotice("Identifiant URL invalide.",true);return;}
    const {error}=await client.from("photo_albums").insert({title,slug,description:String(form.get("description")||"").trim()||null,cover_image_url:String(form.get("cover_image_url")||"").trim()||null,is_published:form.get("is_published")==="on"});
    if(error)setNotice(error.message,true);else{formElement.reset();setNotice("Album créé.");await loadAlbums();}
  });


  function filterPhotoCards() {
    const query=($("#photoSearch")?.value||"").trim().toLocaleLowerCase("fr");
    const category=$("#photoCategoryFilter")?.value||"";
    const status=$("#photoStatusFilter")?.value||"";
    let visible=0;
    $(".photo-card").forEach(card=>{
      const matchesText=(card.dataset.search||"").toLocaleLowerCase("fr").includes(query);
      const matchesCategory=!category||card.dataset.category===category;
      const matchesStatus=!status||card.dataset.published===status;
      const show=matchesText&&matchesCategory&&matchesStatus;
      card.hidden=!show;if(show)visible++;
      card.draggable=!query&&!category&&!status;
    });
    const count=$("#photoVisibleCount");if(count)count.textContent=visible+" affichée"+(visible>1?"s":"");
    const grid=$("#photoGrid");if(grid)grid.classList.toggle("is-filtered",!!(query||category||status));
  }
  ["photoSearch","photoCategoryFilter","photoStatusFilter"].forEach(id=>{
    const control=$("#"+id);if(control)control.addEventListener(id==="photoSearch"?"input":"change",filterPhotoCards);
  });

  async function loadPhotos() {
    const {data,error} = await client.from("photos").select("*").order("sort_order").order("created_at",{ascending:false});
    if (error) { setNotice(error.message,true); return; }
    $("#photoCount").textContent = data.length;
    $("#photoGrid").innerHTML = data.length
      ? data.map(photo => `
          <article class="photo-card" data-id="${escapeHtml(photo.id)}"
            data-search="${escapeHtml((photo.title || "") + " " + (photo.category || ""))}"
            data-category="${escapeHtml(photo.category || "")}"
            data-published="${String(!!photo.is_published)}" draggable="true">
            <img src="${escapeHtml(photo.image_url)}" alt="${escapeHtml(photo.alt_text || photo.title || "")}" loading="lazy">
            <div class="photo-card-body">
              <label class="photo-select-label">
                <input type="checkbox" class="photo-select" value="${escapeHtml(photo.id)}" aria-label="Sélectionner ${escapeHtml(photo.title || "cette photographie")}"> Sélectionner
              </label>
              <h3>${escapeHtml(photo.title || "Sans titre")}</h3>
              <span class="photo-meta">${escapeHtml(photo.category || "")} · <span class="${photo.is_published ? "published" : "draft"}">${photo.is_published ? "Publié" : "Brouillon"}</span></span>
              <div class="photo-actions">
                <button class="small-btn" data-photo-edit="${escapeHtml(photo.id)}">Modifier</button>
                <button class="small-btn" data-photo-toggle="${escapeHtml(photo.id)}" data-published="${photo.is_published}">${photo.is_published ? "Dépublier" : "Publier"}</button>
                <button class="small-btn danger" data-photo-delete="${escapeHtml(photo.id)}">Supprimer</button>
              </div>
            </div>
          </article>`).join("")
      : '<p class="empty-state">Aucune photographie enregistrée. Ajoutez votre première image ci-dessus.</p>';
      '<p class="empty-state">Aucune photographie enregistrée. Ajoutez votre première image ci-dessus.</p>';
    filterPhotoCards();
    updatePhotoBulkControls();
    $(".photo-select").forEach(input=>input.addEventListener("change",updatePhotoBulkControls));
    $("[data-photo-edit]").forEach(button=>button.addEventListener("click",()=>{
      const photo=data.find(item=>item.id===button.dataset.photoEdit);if(!photo)return;
      openEditorModal({title:"Modifier la photographie",initial:{...photo,album_id:photo.album_id||""},fields:[
        {name:"title",label:"Titre",required:true,maxlength:120},
        {name:"alt_text",label:"Texte alternatif",maxlength:180},
        {name:"category",label:"Catégorie",type:"select",options:[{value:"portrait",label:"Portrait"},{value:"art",label:"Artistique"},{value:"other",label:"Autres séries"}]},
        {name:"album_id",label:"Album associé",type:"select",wide:true,options:[{value:"",label:"Sans album"},...photoAlbums.map(album=>({value:album.id,label:album.title}))]},
        {name:"sort_order",label:"Ordre d’affichage",type:"number"}
      ],onSave:async values=>{
        const order=Number(values.sort_order);if(!Number.isInteger(order)){setNotice("L’ordre doit être un nombre entier.",true);return false;}
        const {error}=await client.from("photos").update({title:values.title.trim(),alt_text:values.alt_text.trim()||values.title.trim(),category:values.category,album_id:values.album_id||null,sort_order:order}).eq("id",photo.id);
        if(error){setNotice(error.message,true);return false;}setNotice("Photographie modifiée.");await loadPhotos();return true;
      }});
    }));
    $$("[data-photo-toggle]").forEach(button => button.addEventListener("click", async () => {
      const {error} = await client.from("photos").update({is_published:button.dataset.published!=="true"}).eq("id",button.dataset.photoToggle);
      if(error) setNotice(error.message,true); else {setNotice("Visibilité mise à jour."); await loadPhotos(); await loadOverview();}
    }));
    let draggedCard = null;
    $(".photo-card[draggable='true']").forEach(card => {
      card.addEventListener("dragstart", event => { draggedCard=card; card.classList.add("is-dragging"); event.dataTransfer.effectAllowed="move"; event.dataTransfer.setData("text/plain",card.dataset.id); });
      card.addEventListener("dragend", async () => {
        card.classList.remove("is-dragging"); $$(".photo-card").forEach(item=>item.classList.remove("drop-target"));
        if(!draggedCard)return;
        const ordered=$$(".photo-card").map((item,index)=>({id:item.dataset.id,sort_order:index+1})); draggedCard=null;
        const results=await Promise.all(ordered.map(item=>client.from("photos").update({sort_order:item.sort_order}).eq("id",item.id)));
        const failed=results.find(result=>result.error);
        if(failed){setNotice(failed.error.message,true);await loadPhotos();}else setNotice("Ordre des photographies enregistré.");
      });
      card.addEventListener("dragover",event=>{event.preventDefault();if(!draggedCard||draggedCard===card)return;const b=card.getBoundingClientRect();card.parentNode.insertBefore(draggedCard,event.clientY>b.top+b.height/2?card.nextSibling:card);card.classList.add("drop-target");});
      card.addEventListener("dragleave",()=>card.classList.remove("drop-target"));
      card.addEventListener("drop",event=>event.preventDefault());
    });
    $$("[data-photo-delete]").forEach(button => button.addEventListener("click", async () => {
      if(!window.confirm("Supprimer cette photographie de la galerie ?")) return;
      const {error} = await client.from("photos").delete().eq("id",button.dataset.photoDelete);
      if(error) setNotice(error.message,true); else {setNotice("Photographie supprimée."); await loadPhotos(); await loadOverview();}
    }));
  }


  function selectedPhotoIds(){return $$(".photo-select:checked").map(input=>input.value);}
  function updatePhotoBulkControls(){
    const selected=selectedPhotoIds(),visible=$$(".photo-card").filter(card=>card.style.display!=="none");
    const count=$("#photoSelectionCount");if(count)count.textContent=selected.length+" sélectionnée(s)";
    ["photoBulkPublish","photoBulkUnpublish","photoBulkDelete"].forEach(id=>{const button=$("#"+id);if(button)button.disabled=!selected.length;});
    const selectAll=$("#photoSelectVisible");if(selectAll){selectAll.checked=visible.length>0&&visible.every(card=>card.querySelector(".photo-select")?.checked);selectAll.indeterminate=visible.some(card=>card.querySelector(".photo-select")?.checked)&&!selectAll.checked;}
  }
  $("#photoSelectVisible")?.addEventListener("change",event=>{
    $$(".photo-card").filter(card=>card.style.display!=="none").forEach(card=>{const checkbox=card.querySelector(".photo-select");if(checkbox)checkbox.checked=event.target.checked;});
    updatePhotoBulkControls();
  });
  async function runPhotoBulkAction(action){
    const ids=selectedPhotoIds();if(!ids.length)return;
    const prompt=action==="delete"?"Supprimer définitivement "+ids.length+" photographie(s) ? Cette action est irréversible.":(action==="publish"?"Publier ":"Dépublier ")+ids.length+" photographie(s) ?";
    if(!window.confirm(prompt))return;
    const updates=action==="publish"?{is_published:true}:action==="unpublish"?{is_published:false}:null;
    const results=await Promise.all(ids.map(id=>updates?client.from("photos").update(updates).eq("id",id):client.from("photos").delete().eq("id",id)));
    const failed=results.find(result=>result.error);
    if(failed){setNotice("Certaines opérations ont échoué : "+failed.error.message,true);await loadPhotos();return;}
    setNotice(ids.length+" photographie(s) "+(action==="delete"?"supprimée(s)":action==="publish"?"publiée(s)":"dépubliée(s)")+".");
    await loadPhotos();await loadOverview();
  }
  $("#photoBulkPublish")?.addEventListener("click",()=>runPhotoBulkAction("publish"));
  $("#photoBulkUnpublish")?.addEventListener("click",()=>runPhotoBulkAction("unpublish"));
  $("#photoBulkDelete")?.addEventListener("click",()=>runPhotoBulkAction("delete"));
  const photoFileInput=$("#photoFile");
  if(photoFileInput){
    const preview=document.createElement("div");preview.className="upload-preview";
    preview.innerHTML='<img alt="Aperçu de la photo sélectionnée" hidden><span>Aperçu de la photographie</span>';
    photoFileInput.closest(".field")?.append(preview);
    const previewImage=preview.querySelector("img");let previewUrl=null;
    photoFileInput.addEventListener("change",()=>{if(previewUrl)URL.revokeObjectURL(previewUrl);const file=photoFileInput.files?.[0];if(!file){previewImage.hidden=true;preview.querySelector("span").textContent="Aperçu de la photographie";return;}previewUrl=URL.createObjectURL(file);previewImage.src=previewUrl;previewImage.hidden=false;preview.querySelector("span").textContent=file.name;});
  }


  function titleFromFileName(fileName){
    const base=fileName.replace(/\.[^.]+$/,"").replace(/[_-]+/g," ").replace(/\s+/g," ").trim();
    return base.replace(/(^|\s)\p{L}/gu,letter=>letter.toLocaleUpperCase("fr")).slice(0,120)||"Nouvelle photographie";
  }
  function setPhotoUploadProgress(done,total,fileName,percent){
    const wrap=$("#photoUploadProgress");if(!wrap)return;
    wrap.hidden=false;$("#photoUploadLabel").textContent="Téléversement en cours";
    $("#photoUploadPercent").textContent=Math.round(percent)+" %";
    $("#photoUploadProgressBar").style.width=Math.max(0,Math.min(100,percent))+"%";
    $("#photoUploadDetail").textContent=(done+1)+" / "+total+" — "+fileName;
  }
  async function uploadPhotoFile(file,token,onProgress){
    const signatureResponse=await fetch("/api/cloudinary-signature",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+token},body:JSON.stringify({})});
    const signature=await signatureResponse.json().catch(()=>({}));
    if(!signatureResponse.ok)throw new Error(signature.error||"Impossible d’autoriser le téléversement.");
    const data=new FormData();data.append("file",file);data.append("api_key",signature.api_key);data.append("timestamp",String(signature.timestamp));data.append("folder",signature.folder);data.append("signature",signature.signature);
    return await new Promise((resolve,reject)=>{
      const xhr=new XMLHttpRequest();xhr.open("POST","https://api.cloudinary.com/v1_1/"+encodeURIComponent(signature.cloud_name)+"/image/upload");
      xhr.upload.onprogress=event=>{if(event.lengthComputable)onProgress(event.loaded/event.total*100);};
      xhr.onload=()=>{let result={};try{result=JSON.parse(xhr.responseText||"{}");}catch{}if(xhr.status>=200&&xhr.status<300)resolve(result);else reject(new Error(result.error?.message||"Le téléversement Cloudinary a échoué."));};
      xhr.onerror=()=>reject(new Error("Erreur réseau pendant le téléversement."));
      xhr.send(data);
    });
  }
  $("#photoForm").addEventListener("submit",async event=>{
    event.preventDefault();
    const formElement=event.currentTarget,form=new FormData(formElement);
    const files=Array.from($("#photoFile").files||[]),existingUrl=String(form.get("image_url")||"").trim();
    const titleOverride=String(form.get("title")||"").trim(),altOverride=String(form.get("alt_text")||"").trim();
    const submitButton=formElement.querySelector('button[type="submit"]');
    if(!files.length&&!existingUrl){setNotice("Choisissez au moins une image ou fournissez une URL Cloudinary.",true);return;}
    if(files.some(file=>!["image/jpeg","image/png","image/webp","image/avif"].includes(file.type))){setNotice("Un fichier utilise un format non accepté. Utilisez JPG, PNG, WebP ou AVIF.",true);return;}
    if(files.some(file=>file.size>10*1024*1024)){setNotice("Un fichier dépasse la limite de 10 Mo.",true);return;}
    if(existingUrl&&files.length){setNotice("Utilisez soit le téléversement de fichiers, soit une URL Cloudinary, pas les deux à la fois.",true);return;}
    submitButton.disabled=true;submitButton.textContent="Téléversement…";
    const progress=$("#photoUploadProgress");if(progress)progress.hidden=false;
    let success=0,errors=[];
    try{
      const {data:sessionData,error:sessionError}=await client.auth.getSession();
      if(sessionError||!sessionData.session?.access_token)throw new Error("Votre session administrateur a expiré. Reconnectez-vous.");
      const token=sessionData.session.access_token;
      const items=files.length?files:[null],total=items.length;
      for(let index=0;index<items.length;index++){
        const file=items[index];
        try{
          let imageUrl=existingUrl,publicId=String(form.get("cloudinary_public_id")||"").trim()||null;
          const generatedTitle=file?titleFromFileName(file.name):(titleOverride||"Photographie");
          if(file){
            if(!CONFIG.cloudinaryCloudName)throw new Error("La configuration Cloudinary est incomplète.");
            const uploaded=await uploadPhotoFile(file,token,percent=>setPhotoUploadProgress(index,total,file.name,(index/total*100)+(percent/total)));
            imageUrl=uploaded.secure_url;publicId=uploaded.public_id;
          }
          const title=titleOverride&&total===1?titleOverride:generatedTitle;
          const payload={title,album_id:String(form.get("album_id")||"").trim()||null,category:form.get("category"),image_url:imageUrl,alt_text:altOverride&&total===1?altOverride:(titleOverride&&total===1?titleOverride:"Photographie : "+title),cloudinary_public_id:publicId,is_published:form.get("is_published")==="on"};
          const {error}=await client.from("photos").insert(payload);if(error)throw error;
          success++;
          setPhotoUploadProgress(index+1,total,file?.name||"URL Cloudinary",((index+1)/total)*100);
        }catch(error){errors.push((file?.name||"URL Cloudinary")+": "+(error.message||"échec"));}
      }
      if(success){formElement.reset();await loadPhotos();await loadOverview();}
      if(errors.length)setNotice(success+" photo(s) ajoutée(s). Échecs : "+errors.join(" | "),true);
      else setNotice(success+" photo(s) ajoutée(s) à la bibliothèque.");
      if(progress){$("#photoUploadLabel").textContent=errors.length?"Téléversement terminé avec des erreurs":"Téléversement terminé";$("#photoUploadPercent").textContent=success+"/"+total;$("#photoUploadProgressBar").style.width="100%";}
    }catch(error){setNotice(error.message||"Impossible de téléverser les photographies.",true);}
    finally{submitButton.disabled=false;submitButton.textContent="Ajouter à la galerie";}
  });


  let photoAiRecords=[],photoAiCurrent=null;
  async function loadPhotoAssistantLibrary(){
    const {data,error}=await client.from("photos").select("id,title,category,image_url,alt_text,is_published").order("created_at",{ascending:false});
    if(error){setNotice(error.message,true);return;}
    photoAiRecords=data||[];renderPhotoAssistantLibrary();
    $("#photoAiAvailability").textContent="Service disponible lorsque AI_GATEWAY_API_KEY est configurée dans les variables Preview de Vercel.";
  }
  function renderPhotoAssistantLibrary(){
    const q=($("#photoAiSearch")?.value||"").toLocaleLowerCase("fr").trim();
    const items=photoAiRecords.filter(p=>[p.title,p.category].join(" ").toLocaleLowerCase("fr").includes(q));
    $("#photoAiCount").textContent=items.length+" / "+photoAiRecords.length;
    $("#photoAiLibrary").innerHTML=items.map(p=>'<article class="photo-ai-card"><img src="'+escapeHtml(p.image_url)+'" alt="'+escapeHtml(p.alt_text||p.title||"")+'" loading="lazy"><div><strong>'+escapeHtml(p.title||"Sans titre")+'</strong><small>'+escapeHtml(p.category||"")+' · '+(p.is_published?"Publié":"Brouillon")+'</small><button class="small-btn photo-ai-analyze" data-photo-ai="'+escapeHtml(p.id)+'" type="button">✧ Analyser avec l’IA</button></div></article>').join("")||'<p class="empty-state">Aucune photo trouvée.</p>';
    $("[data-photo-ai]").forEach(b=>b.addEventListener("click",()=>analyzePhotoWithAI(b.dataset.photoAi,b)));
  }
  $("#photoAiSearch")?.addEventListener("input",renderPhotoAssistantLibrary);
  $("#photoAiModal")?.addEventListener("click",e=>{if(e.target.closest("[data-photo-ai-close]"))$("#photoAiModal").hidden=true;});
  async function analyzePhotoWithAI(id,button){
    photoAiCurrent=photoAiRecords.find(p=>p.id===id);if(!photoAiCurrent)return;
    button.disabled=true;button.textContent="Analyse…";$("#photoAiModal").hidden=false;$("#photoAiResult").textContent="Analyse de la photographie…";
    try{
      const {data,error}=await client.auth.getSession();if(error||!data.session?.access_token)throw new Error("Session expirée. Reconnectez-vous.");
      const response=await fetch("/api/photo-assistant",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+data.session.access_token},body:JSON.stringify({imageUrl:photoAiCurrent.image_url,currentTitle:photoAiCurrent.title||"",category:photoAiCurrent.category||""})});
      const payload=await response.json().catch(()=>({}));if(!response.ok)throw new Error(payload.error||"Analyse impossible.");
      const s=payload.suggestions,k=Array.isArray(s.keywords)?s.keywords:[];
      $("#photoAiResult").innerHTML='<div class="photo-ai-result-grid"><div class="field field-wide"><label for="aiTitle">Titre proposé</label><input id="aiTitle" maxlength="120" value="'+escapeHtml(s.title)+'"></div><div class="field field-wide"><label for="aiAlt">Texte alternatif</label><input id="aiAlt" maxlength="180" value="'+escapeHtml(s.alt_text)+'"></div><div class="field field-wide"><label for="aiDescription">Description</label><textarea id="aiDescription" rows="4">'+escapeHtml(s.description)+'</textarea></div><div class="field field-wide"><label for="aiKeywords">Mots-clés</label><textarea id="aiKeywords" rows="2">'+escapeHtml(k.join(", "))+'</textarea></div></div><p class="field-hint">Le catalogue actuel enregistre le titre et le texte alternatif. La description et les mots-clés peuvent être copiés pour vos légendes.</p><div class="editor-modal-actions"><button type="button" class="small-btn" id="aiCopy">Copier description + mots-clés</button><button type="button" class="primary-btn" id="aiSave">Enregistrer titre + texte alternatif</button></div>';
      $("#aiSave").addEventListener("click",async()=>{const b=$("#aiSave"),title=$("#aiTitle").value.trim(),alt=$("#aiAlt").value.trim();if(!title||!alt){setNotice("Titre et texte alternatif requis.",true);return;}b.disabled=true;const result=await client.from("photos").update({title,alt_text:alt}).eq("id",photoAiCurrent.id);if(result.error){setNotice(result.error.message,true);b.disabled=false;return;}setNotice("Métadonnées enregistrées. La publication reste inchangée.");$("#photoAiModal").hidden=true;await loadPhotoAssistantLibrary();await loadPhotos();});
      $("#aiCopy").addEventListener("click",()=>{const t="Description : "+$("#aiDescription").value+"\nMots-clés : "+$("#aiKeywords").value;navigator.clipboard?.writeText(t).then(()=>setNotice("Description et mots-clés copiés."),()=>setNotice("Copie impossible.",true));});
    }catch(e){$("#photoAiResult").innerHTML='<p class="photo-ai-error">'+escapeHtml(e.message)+'</p>';}
    finally{button.disabled=false;button.textContent="✧ Analyser avec l’IA";}
  }

  let bookingRecords=[];
  let bookingMonth=new Date(new Date().getFullYear(),new Date().getMonth(),1);
  const bookingDateKey=value=>value?String(value).slice(0,10):"";
  function renderBookingCalendar(){
    const grid=$("#bookingCalendar");if(!grid)return;
    const year=bookingMonth.getFullYear(),month=bookingMonth.getMonth();
    $("#bookingMonthLabel").textContent=bookingMonth.toLocaleDateString("fr-CA",{month:"long",year:"numeric"});
    const first=new Date(year,month,1),offset=(first.getDay()+6)%7,days=new Date(year,month+1,0).getDate();
    const names=["Lun","Mar","Mer","Jeu","Ven","Sam","Dim"];
    let markup=names.map(name=>'<div class="booking-weekday">'+name+'</div>').join("");
    for(let i=0;i<offset;i++)markup+='<div class="booking-day is-empty" aria-hidden="true"></div>';
    for(let day=1;day<=days;day++){
      const date=new Date(year,month,day),key=year+"-"+String(month+1).padStart(2,"0")+"-"+String(day).padStart(2,"0");
      const items=bookingRecords.filter(item=>bookingDateKey(item.preferred_date)===key);
      markup+='<div class="booking-day'+(key===new Date().toLocaleDateString("en-CA")?' is-today':'')+'"><span class="booking-day-number">'+day+'</span><div class="booking-day-events">'+items.map(item=>'<button type="button" class="booking-event status-'+escapeHtml(item.status||"pending")+'" data-booking-detail="'+item.id+'" title="'+escapeHtml(item.full_name)+' · '+escapeHtml(item.session_type)+'">'+escapeHtml(item.preferred_time||"")+' '+escapeHtml(item.full_name)+'</button>').join("")+'</div></div>';
    }
    grid.innerHTML=markup;
  }
  function renderBookingRows(){
    const query=($("#bookingSearch")?.value||"").trim().toLocaleLowerCase("fr");
    const status=$("#bookingStatusFilter")?.value||"";
    const filtered=bookingRecords.filter(item=>{
      const haystack=[item.full_name,item.email,item.session_type].join(" ").toLocaleLowerCase("fr");
      return haystack.includes(query)&&(!status||item.status===status);
    });
    $("#bookingRows").innerHTML=filtered.length?filtered.map(item=>'<tr><td><span class="client-name">'+escapeHtml(item.full_name)+'</span><span class="client-email">'+escapeHtml(item.email)+'</span></td><td>'+escapeHtml(item.session_type)+'</td><td>'+formatDate(item.preferred_date)+(item.preferred_time?' · '+escapeHtml(item.preferred_time):'')+'</td><td><select data-booking-status="'+item.id+'">'+Object.entries(statusLabel).map(([key,label])=>'<option value="'+key+'" '+(item.status===key?'selected':'')+'>'+label+'</option>').join("")+'</select></td><td><button type="button" class="text-btn" data-booking-detail="'+item.id+'">Voir la fiche ↗</button></td></tr>').join(""):'<tr><td colspan="5" class="empty-state">Aucune demande ne correspond à ces critères.</td></tr>';
    $$("[data-booking-status]").forEach(select=>select.addEventListener("change",async()=>{
      const {error}=await client.from("booking_requests").update({status:select.value}).eq("id",select.dataset.bookingStatus);
      if(error){setNotice(error.message,true);return;}
      setNotice("Statut de la demande mis à jour.");await loadBookings();await loadOverview();
    }));
    $$("[data-booking-detail]").forEach(button=>button.addEventListener("click",()=>openBookingDetail(button.dataset.bookingDetail)));
  }
  function openBookingDetail(id){
    const item=bookingRecords.find(record=>record.id===id);if(!item)return;
    $("#bookingDetailTitle").textContent=item.full_name||"Demande de réservation";
    $("#bookingDetailContent").innerHTML='<dl class="booking-detail-list"><div><dt>Adresse courriel</dt><dd>'+escapeHtml(item.email||"—")+'</dd></div><div><dt>Type de séance</dt><dd>'+escapeHtml(item.session_type||"—")+'</dd></div><div><dt>Date souhaitée</dt><dd>'+formatDate(item.preferred_date)+'</dd></div><div><dt>Heure souhaitée</dt><dd>'+escapeHtml(item.preferred_time||"Non précisée")+'</dd></div><div><dt>Statut</dt><dd>'+escapeHtml(statusLabel[item.status]||item.status||"—")+'</dd></div><div><dt>Demande reçue</dt><dd>'+formatDate(item.created_at)+'</dd></div></dl><div class="booking-detail-actions"><a class="primary-btn" href="mailto:'+encodeURIComponent(item.email||"")+'?subject='+encodeURIComponent("Votre demande de séance photo")+'">Contacter le client</a><button type="button" class="small-btn" data-booking-close>Fermer</button></div>';
    const modal=$("#bookingDetailModal");modal.hidden=false;
    $$("[data-booking-close]",modal).forEach(button=>button.addEventListener("click",()=>modal.hidden=true,{once:true}));
  }
  async function loadBookings(){
    const {data,error}=await client.from("booking_requests").select("*").order("created_at",{ascending:false});
    if(error){setNotice(error.message,true);return;}
    bookingRecords=data||[];$("#bookingCount").textContent=bookingRecords.length;
    renderBookingCalendar();renderBookingRows();
  }
  ["bookingSearch","bookingStatusFilter"].forEach(id=>$("#"+id)?.addEventListener(id==="bookingSearch"?"input":"change",renderBookingRows));
  $("#bookingPrevMonth")?.addEventListener("click",()=>{bookingMonth=new Date(bookingMonth.getFullYear(),bookingMonth.getMonth()-1,1);renderBookingCalendar();});
  $("#bookingNextMonth")?.addEventListener("click",()=>{bookingMonth=new Date(bookingMonth.getFullYear(),bookingMonth.getMonth()+1,1);renderBookingCalendar();});
  $("#bookingToday")?.addEventListener("click",()=>{bookingMonth=new Date(new Date().getFullYear(),new Date().getMonth(),1);renderBookingCalendar();});
  $("#bookingDetailModal")?.addEventListener("click",event=>{if(event.target.closest("[data-booking-close]"))$("#bookingDetailModal").hidden=true;});
  document.addEventListener("keydown",event=>{if(event.key==="Escape"&&$("#bookingDetailModal")&&!$("#bookingDetailModal").hidden)$("#bookingDetailModal").hidden=true;});

  async function loadServices() {
    const {data,error}=await client.from("services").select("*").order("sort_order");
    if(error){setNotice(error.message,true);return;}
    $("#serviceList").innerHTML=data.length?data.map(service=>'<div class="simple-row"><div><strong>'+escapeHtml(service.title)+'</strong><small>'+escapeHtml(service.slug)+' · '+(service.is_published?'Publié':'Brouillon')+'</small><small>'+escapeHtml(service.description||"")+'</small></div><div class="row-actions"><button class="small-btn" data-service-edit="'+service.id+'">Modifier</button><button class="small-btn" data-service-toggle="'+service.id+'" data-published="'+service.is_published+'">'+(service.is_published?'Dépublier':'Publier')+'</button></div></div>').join(""):'<p class="empty-state">Aucun service enregistré.</p>';
    $$("[data-service-edit]").forEach(button=>button.addEventListener("click",()=>{
      const item=data.find(service=>service.id===button.dataset.serviceEdit);if(!item)return;
      openEditorModal({title:"Modifier le service",initial:item,fields:[
        {name:"title",label:"Nom du service",required:true},{name:"slug",label:"Identifiant URL",required:true},
        {name:"description",label:"Description",type:"textarea",wide:true,maxlength:1500},
        {name:"is_published",label:"Publier ce service",type:"checkbox"}
      ],onSave:async values=>{
        const payload={title:values.title.trim(),slug:values.slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g,"-").replace(/^-|-$/g,""),description:values.description.trim(),is_published:values.is_published};
        if(!payload.title||!payload.slug){setNotice("Le nom et l’identifiant sont obligatoires.",true);return false;}
        const result=await client.from("services").update(payload).eq("id",item.id);
        if(result.error){setNotice(result.error.message,true);return false;}
        setNotice("Service modifié.");await loadServices();await loadOverview();return true;
      }});
    }));
    $$("[data-service-toggle]").forEach(button=>button.addEventListener("click",async()=>{
      const {error}=await client.from("services").update({is_published:button.dataset.published!=="true"}).eq("id",button.dataset.serviceToggle);
      if(error)setNotice(error.message,true);else{setNotice("Service mis à jour.");await loadServices();await loadOverview();}
    }));
  }

  $("#serviceForm").addEventListener("submit",async event=>{
    event.preventDefault();const form=new FormData(event.currentTarget);
    const {error}=await client.from("services").insert({title:form.get("title").trim(),slug:form.get("slug").trim().toLowerCase().replace(/[^a-z0-9-]/g,"-"),description:form.get("description").trim(),is_published:false});
    if(error)setNotice(error.message,true);else{event.currentTarget.reset();setNotice("Service ajouté en brouillon.");await loadServices();await loadOverview();}
  });

  async function loadTestimonials() {
    const {data,error}=await client.from("testimonials").select("*").order("sort_order");
    if(error){setNotice(error.message,true);return;}
    $("#testimonialList").innerHTML=data.length?data.map(item=>'<div class="simple-row"><div><strong>'+escapeHtml(item.client_name)+'</strong><small>'+escapeHtml(item.context||"")+' · '+(item.is_published?"Publié":"Brouillon")+'</small><small>'+escapeHtml(item.quote||"")+'</small></div><div class="row-actions"><button class="small-btn" data-testimonial-edit="'+item.id+'">Modifier</button><button class="small-btn" data-testimonial-toggle="'+item.id+'" data-published="'+item.is_published+'">'+(item.is_published?"Dépublier":"Publier")+'</button></div></div>').join(""):'<p class="empty-state">Aucun témoignage enregistré.</p>';
    $$("[data-testimonial-edit]").forEach(button=>button.addEventListener("click",()=>{
      const item=data.find(testimonial=>testimonial.id===button.dataset.testimonialEdit);if(!item)return;
      openEditorModal({title:"Modifier le témoignage",initial:item,fields:[
        {name:"client_name",label:"Nom du client",required:true},{name:"context",label:"Contexte"},
        {name:"quote",label:"Témoignage",type:"textarea",wide:true,required:true,maxlength:2000},
        {name:"is_published",label:"Publier ce témoignage",type:"checkbox"}
      ],onSave:async values=>{
        const payload={client_name:values.client_name.trim(),context:values.context.trim(),quote:values.quote.trim(),is_published:values.is_published};
        if(!payload.client_name||!payload.quote){setNotice("Le nom et le témoignage sont obligatoires.",true);return false;}
        const result=await client.from("testimonials").update(payload).eq("id",item.id);
        if(result.error){setNotice(result.error.message,true);return false;}
        setNotice("Témoignage modifié.");await loadTestimonials();return true;
      }});
    }));
    $$("[data-testimonial-toggle]").forEach(button=>button.addEventListener("click",async()=>{
      const {error}=await client.from("testimonials").update({is_published:button.dataset.published!=="true"}).eq("id",button.dataset.testimonialToggle);
      if(error)setNotice(error.message,true);else{setNotice("Témoignage mis à jour.");await loadTestimonials();}
    }));
  }

  $("#testimonialForm").addEventListener("submit",async event=>{
    event.preventDefault();const form=new FormData(event.currentTarget);
    const {error}=await client.from("testimonials").insert({client_name:form.get("client_name").trim(),context:form.get("context").trim(),quote:form.get("quote").trim(),is_published:form.get("is_published")==="on"});
    if(error)setNotice(error.message,true);else{event.currentTarget.reset();setNotice("Témoignage ajouté en brouillon.");await loadTestimonials();}
  });

  client.auth.getSession().then(({data}) => checkAdmin(data.session));
})();