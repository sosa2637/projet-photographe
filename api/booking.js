import nodemailer from "nodemailer";

const SUPABASE_URL = "https://zshdwwbndpcpnulggypr.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_TSAb_BfMAeVz1xMl5gla2A_HuYiJklq";
const RECIPIENT = "contact@leslieewane.ca";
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
  const message = clean(body.message, 5000);
  const allowedTypes = ["Portrait", "Famille", "Mariage", "Événement", "Corporatif"];

  if (!fullName || !email || !sessionType || !preferredDate) return res.status(400).json({ error: "Veuillez remplir les champs obligatoires." });
  if (!emailPattern.test(email)) return res.status(400).json({ error: "Adresse courriel invalide." });
  if (!allowedTypes.includes(sessionType)) return res.status(400).json({ error: "Type de séance invalide." });
  const dateParts = preferredDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const requestedDate = dateParts ? new Date(Date.UTC(Number(dateParts[1]), Number(dateParts[2]) - 1, Number(dateParts[3]))) : null;
  const validCalendarDate = requestedDate &&
    requestedDate.getUTCFullYear() === Number(dateParts[1]) &&
    requestedDate.getUTCMonth() === Number(dateParts[2]) - 1 &&
    requestedDate.getUTCDate() === Number(dateParts[3]);
  const quebecDateParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date());
  const todayInQuebec = ["year", "month", "day"].map((part) =>
    quebecDateParts.find((item) => item.type === part)?.value || ""
  ).join("-");
  if (!validCalendarDate || preferredDate < todayInQuebec) {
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
    let emailErrorCode = null;
    if (process.env.ZOHO_SMTP_USER && process.env.ZOHO_SMTP_PASSWORD) {
      try {
        const transporter = nodemailer.createTransport({
          host: process.env.ZOHO_SMTP_HOST || "smtppro.zoho.com",
          port: Number(process.env.ZOHO_SMTP_PORT || 465),
          secure: Number(process.env.ZOHO_SMTP_PORT || 465) === 465,
          auth: { user: process.env.ZOHO_SMTP_USER, pass: process.env.ZOHO_SMTP_PASSWORD }
        });
        const info = await transporter.sendMail({
          from: "DM Photographie <" + (process.env.ZOHO_FROM_EMAIL || process.env.ZOHO_SMTP_USER) + ">",
          to: RECIPIENT, replyTo: email,
          subject: "Nouvelle demande de rendez-vous photo",
          text: ["Nouvelle demande de rendez-vous", "Nom : " + fullName, "Courriel : " + email,
            "Téléphone : " + (phone || "Non fourni"), "Type : " + sessionType, "Date : " + preferredDate,
            "Heure : " + (preferredTime || "À définir"), "Détails : " + (message || "Aucun")].join("\n")
        });
        emailSent = Array.isArray(info.accepted) && info.accepted.some((address) => String(address).toLowerCase() === RECIPIENT.toLowerCase());
        console.info("Zoho SMTP booking result:", JSON.stringify({
          messageId: info.messageId || null,
          accepted: info.accepted || [],
          rejected: info.rejected || [],
          response: info.response || null,
          senderMatchesAuthenticatedUser: (process.env.ZOHO_FROM_EMAIL || process.env.ZOHO_SMTP_USER).toLowerCase() === process.env.ZOHO_SMTP_USER.toLowerCase()
        }));
        if (!emailSent) emailErrorCode = "SMTP_RECIPIENT_REJECTED";
      } catch (emailError) {
        emailErrorCode = emailError?.code || "SMTP_ERROR";
        console.error("Zoho SMTP booking notification failed:", emailError?.message || "unknown error", emailErrorCode);
      }
    }
    return res.status(200).json({ success: true, emailSent, emailErrorCode: emailSent ? null : (emailErrorCode || "SMTP_NOT_CONFIGURED") });
  } catch (error) {
    console.error("Booking API failed:", error?.message || "unknown error");
    return res.status(502).json({ error: "Le service de réservation est temporairement indisponible." });
  }
}
