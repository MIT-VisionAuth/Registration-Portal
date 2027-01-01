// This page only records the verification. It saves no login and goes nowhere else.
(async () => {
  const status = document.getElementById('status');
  // Read Supabase's error before the client clears the address bar
  const linkError = new URLSearchParams(location.hash.slice(1) || location.search).get('error_description');
  try {
    if (linkError) throw new Error(linkError);
    const query = new URLSearchParams(location.search);
    const cfg = await (await fetch('./config.json', { cache: 'no-store' })).json();
    const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false, storageKey: 'va-verify' }
    });
    if (query.get('token_hash')) {
      const { error } = await sb.auth.verifyOtp({ token_hash: query.get('token_hash'), type: 'email' });
      if (error) throw error;
    }
    const { data } = await sb.auth.getSession();
    if (!data.session) throw new Error('The link did not contain a login. Use the newest email.');
    const { error } = await sb.rpc('mark_email_verified');
    if (error) throw error;
    await sb.auth.signOut({ scope: 'local' });
    status.textContent = 'Email verified. You can close this tab and go back to your registration.';
  } catch (e) {
    console.error(e);
    status.textContent = 'Verification failed: ' + (e.message || e) + ' Tap Verify on the registration page to get a new link.';
  }
  history.replaceState(null, '', location.pathname);
})();
