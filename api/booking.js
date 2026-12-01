import { Resend } from "resend";

const SUPABASE_URL = "https://zshdwwbndpcpnulggypr.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_TSAb_BfMAeVz1xMl5gla2A_HuYiJklq";
const RECIPIENT = "essongewane@gmail.com";
const clean = (value, max) => typeof value === "string" ? value.trim().slice(0, max) : "";
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Méthode non autorisée." });
  }
  const origin = req.headers.origin;
  const host = req.headers.host;
  try {
    if (!origin || !host || new URL(origin).host !== host) return res.status(403).json({ error: "Origine de requête non autorisée." });
  } catch {
    return res.status(403).json({ error: "Origine de requête non autorisée." });
  }
  const body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
  if (clean(body.website, 200)) return res.status(200).json({ success: true, emailSent: false });

  const fullName = clean(body.nom, 120);
  const email = clean(body.email, 254).toLowerCase();
  const phone = clean(body.telephone, 40);
  const sessionType = clean(body.type, 40);
  const preferredDate = clean(body.date, 10);
  const preferredTime = clean(body.heure, 5);
  const message = clean(body.message, 2000);
  const allowedTypes = ["Portrait", "Famille", "Mariage", "Événement", "Corporatif"];

  if (!fullName || !email || !sessionType || !preferredDate) return res.status(400).json({ error: "Veuillez remplir les champs obligatoires." });
  if (!emailPattern.test(email)) return res.status(400).json({ error: "Adresse courriel invalide." });
  if (!allowedTypes.includes(sessionType)) return res.status(400).json({ error: "Type de séance invalide." });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(preferredDate) || Number.isNaN(Date.parse(preferredDate + "T12:00:00")) || preferredDate < new Date().toISOString().slice(0, 10)) {
    return res.status(400).json({ error: "La date souhaitée est invalide." });
  }
  if (preferredTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(preferredTime)) return res.status(400).json({ error: "L'heure souhaitée est invalide." });

  try {
    const dbResponse = await fetch(SUPABASE_URL + "/rest/v1/booking_requests", {
      method: "POST",
      headers: {
        "apikey": SUPABASE_PUBLISHABLE_KEY,
        "Authorization": "Bearer " + SUPABASE_PUBLISHABLE_KEY,
        "Content-Type": "application/json",
        "Prefer": "return=minimal"
      },
      body: JSON.stringify({
        full_name: fullName, email, phone: phone || null, session_type: sessionType,
        preferred_date: preferredDate, preferred_time: preferredTime || null,
        message: message || null, status: "pending"
      })
    });
    if (!dbResponse.ok) {
      console.error("Supabase booking insert failed:", dbResponse.status);
      return res.status(502).json({ error: "La demande n'a pas pu être enregistrée. Réessayez plus tard." });
    }
    let emailSent = false;
    if (process.env.RESEND_API_KEY) {
      const resend = new Resend(process.env.RESEND_API_KEY);
      const result = await resend.emails.send({
        from: "DM Photographie <contact@leslieewane.ca>", to: [RECIPIENT], replyTo: email,
        subject: "Nouvelle demande de rendez-vous photo",
        text: ["Nouvelle demande de rendez-vous", "Nom : " + fullName, "Courriel : " + email,
          "Téléphone : " + (phone || "Non fourni"), "Type : " + sessionType, "Date : " + preferredDate,
          "Heure : " + (preferredTime || "À définir"), "Détails : " + (message || "Aucun")].join("\n")
      });
      emailSent = !result.error;
      if (result.error) console.error("Resend rejected booking notification:", result.error.name || "unknown error");
    }
    return res.status(200).json({ success: true, emailSent });
  } catch (error) {
    console.error("Booking API failed:", error?.message || "unknown error");
    return res.status(502).json({ error: "Le service de réservation est temporairement indisponible." });
  }
}
