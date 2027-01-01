// Requires a signed-in student, then fills Step 1 from the account.
window.addEventListener('DOMContentLoaded', async () => {
  let loginUrl = '../Signup-in-Page/';
  const toLogin = () => location.replace(loginUrl);
  try {
    // app.js's own DOMContentLoaded handler runs first and starts loading config.json
    await configReadyPromise;
    const cfg = await (await fetch('./config.json', { cache: 'no-store' })).json();
    loginUrl = cfg.loginUrl || loginUrl;
    const auth = sb.auth; // the same client app.js uses for data and uploads
    const { data, error } = await auth.getUser(); // checked with the server
    if (error || !data.user) return toLogin();

    const signOut = async () => { await auth.signOut({ scope: 'local' }); toLogin(); };
    // Faculty (non-PRN email) have their own form without face capture
    if (!/^\d+@/.test(data.user.email)) return location.replace('faculty.html');

    document.getElementById('btn-signout').onclick = signOut;
    window.resetDatasetPortal = signOut; // "next student" must sign in as themselves

    document.getElementById('auth-gate').remove();

    const name = document.getElementById('input-fullname');
    const meta = data.user.user_metadata || {};
    name.value = meta.student_name || meta.full_name || '';

    // PRN comes from the verified email, which the user cannot edit freely
    const prn = data.user.email.split('@')[0];
    if (/^\d{12}$/.test(prn)) {
      const input = document.getElementById('input-prn');
      input.value = prn;
      input.dispatchEvent(new Event('input')); // fills email, department and year
      input.readOnly = true;
    }

    // ---- Email verification: badge inside the email field, step 2 locked until verified ----
    const email = document.getElementById('input-email');
    const box = document.createElement('div');
    box.style.position = 'relative';
    email.before(box);
    box.append(email);
    email.style.paddingRight = '6.5rem';
    const badge = document.createElement('button');
    badge.type = 'button';
    badge.style.cssText = 'position:absolute;right:8px;top:50%;transform:translateY(-50%);padding:4px 10px;border-radius:999px;font-size:12px;font-weight:700';
    box.append(badge);

    let verified = false;
    const paint = () => {
      badge.textContent = verified ? '✓ Verified' : 'Verify';
      badge.title = verified ? 'Email verified' : 'Send the verification link again';
      badge.style.background = verified ? '#d1fae5' : '#fef3c7';
      badge.style.color = verified ? '#065f46' : '#92400e';
      badge.disabled = verified;
    };
    const check = async () => {
      if (verified) return;
      const res = await auth.getSession();
      const token = res.data.session && res.data.session.access_token;
      if (!token) return;
      const reply = await fetch(APP_CONFIG.supabaseUrl + '/rest/v1/rpc/is_email_verified', {
        method: 'POST',
        headers: { apikey: APP_CONFIG.supabaseKey, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (reply.ok && (await reply.json()) === true) {
        verified = true;
        paint();
        showToast('Email verified. You can start face capture.', 4000);
      }
    };
    badge.onclick = async () => {
      const { error: mailError } = await auth.signInWithOtp({
        email: data.user.email,
        options: { shouldCreateUser: false, emailRedirectTo: new URL('verify.html', location.href).href },
      });
      showToast(mailError ? mailError.message : 'Verification link sent to ' + data.user.email, 6000);
    };

    const openStep = window.goToStep;
    window.goToStep = (step) => {
      if (step === 2 && !verified) {
        showToast('Verify your email first: open the link sent to ' + data.user.email, 6000, 'warning');
        check();
        return;
      }
      openStep(step);
    };

    paint();
    const message = sessionStorage.getItem('va-mail');
    sessionStorage.removeItem('va-mail');
    if (message) showToast(message, 6000);
    await check().catch(() => {});
    setInterval(() => check().catch(() => {}), 4000);
    window.addEventListener('focus', () => check().catch(() => {}));
  } catch (err) {
    console.error('Sign-in check failed:', err);
    toLogin();
  }
});
