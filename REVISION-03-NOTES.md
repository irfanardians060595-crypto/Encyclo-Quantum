# Encyclo Quantum — Revision 03

Intro motion direction updated to a spiral galaxy particle system based on the Webflow reference "Spiral Galaxy with GUI".

- Replaced the previous vertical portal motion with a deep-space spiral galaxy.
- Added 1,750 particles arranged into three rotating spiral arms.
- Added layered star field, subtle nebula haze, luminous galactic nucleus, depth projection and parallax.
- Pointer movement gently shifts the galaxy perspective.
- Kept the enlarged Encyclo emblem and brand lockup centered as the visual focal point.
- Kept skip-intro behavior, one-time-per-session playback, app redesign, data logic, API routes and Vercel configuration.

Implementation uses a lightweight native Canvas 2D particle renderer rather than adding a Three.js dependency, to keep the current static app and deployment lightweight. The look and motion are inspired by the reference, not a pixel-for-pixel copy.
