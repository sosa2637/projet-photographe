window.PHOTOGRAPHY_CONFIG = {
  supabaseUrl: "https://zshdwwbndpcpnulggypr.supabase.co",
  supabasePublishableKey: "sb_publishable_TSAb_BfMAeVz1xMl5gla2A_HuYiJklq",
  cloudinaryCloudName: "mskd4bgl",
  cloudinaryUploadPreset: "delor_maxime_unsigned"
};

if (window.supabase?.createClient && window.PHOTOGRAPHY_CONFIG?.supabaseUrl && window.PHOTOGRAPHY_CONFIG?.supabasePublishableKey) {
  window.photographySupabase = window.supabase.createClient(
    window.PHOTOGRAPHY_CONFIG.supabaseUrl,
    window.PHOTOGRAPHY_CONFIG.supabasePublishableKey
  );
}
