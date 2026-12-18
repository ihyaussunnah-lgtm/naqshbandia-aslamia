/* Jamia Masjid Naqshbandia Aslamia site settings.
   Leave firebase.apiKey as "" to run in demo mode (sample data kept in this browser only).
   Fill these in from the Firebase console to go live. These values are public by design:
   security comes from firestore.rules. */
window.JMNA_CONFIG = {
  firebase: {
    apiKey: "",
    authDomain: "",
    projectId: "",
    appId: ""
  },
  owners: ["mustafarazapl@gmail.com"],
  sumupUrl: "https://pay.sumup.com/r/s/QANCH6TR",
  site: "https://naqshbandiaaslamiabradford.org.uk",
  masjid: { name: "Jamia Masjid Naqshbandia Aslamia", charity: "Naqshbandia Active Development Association (NADA)", number: "1123364", address: "63 Tile Street, Bradford BD8 8NX", phone: "07973 520502" }
};
