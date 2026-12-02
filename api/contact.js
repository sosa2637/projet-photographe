import { Resend } from "resend";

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
  if (typeof process.env.RESEND_API_KEY !== "string" || !process.env.RESEND_API_KEY) {
    console.error("RESEND_API_KEY is not configured.");
    return res.status(503).json({ error: "Le service de messagerie est temporairement indisponible." });
  }

  try {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const result = await resend.emails.send({
      from: "DM Photographie <contact@leslieewane.ca>",
      to: [RECIPIENT],
      replyTo: email,
      subject: sujet,
      text: "Nom : " + nom + "\nCourriel : " + email + "\n\n" + message
    });
    if (result.error) {
      console.error("Resend rejected the message:", result.error.name || "unknown error", result.error.message || "no detail", result.error.statusCode || "no status");
      return res.status(502).json({ error: "Le message n'a pas pu être transmis. Réessayez plus tard." });
    }
    return res.status(200).json({ success: true });
  } catch (error) {
    console.error("Resend request failed:", error?.message || "unknown error", error?.statusCode || "no status");
    return res.status(502).json({ error: "Le message n'a pas pu être transmis. Réessayez plus tard." });
  }
}
