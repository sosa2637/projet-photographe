import nodemailer from "nodemailer";

const RECIPIENT = "contact@leslieewane.ca";
const MAX_LENGTH = 5000;

const clean = (value, max) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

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
  const website = clean(body.website, 200);
  if (website) return res.status(200).json({ success: true });

  const nom = clean(body.nom, 120);
  const email = clean(body.email, 254).toLowerCase();
  const message = clean(body.message, MAX_LENGTH);
  const sujet = clean(body.sujet, 120).replace(/[\r\n]/g, " ") || "Nouveau message du formulaire";

  if (!nom || !email || !message) {
    return res.status(400).json({ error: "Veuillez remplir le nom, le courriel et le message." });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: "Adresse courriel invalide." });
  }
  if (message.length < 10) {
    return res.status(400).json({ error: "Le message doit contenir au moins 10 caractères." });
  }
  if (!process.env.ZOHO_SMTP_USER || !process.env.ZOHO_SMTP_PASSWORD) {
    console.error("Zoho SMTP credentials are not configured.");
    return res.status(503).json({ error: "Le service de messagerie est temporairement indisponible.", emailErrorCode: "SMTP_NOT_CONFIGURED" });
  }

  try {
    const transporter = nodemailer.createTransport({
      host: process.env.ZOHO_SMTP_HOST || "smtppro.zoho.com",
      port: Number(process.env.ZOHO_SMTP_PORT || 465),
      secure: Number(process.env.ZOHO_SMTP_PORT || 465) === 465,
      auth: { user: process.env.ZOHO_SMTP_USER, pass: process.env.ZOHO_SMTP_PASSWORD }
    });
    const info = await transporter.sendMail({
      from: "DM Photographie <" + (process.env.ZOHO_FROM_EMAIL || process.env.ZOHO_SMTP_USER) + ">",
      to: RECIPIENT,
      replyTo: email,
      subject: sujet,
      text: "Nom : " + nom + "\nCourriel : " + email + "\n\n" + message
    });
    const smtpAccepted = Array.isArray(info.accepted) && info.accepted.some((address) => String(address).toLowerCase() === RECIPIENT.toLowerCase());
    console.info("Zoho SMTP contact result:", JSON.stringify({
      messageId: info.messageId || null,
      accepted: info.accepted || [],
      rejected: info.rejected || [],
      response: info.response || null,
      senderMatchesAuthenticatedUser: (process.env.ZOHO_FROM_EMAIL || process.env.ZOHO_SMTP_USER).toLowerCase() === process.env.ZOHO_SMTP_USER.toLowerCase()
    }));
    if (!smtpAccepted) return res.status(502).json({ error: "Zoho n'a pas accepté le destinataire.", emailErrorCode: "SMTP_RECIPIENT_REJECTED" });
    return res.status(200).json({ success: true, emailStatus: "smtp_accepted", messageId: info.messageId || null });
  } catch (error) {
    console.error("Zoho SMTP send failed:", error?.message || "unknown error", error?.code || "no code");
    return res.status(502).json({ error: "Le message n'a pas pu être transmis. Réessayez plus tard.", emailErrorCode: error?.code || "SMTP_ERROR" });
  }
}
