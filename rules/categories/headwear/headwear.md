---
description: Rules specific to the headwear category: caps, hats, beanies (added on top of the shared core).
scope: general
---
13. Placement options: if an option lists print positions (e.g. Platzierung / Druckposition / Veredelungsbereich: Front, Seite links, Seite rechts, Rückseite, Schirm, Verschluss), make ONE view per position value the datasheet supports — left and right are separate views even when they have the same size. Also make one view per distinct size the datasheets give for a position.
   - Every cap position (front panel, side left, side right, back, visor/brim, strap, fold-up cuff of a beanie) is placement on_image with an imageBox. Left and right side boxes go on the "left" / "right" side images. Left/right are the wearer's sides unless the datasheet says otherwise.
24. Rotated spots (anything the datasheet draws at an angle, e.g. a side panel or a curved visor print): rotation = degrees, clockwise positive, that turn the datasheet width × height rectangle into the drawn spot (0 = width runs left-right on the image, 90 = width runs top-bottom). imageBox = the area the rotated spot covers on the image: its axis-aligned bounding rectangle as drawn, measured on the image. Never give the unrotated box; the code works out the scale from your box.
