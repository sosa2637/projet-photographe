import { createHash } from "node:crypto";

const SUPABASE_URL = "https://zshdwwbndpcpnulggypr.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_TSAb_BfMAeVz1xMl5gla2A_HuYiJklq";
const CLOUDINARY_CLOUD_NAME = "mskd4bgl";
const FOLDER = "delor-maxime/portfolio";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Méthode non autorisée." });
  }

  const origin = req.headers.origin;
  const host = req.headers.host;
  try {
    if (!origin || !host || new URL(origin).host !== host) {
      return res.status(403).json({ error: "Origine de requête non autorisée." });
    }
  } catch {
    return res.status(403).json({ error: "Origine de requête non autorisée." });
  }

  const authorization = req.headers.authorization || "";
  const accessToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!accessToken) return res.status(401).json({ error: "Connexion administrateur requise." });

  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!apiKey || !apiSecret) {
    return res.status(503).json({ error: "Le téléversement sécurisé n’est pas encore configuré sur le serveur." });
  }

  try {
    const userResponse = await fetch(SUPABASE_URL + "/auth/v1/user", {
      headers: {
        "apikey": SUPABASE_PUBLISHABLE_KEY,
        "Authorization": "Bearer " + accessToken
      }
    });
    if (!userResponse.ok) return res.status(401).json({ error: "Session administrateur invalide." });
    const user = await userResponse.json();
    if (!user?.id) return res.status(401).json({ error: "Session administrateur invalide." });

    const adminResponse = await fetch(
      SUPABASE_URL + "/rest/v1/admin_users?select=user_id&user_id=eq." + encodeURIComponent(user.id),
      {
        headers: {
          "apikey": SUPABASE_PUBLISHABLE_KEY,
          "Authorization": "Bearer " + accessToken
        }
      }
    );
    if (!adminResponse.ok) return res.status(403).json({ error: "Vérification des droits administrateur impossible." });
    const admins = await adminResponse.json();
    if (!Array.isArray(admins) || admins.length !== 1) {
      return res.status(403).json({ error: "Accès réservé aux administrateurs autorisés." });
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const paramsToSign = "folder=" + FOLDER + "&timestamp=" + timestamp;
    const signature = createHash("sha1").update(paramsToSign + apiSecret).digest("hex");

    return res.status(200).json({
      cloud_name: CLOUDINARY_CLOUD_NAME,
      api_key: apiKey,
      timestamp,
      folder: FOLDER,
      signature
    });
  } catch (error) {
    console.error("Cloudinary signature error:", error?.message || "unknown error");
    return res.status(502).json({ error: "Impossible de préparer le téléversement sécurisé." });
  }
}
