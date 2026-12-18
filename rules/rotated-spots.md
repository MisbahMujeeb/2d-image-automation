---
description: Print spots drawn at an angle: garments (collar, sleeve) and bags (handles).
scope: specific
families: garment, bag
---
24. Rotated spots (sleeve lengthwise, collar, anything the datasheet draws at an angle): rotation = degrees, clockwise positive, that turn the datasheet width × height rectangle into the drawn spot (0 = width runs left-right on the image, 90 = width runs top-bottom). imageBox = the area the rotated spot covers on the image: its axis-aligned bounding rectangle as drawn, measured on the image. A strip running down a sleeve is a tall narrow box covering the whole strip, from where it starts to where it ends. Never give the unrotated box; the code works out the scale from your box.
