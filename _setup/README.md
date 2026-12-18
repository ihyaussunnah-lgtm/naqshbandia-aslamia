# Jamia Masjid Naqshbandia Aslamia: website, staff dashboard and builder

Hosted free on GitHub Pages (repo ihyaussunnah-lgtm/naqshbandia-aslamia), domain on Cloudflare.

## What is in it
- **Website**: the static pages plus `js/boot.js`, which adds Jama'ah time changes, the notice banner, builder sections and new pages.
- **Staff dashboard** at `/staff.html`: overview and charts, donations (card gifts to check, record bank, cash and standing order gifts), donors, where gifts come from, Gift Aid with the HMRC schedule, the Zakat fund, Madrassah and Nikah enquiries, Jama'ah times, the notice banner, the Kimya Builder, SEO, team and activity log.
- **Kimya Builder** (`kimya-builder/`), the same one used on Bridge and GGD.

Until Firebase is set up it runs in **demo mode**: sample data kept in the browser only, and ordinary visitors do not load it. Card gift notes still go to the Wix DonationNotes collection, and the Madrassah and Nikah forms work as before.

## Going live (free Spark plan)
1. Create a Firebase project (console.firebase.google.com), region europe-west2 (London).
2. Build, Firestore Database, create in production mode, then paste `_setup/firestore.rules` into Rules and publish.
3. Build, Authentication, enable Google. Add `naqshbandiaaslamiabradford.org.uk` under Authorised domains.
4. Project settings, add a web app, then copy apiKey, authDomain, projectId and appId into `js/config.js`.
5. Sign in at `/staff.html` with the owner Google account and add the team (Team tab). Managers can edit pages, Jama'ah times and the notice. Staff can see donations, record gifts and update enquiries.

## Day to day
- Card gifts arrive as **To check**. Match each one in the SumUp app, then press **Mark received**.
- Share tagged links such as `/donate.html?ref=whatsapp&utm_campaign=extension-appeal` and use `?ref=masjid-screen` on QR codes in the masjid.
- Gift Aid only after NADA is registered with HMRC for Gift Aid.
