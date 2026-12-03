const SUPABASE_URL="https://zshdwwbndpcpnulggypr.supabase.co";
const SUPABASE_PUBLISHABLE_KEY="sb_publishable_TSAb_BfMAeVz1xMl5gla2A_HuYiJklq";
const CLOUDINARY_CLOUD="mskd4bgl";
const clean=(v,n)=>typeof v==="string"?v.trim().slice(0,n):"";
export default async function handler(req,res){
  res.setHeader("Cache-Control","no-store");
  if(req.method!=="POST"){res.setHeader("Allow","POST");return res.status(405).json({error:"Méthode non autorisée."});}
  try{if(!req.headers.origin||!req.headers.host||new URL(req.headers.origin).host!==req.headers.host)return res.status(403).json({error:"Origine non autorisée."});}catch{return res.status(403).json({error:"Origine non autorisée."});}
  const token=String(req.headers.authorization||"").replace(/^Bearer\s+/i,"");if(!token)return res.status(401).json({error:"Connexion administrateur requise."});
  const key=process.env.AI_GATEWAY_API_KEY;if(!key)return res.status(503).json({error:"Assistant IA inactif : ajoutez AI_GATEWAY_API_KEY aux variables Preview Vercel."});
  try{
    const u=await fetch(SUPABASE_URL+"/auth/v1/user",{headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:"Bearer "+token}});if(!u.ok)return res.status(401).json({error:"Session invalide."});const user=await u.json();
    const a=await fetch(SUPABASE_URL+"/rest/v1/admin_users?select=user_id&user_id=eq."+encodeURIComponent(user.id),{headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:"Bearer "+token}});if(!a.ok)return res.status(403).json({error:"Vérification administrateur impossible."});const admins=await a.json();if(!Array.isArray(admins)||admins.length!==1)return res.status(403).json({error:"Accès réservé aux administrateurs."});
    const body=req.body&&typeof req.body==="object"?req.body:{},imageUrl=clean(body.imageUrl,2048);let url;try{url=new URL(imageUrl);}catch{return res.status(400).json({error:"URL image invalide."});}
    if(url.protocol!=="https:"||url.hostname!=="res.cloudinary.com"||!url.pathname.startsWith("/"+CLOUDINARY_CLOUD+"/image/upload/"))return res.status(400).json({error:"Image Cloudinary du portfolio requise."});
    const schema={type:"object",properties:{title:{type:"string"},alt_text:{type:"string"},description:{type:"string"},keywords:{type:"array",items:{type:"string"}}},required:["title","alt_text","description","keywords"],additionalProperties:false};
    const response=await fetch("https://ai-gateway.vercel.sh/v1/chat/completions",{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({model:"openai/gpt-5.4",stream:false,max_tokens:700,response_format:{type:"json_schema",json_schema:{name:"photo_metadata",strict:true,schema}},messages:[{role:"system",content:"Tu es un assistant éditorial de photographie. Décris uniquement ce qui est visible, sans inventer identité, lieu ou événement. Réponds en français élégant. Titre court, texte alternatif accessible, description de 1 à 2 phrases et 5 à 8 mots-clés."},{role:"user",content:[{type:"text",text:"Analyse la photo pour Delor Maxime Photographie. Catégorie : "+clean(body.category,60)+". Titre actuel : "+clean(body.currentTitle,120)+"."},{type:"image_url",image_url:{url:imageUrl,detail:"high"}}]}]})});
    const result=await response.json().catch(()=>({}));if(!response.ok){console.error("AI Gateway:",response.status,result?.error?.message||"");return res.status(response.status===429?429:502).json({error:response.status===429?"Quota IA ou crédits insuffisants.":"Le service IA n’a pas pu analyser cette photo."});}
    let suggestions;try{suggestions=JSON.parse(result.choices?.[0]?.message?.content||"");}catch{return res.status(502).json({error:"Réponse IA invalide."});}
    if(!suggestions.title||!suggestions.alt_text||!suggestions.description||!Array.isArray(suggestions.keywords))return res.status(502).json({error:"Métadonnées IA incomplètes."});
    return res.status(200).json({suggestions});
  }catch(error){console.error("Photo assistant:",error?.message||"");return res.status(502).json({error:"Assistant IA temporairement indisponible."});}
}