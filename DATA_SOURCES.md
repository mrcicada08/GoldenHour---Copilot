# Hospital registry: verification sheet

`src/data/hospitals.json` was first drafted with AI help, so **every record is unverified** until checked by a person.
The hackathon rules say "credit every dataset" and "do not invent results", so check each row before submitting.

## How to verify one hospital (about 5 minutes each)

1. **Exists and is in the right place.** Search it on Google Maps / OpenStreetMap and copy the real lat/lng (right-click → coordinates). Update `lat`, `lng`, `address`.
2. **Capabilities.** Check the hospital's own website, the Tamil Nadu health department / CMCHIS empanelled list, or the NABH listing. Better still, call the ER and ask: "24×7 casualty? CT? Blood bank? ICU? Neurosurgeon / orthopaedic on call?"
3. **Phone.** Use the number from the official site or Google listing, and ideally test-call it.
4. In the JSON set:
   ```json
   "verified": true,
   "last_verified": "2026-12-15",
   "source": "hospital website + phone call to casualty 15 Dec 2026"
   ```
5. Run `npm test` (it fails if a verified record has no date or source), then `npm run audit` and re-paste the Results table into the README.

If a facility **doesn't exist**, replace it with the nearest real clinic or PHC at that spot, so the "nearest clinic gets skipped" story still holds with real data. Keep its `id` if possible, because scenarios reference ids indirectly through location.

## Checklist

| id | Name in JSON | Priority | Notes | Verified? | Source |
|---|---|---|---|---|---|
| hosp-miot | MIOT International Trauma Centre | normal | Real hospital (Manapakkam). Confirm coordinates | ☐ | |
| hosp-rela | Dr. Rela Institute & Medical Centre | normal | Real (Chromepet) | ☐ | |
| hosp-chromepet-gh | Chromepet Government General Hospital | check flags | Confirm CT / blood bank / ICU claims | ☐ | |
| hosp-hindu-mission | Hindu Mission Hospital | normal | Real (West Tambaram) | ☐ | |
| hosp-deepam-tambaram | Deepam Hospital Tambaram | normal | Confirm capabilities | ☐ | |
| hosp-gleneagles | Gleneagles HealthCity Chennai | normal | Real (Perumbakkam). Off-corridor | ☐ | |
| hosp-perungalathur-clinic | Perungalathur Highway First-Aid Clinic | **HIGH: may not exist** | Generic name. Replace with a real local clinic | ☐ | |
| hosp-tagore-vandalur | Tagore Medical College & Hospital | normal | Real (Rathinamangalam) | ☐ | |
| hosp-guduvanchery-phc | Guduvanchery Upgraded PHC | check | Confirm a govt PHC exists here | ☐ | |
| hosp-srm-ktr | SRM Medical College Hospital & Trauma Centre | normal | Real (Kattankulathur) | ☐ | |
| hosp-maraimalai-clinic | Maraimalai Nagar Highway Nursing Home | **HIGH: may not exist** | Generic name | ☐ | |
| hosp-spkoil-clinic | Singaperumal Koil Roadside Trauma Aid | **HIGH: may not exist** | Generic name | ☐ | |
| hosp-paranur-aid | Paranur Toll Plaza Primary Clinic | **HIGH: may not exist** | Check whether NHAI runs a first-aid post at the toll | ☐ | |
| hosp-chengalpattu-gmc | Chengalpattu Government Medical College Hospital | normal | Real. Major govt trauma centre | ☐ | |
| hosp-jsp-chengalpattu | JSP Multi-Specialty Hospital | check | Confirm it exists | ☐ | |
| hosp-karpaga-vinayaga | Karpaga Vinayaga Institute of Medical Sciences (KIMS) | normal | Real (Padalam / Madurantakam) | ☐ | |
| hosp-madurantakam-taluk | Madurantakam Government Taluk Hospital | normal | Real govt hospital. Confirm flags | ☐ | |
| hosp-melmaruvathur | Melmaruvathur Adhiparasakthi Institute of Medical Sciences | normal | Real (MAPIMS) | ☐ | |

"Real" above means the name matches a known institution. Coordinates, phone numbers and capability flags still need checking for every row.
