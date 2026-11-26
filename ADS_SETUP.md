# AdSense Activation Checklist for games.ageliusg.tech

The ad infrastructure in this repository runs in **safe-by-default mode** (`enabled: false` in `ads.js`) until Google AdSense approves your domain.

## 1. Apply with Your Root Domain
1. Sign up for Google AdSense and submit your root domain `ageliusg.tech` (AdSense verifies root domains rather than standalone subdomains).
2. Add the AdSense verification script to `ageliusg.tech` and deploy the changes already wired in this repository to `games.ageliusg.tech`.
3. In AdSense under **Privacy & messaging > European regulations**, enable Google's Consent Management Platform (CMP) for EEA, UK, and Switzerland visitors.

## 2. Publish `ads.txt` on Both Domains
1. Replace `pub-XXXXXXXXXXXXXXXX` in `ads.txt` with your real publisher ID and uncomment the `google.com, ...` line.
2. Publish the exact same `ads.txt` file at your root domain (`https://ageliusg.tech/ads.txt`), which is mandatory per the IAB `ads.txt` specification.

## 3. Enable Live Ads in `ads.js`
1. Create one responsive **Display ad unit** in AdSense for the Arcade Hub banner and copy its numeric slot ID.
2. Enable **H5 Games Ads** (Ad Placement API) in your AdSense account if available, or test with `testMode: true` first.
3. Update `window.AGELIUS_ADS_CONFIG` at the top of `ads.js`:
   - `enabled: true`
   - `publisherId: 'ca-pub-YOUR_ACTUAL_ID'`
   - `hubBannerSlotId: 'YOUR_SLOT_ID'`
   - `testMode: true` (verify `adBreak()` overlays on game restarts locally/staging, then set back to `false` for production)
4. Rebuild PitchCore and deploy (`npm run build`).
