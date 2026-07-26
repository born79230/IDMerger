# Learnings

## [LRN-20260726-001] correction

**Logged**: 2026-07-26T00:00:00+08:00
**Priority**: high
**Status**: promoted
**Area**: frontend

### Summary
“证件合并” means extracting and rectifying the physical card first, then printing it at a calibrated 1:1 size—not fitting the raw photo into a page region.

### Details
The first implementation treated each uploaded photo's full pixel bounds as the card and scaled it to fill an A4 slot. That preserves the photo aspect ratio but includes the photographed background, does not correct perspective, and cannot guarantee that the printed card measures its real physical dimensions.

The required pipeline is: detect or manually confirm the four card corners, perspective-warp the quadrilateral into a clean rectangle, normalize it to the selected card aspect ratio, then place it on the A4 page using millimetre-derived dimensions (default ID-1: 85.6 × 54 mm).

### Suggested Action
Add a browser-local extraction module, automatic boundary detection with manual-corner fallback, physical card-size presets/custom sizing, and layout support for fixed millimetre placements. Test that 85.6 × 54 mm maps to the correct pixel size at each output DPI.

### Metadata
- Source: user_feedback
- Related Files: app/page.tsx, lib/export-document.ts, packages/layout-core/src/index.ts
- Tags: document-scanning, perspective-correction, physical-size, print-calibration
- Promoted: AGENTS.md

### Resolution
- **Resolved**: 2026-07-26T00:00:00+08:00
- **Notes**: Added local automatic corner detection, draggable four-corner confirmation, perspective extraction, rounded ID-1 masking, fixed millimetre layout, raster DPI metadata, PDF physical sizing, tests, and durable project invariants.

---

## [LRN-20260726-002] correction

**Logged**: 2026-07-26T00:00:00+08:00
**Priority**: medium
**Status**: promoted
**Area**: frontend

### Summary
The Chinese product name is “合证”, not “合页”.

### Details
The correction applies to every user-visible brand surface: header, footer, document metadata, social preview, tests, and project documentation. The internal English/project identifier remains `IDMerger`.

### Suggested Action
Treat “合证” as a durable product invariant and scan all user-visible artifacts when branding changes.

### Metadata
- Source: user_feedback
- Related Files: app/page.tsx, app/layout.tsx, public/og.png, README.md
- Tags: branding, naming, metadata
- Promoted: AGENTS.md

### Resolution
- **Resolved**: 2026-07-26T00:00:00+08:00
- **Notes**: Updated all text surfaces and regenerated the social sharing image with the corrected name.

---
