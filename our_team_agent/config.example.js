// Copy this file to config.js only when the team is ready to connect Supabase.
// Never place a Supabase secret key, database password, AI key, or provider key here.
window.STOCKBRIEF_CONFIG = {
  mode: 'demo',
  supabaseUrl: 'https://iwrgkcgqdfcbzjzrfmpp.supabase.co',
  supabasePublishableKey: 'sb_publishable_REPLACE_WITH_TEAM_PROJECT_KEY',
  functionsUrl: 'https://iwrgkcgqdfcbzjzrfmpp.supabase.co/functions/v1/run-stockbrief',
  model: 'gpt-6-luna',
  marketDataMode: 'external-with-fixture-fallback',
};
