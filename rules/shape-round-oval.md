---
description: Round, oval and rounded-corner shapes: stickers, coasters, labels, round objects.
scope: specific
families: flat, drinkware
---
16. Shape: rounded:true ONLY when the printable area itself is a circle (width and height almost equal) — a round sticker, a round coaster. A rectangle or square print spot on a round object (lid engraving, label on a round carafe) is NOT rounded: set rounded null. For a fixed size, one view per shape. Oval / ellipse that is the print shape → path is an ellipse filling widthMm × heightMm. Slightly rounded corners with a stated radius → borderRadius in mm, not rounded. For custom_size ONLY: round and oval are the SAME view. Do not set rounded. Set path to this circle, which the editor stretches into an oval when width and height differ: "M0 0 L0 0 M100 100 L100 100 M0 50 A50 50 0 1 0 100 50 A50 50 0 1 0 0 50 Z".
