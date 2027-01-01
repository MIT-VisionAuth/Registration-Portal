# MIT-VisionAuth Registration Portal

A browser-based registration portal for the MIT Academy of Engineering smart attendance system. Students register their academic details and capture 8 face poses with a webcam. Faculty register their details without face capture.

## Features

- Sign-in required before either registration form opens
- College email verification (students must verify before face capture)
- Department, year and college email filled in from the student's PRN
- Check for PRNs that are already registered
- 8 face poses asked in a random order for each student
- Automatic capture, with checks for lighting, distance and extra faces
- Photo review, compressed upload and a printable receipt
- Separate faculty registration form

## Technology

- HTML, CSS and plain JavaScript (no build step)
- Tailwind CSS and Font Awesome from CDNs
- MediaPipe Face Mesh for face tracking in the browser
- Supabase for sign-in, database and photo storage

## Student registration

1. **Student data:** check the pre-filled details, choose division and batch, and accept the consent statement.
2. **Face capture:** allow camera access, follow the on-screen pose instruction and hold still until the photo is taken. Tap a thumbnail to retake it.
3. **Verification:** review the 8 photos and submit.
4. **Submission:** save or print the confirmation receipt.

## Faculty registration

Faculty sign in with a college email that is not a PRN address. After email verification they fill in the form, and can submit it again to update their details. An admin then enables the faculty dashboard.

## Photo naming

Photos are numbered by pose, not by the order in which they were taken.

| File | Pose |
|------|------|
| `angle_1.jpg` | Direct frontal |
| `angle_2.jpg` | Slight left turn |
| `angle_3.jpg` | Moderate left turn |
| `angle_4.jpg` | Slight right turn |
| `angle_5.jpg` | Moderate right turn |
| `angle_6.jpg` | Chin up |
| `angle_7.jpg` | Chin down |
| `angle_8.jpg` | Smile or blink |

## Project structure

```
index.html      student registration
faculty.html    faculty registration
verify.html     email verification
config.json     deployment settings
css/            theme, split by part of the page
js/config/      Tailwind colour settings
js/core/        shared state, configuration loading, helpers
js/student/     step 1: PRN, dropdowns, form checks
js/capture/     step 2: pose order, camera, quality checks, capture
js/submit/      steps 3 and 4: review, upload, receipt
js/auth/        sign-in check and email verification
js/faculty/     faculty form
```

Scripts depend on each other, so keep the order in which the HTML files load them.

## Setup

1. Set up a Supabase project with authentication, the database tables and functions the scripts call, and a private storage bucket. The database scripts are not part of this repository.
2. Enter your project's values in `config.json`. Do not copy them into this README or other documentation.
3. Add the address of `verify.html` to the allowed redirect URLs in Supabase authentication settings.
4. Make sure `loginUrl` in `config.json` points to your sign-in page.
5. Host the folder over HTTPS. For local testing, run `python -m http.server` and open `http://localhost:8000`.

If you change the Supabase project, also update the Content-Security-Policy in `index.html`.

## Security and privacy

- `config.json` is served to every visitor. Only a publishable (public) key belongs there, never a secret or service-role key.
- Protect all data with Row Level Security and storage policies.
- Face photos are sensitive personal data. Collect them only with consent and restrict who can access them.

## Copyright

© 2026 MIT Academy of Engineering (MIT AoE). For academic use.
