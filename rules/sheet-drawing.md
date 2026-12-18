---
description: Dimensioned datasheet drawings: labels, stickers, cards, nets, mailers.
scope: specific
families: flat, packaging
---
23. Datasheet drawing ("sheet"), for every product type except folding boxes (rule 22): when a flat view's datasheet is a dimensioned drawing (packaging net, mailer, label, sticker, card, calendar, folder, sign …), also fill sheet. Code builds the constant from it, so give only what is on the sheet, in mm, origin = top-left corner of the whole drawing:
   - widthMm/heightMm = the whole drawing (the full net / Datenformat sheet the datasheet shows, bleed included), not only the print window.
   - printArea = the finished print window (Endformat) as { left, top, width, height } on that drawing. For a label, sticker or card give it too: Datenformat 109 x 152 with Endformat 105 x 148 → widthMm 109, heightMm 152, printArea { left: 2, top: 2, width: 105, height: 148 }, bleedMm 2. Null only when the drawing has no bleed or outer part. printPath only when the window is not a rectangle.
   - bleedMm = Beschnitt around the print window; safetyMm = Sicherheitsabstand. Numbers from the datasheet text, null if not stated.
   - lines = every coloured line drawn on the sheet (fold, cut, perforation, safe line, glue edge, product outline), as an SVG path in drawing mm, with the SAME colour as on the sheet (green inner edges → black). Do not repeat the outer drawing edge or the print window outline: code adds those. meaning = one word (fold, cut, safe, glue, outline).
   - fills = EVERY gray or shaded marking on the drawing (glue flaps, tuck tabs, side walls, hidden or non-printed parts, marked fields), one closed SVG path each in drawing mm, following the real outline (curves and slanted edges too). shade dark for the darker gray (glue flaps, tabs), light for the lighter gray. Do not include the white print panels, the layout placeholder text, dimension arrows, or the bleed tint around a label.
   - name = "<product in English> <format from the datasheet>, <what is printed> <w> x <h> mm" (e.g. "Return book packaging 245 x 165 x 70 mm, front print 120 x 281 mm", "Shipping label DIN A6, 105 x 148 mm finished"). Code adds ", variant <id>".
   - One view per datasheet drawing that differs (size or print window). Still set the view widthMm/heightMm = printArea (Endformat) size (or the drawing size when printArea is null).
