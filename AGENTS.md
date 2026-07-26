# IDMerger project invariants

- The user-facing Chinese product name is “合证”. Keep the internal package/project name `IDMerger` unless explicitly asked to change it.
- Never place a raw uploaded photograph directly onto the output page. Each side must first pass through card-boundary confirmation and perspective extraction.
- The default standard-card profile is ID-1: 85.6 × 54 mm with a 3.18 mm corner radius. Custom physical dimensions must remain available.
- Layout placements for extracted cards are fixed from millimetres and target DPI; do not use fit-to-slot scaling for final document output.
- PDF pages must retain their physical millimetre dimensions. JPG and PNG exports must carry density metadata matching their effective DPI, including after size-limit downscaling.
- Do not enable export until both sides have valid extraction results for the currently selected physical card profile.
