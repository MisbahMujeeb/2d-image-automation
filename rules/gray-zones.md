---
description: Gray / partly visible zones inside a print area: displays, counters, packaging.
scope: specific
families: display, packaging
---
29. Gray zones on a view that sits on an image (on_image, also with layoutImage): when the datasheet marks gray or shaded parts inside the print area, such as partly visible or wrapped-around side parts (the "D" zones next to the visible field "C" in A / B / C / D sheets), hidden edges or glue zones, list each one in grayZones as { shade, path }. path = a closed SVG path in mm, origin at the top-left of the view's widthMm x heightMm box, following the marked shape. shade "dark" for the darker gray, "light" for the lighter one. Do not list the visible print field, the "layout" filler text, dimension arrows or letters. Example: a 1725 x 840 print with 200 mm side parts: left "M 0 0 H 200 V 840 H 0 Z", right "M 1525 0 H 1725 V 840 H 1525 Z". Flat views use sheet.fills (rule 23) instead.
