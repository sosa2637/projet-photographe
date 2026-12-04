window.PHOTOGRAPHY_CONFIG = {
  supabaseUrl: "https://zshdwwbndpcpnulggypr.supabase.co",
  supabasePublishableKey: "sb_publishable_TSAb_BfMAeVz1xMl5gla2A_HuYiJklq",
  cloudinaryCloudName: "mskd4bgl",
  // Stable Preview alias for Supabase magic-link callbacks (not the production domain).
  adminRedirectUrl: "https://projet-photographe-git-feat-si-6a0ab0-leslies-projects-83df4d44.vercel.app"
};

if (window.supabase?.createClient && window.PHOTOGRAPHY_CONFIG?.supabaseUrl && window.PHOTOGRAPHY_CONFIG?.supabasePublishableKey) {
  window.photographySupabase = window.supabase.createClient(
    window.PHOTOGRAPHY_CONFIG.supabaseUrl,
    window.PHOTOGRAPHY_CONFIG.supabasePublishableKey
  );
}
