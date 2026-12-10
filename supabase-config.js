import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabaseUrl = "https://pzrditzzougeebjzyjeb.supabase.co";
const supabasePublishableKey = "sb_publishable_LBf0M3rCXBUk3Ws4CswVtw_EwvtoPaX";

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
    auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
    }
});
