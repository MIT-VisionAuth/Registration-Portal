// Faculty registration: sign-in required, email verified, no face capture.
(async () => {
  const $ = (id) => document.getElementById(id);
  const notice = (text) => { $('notice').textContent = text; $('notice').hidden = !text; };
  const form = $('facultyForm');
  try {
    const cfg = await (await fetch('./config.json', { cache: 'no-store' })).json();
    const loginUrl = cfg.loginUrl || '../Signup-in-Page/';
    const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey);
    const { data, error } = await sb.auth.getUser();
    if (error || !data.user) return location.replace(loginUrl);
    const user = data.user;

    $('btn-signout').onclick = async () => { await sb.auth.signOut({ scope: 'local' }); location.replace(loginUrl); };

    // PRN emails belong to students
    if (/^\d+@/.test(user.email)) return location.replace('./');

    const isVerified = async () => {
      const res = await sb.rpc('is_email_verified');
      if (res.error) throw res.error;
      return res.data === true;
    };

    const open = async () => {
      const res = await sb.rpc('get_my_faculty_profile');
      if (res.error) throw res.error;
      const p = res.data;
      $('email').value = user.email;
      $('name').value = user.user_metadata.student_name || ''; // sign-up stores the name under this key
      if (p) {
        const match = /^(Mr|Ms|Mrs|Dr|Prof)\.\s+(.*)$/.exec(p.full_name || '');
        $('title').value = match ? match[1] + '.' : '';
        $('name').value = match ? match[2] : p.full_name || '';
        $('mobile').value = p.mobile_no || '';
        $('regId').value = p.reg_id || '';
        $('dept').value = p.dept_code || '';
        $('designation').value = p.designation || '';
        $('joined').value = p.joining_date || '';
        $('qualification').value = p.qualification || '';
      }
      $('resend').hidden = true;
      notice(p ? 'You are registered. Change any detail and submit again to update it.' : '');
      form.hidden = false;
    };

    $('mobile').oninput = (e) => { e.target.value = e.target.value.replace(/\D/g, ''); };
    $('joined').max = new Date().toLocaleDateString('en-CA');

    form.onsubmit = async (e) => {
      e.preventDefault();
      const button = e.submitter;
      button.disabled = true;
      notice('Saving…');
      const res = await sb.rpc('register_faculty', {
        p_title: $('title').value,
        p_name: $('name').value,
        p_mobile: $('mobile').value,
        p_reg_id: $('regId').value,
        p_dept: $('dept').value,
        p_designation: $('designation').value,
        p_joined: $('joined').value,
        p_qualification: $('qualification').value,
      });
      button.disabled = false;
      notice(res.error ? res.error.message : 'Saved. An admin will enable your faculty dashboard.');
      $('notice').scrollIntoView({ block: 'center' });
    };

    if (await isVerified()) return await open();

    notice('Open the verification link sent to ' + user.email + '. This page updates by itself.');
    $('resend').hidden = false;
    $('resend').onclick = async () => {
      const res = await sb.auth.signInWithOtp({
        email: user.email,
        options: { shouldCreateUser: false, emailRedirectTo: new URL('verify.html', location.href).href },
      });
      notice(res.error ? res.error.message : 'Verification link sent to ' + user.email);
    };
    const timer = setInterval(async () => {
      try {
        if (await isVerified()) { clearInterval(timer); await open(); }
      } catch (err) { console.error(err); }
    }, 4000);
  } catch (err) {
    console.error(err);
    notice('Could not load the page: ' + (err.message || err));
  }
})();
