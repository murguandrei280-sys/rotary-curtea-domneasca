const SUPABASE_URL = 'https://npjlqicaqwqofubmpiul.supabase.co';
const SUPABASE_KEY = 'sb_publishable_n1vJtd-JhhVItLxrXofxmw_dHjUX2so';
const RECOVERY_URL = /type=recovery/.test(location.hash + location.search); // înainte ca supabase-js să curețe URL-ul
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const VAPID_PUBLIC_KEY = 'BDR5XBja_5gg_PGBYvmLjc-TIqYvNQE1-qupljeKdn10PeXrQmqIxt807IjEJwnkqCI_NzxaYPOf4bhSwmtqIMU';
