# Giz Presentation & Slide Authoring

The requested deliverable is a presentation: editable PPTX and, when requested,
PDF. Choose the design workflow from the user's intent. Image-designed proposals
start with complete slide images; direct SVG authoring remains an option.
`slides.create/read/edit/inspect/export` share one Drive document for reconstruction
and subsequent edits. The SVG is an intermediate representation and live preview;
it must not dictate or simplify the image model's design.

## Image-designed proposals

1. Read the source material and reference pages. Establish the audience, narrative,
   approved wording, numbers and sources. Retain this content separately from image
   recognition: generated pixels do not override approved facts.
2. Discover the requested image model with `model.list/model.get`. Use its actual
   quality, size and reference-image contract. Honor the requested model; report a
   failure instead of silently substituting the default or a cheaper model. Use
   `model.run` with the exact retrieved input schema for model-specific quality or
   variant controls, including subsequent reference-image cleanup.
3. Generate **complete slide designs**, including typography, headings, body copy,
   diagrams, cards and artwork, through the existing image generation tools. Match
   the reference's visual ambition, information density and aspect ratio. Pass reference images
   to maintain composition and consistent design across pages. Save the finished
   slide images in Drive; they are the visual targets for conversion.
4. Inspect each target at readable resolution. Inventory all visible components,
   including icons and decorative marks, before cleanup; account for every one in
   the reconstructed layers. Reconstruct its actual composition,
   text bounds, line breaks, hierarchy, colors, borders and grouping in reference
   pixel coordinates. Do not redesign it as a generic template. Native text uses
   the approved source wording even where the image misspells or changes a number.
5. Extract photographs, logos and complex artwork with `assets` pixel crops.
   Where editable labels overlap artwork, edit the original image through
   the same image model and quality settings with that reference. Remove only the
   labels and preserve the composition. Inspect the cleaned pixels for leftover glyphs and unwanted design
   changes. Cropping alone does not clean text; flat masks cannot restore complex
   backgrounds. Rebuild simple cards, lines, arrows and labels as native objects.
   If retaining a background layer, remove those editable objects from its pixels
   too: moving a card or text box must not leave its original raster version behind.
6. Compose the reconstructed layers in one SVG document. Match the actual reference
   dimensions on every page, preserve stable object IDs and logical `g` groups,
   and use visible `text`/`tspan` with explicit line baselines and page fonts.
   Do not outline glyphs or use invisible text over full-slide screenshots.
   Preserve notes/citations and the original design image Drive path in each page's
   `desc` so future edits can repeat the same reference comparison. Match the
   reference typography and geometry; do not shrink body copy merely to hide an incorrect reconstruction.
7. Run `slides.inspect` with `previewPages` and corresponding `referenceImages`.
   This renders the deck once through PPTX and LibreOffice and returns each
   original image beside its exported counterpart in the observation sequence.
   Compare composition, artwork, typography, line breaks, content and cleanliness.
   `info.export.textBounds` gives measured rendered lines in SVG coordinates;
   use them to correct placement through `slides.read/edit`, then inspect again.
   The technical `passed` flag does not measure similarity to the reference.
8. Export the exact inspected revision with `slides.export`. Deliver the PPTX/PDF,
   retain the original design images and editable source, and disclose raster-only
   areas or unresolved differences. LibreOffice rendering does not establish pixel
   identity in Microsoft PowerPoint.

## Direct SVG authoring

When direct vector authoring suits the request, create native text, shapes, groups
and optional artwork directly, then use the same inspection and export path.
This option does not replace a requested image-model design workflow. The live
SVG editor and PowerPoint use different text renderers.

## Canonical source and asset placement

```json
{
  "path": "Proposals/inventory.svg",
  "content": "<svg xmlns=\"http://www.w3.org/2000/svg\" id=\"deck\" viewBox=\"0 0 1920 1080\"><svg data-slide=\"true\" id=\"slide-1\" viewBox=\"0 0 1920 1080\"><title>Inventory</title><rect width=\"1920\" height=\"1080\" fill=\"#FFFFFF\"/><image id=\"hero\" x=\"1000\" y=\"100\" width=\"800\" height=\"600\"/><g id=\"value\"><rect x=\"80\" y=\"160\" width=\"840\" height=\"320\" rx=\"16\" fill=\"#EEF4FA\"/><text id=\"headline\" x=\"120\" y=\"250\" font-family=\"sans-serif\" font-size=\"48\" fill=\"#123456\">Inventory Overview</text></g></svg></svg>",
  "assets": {
    "hero": { "path": "Proposals/artwork.png", "crop": { "left": 620, "top": 70, "width": 800, "height": 600 } }
  }
}
```

Asset paths are relative to the Drive root. A plain string embeds the whole image;
`{path,crop}` extracts exact pixels after EXIF orientation, without resizing.
SVG geometry controls placement. Out-of-bounds crops fail before saving. The same
asset map works for creation and element edits; an existing image requires its
replacement fingerprint. Embedded bytes make the saved document self-contained.

`slides.read` returns a compact outline. Selected text/shapes return exact XML and
opaque `before` values. Images and groups containing images return attributes and
`imageIds` instead of embedded bytes. Use `changes:[{id,before,attributes:{x:"80"}}]`
to change geometry without resending content; `null` removes an attribute. Use
`attributes:{}` together with `assets` to replace artwork. Attribute changes and
`after` XML replacements are mutually exclusive and share the same fingerprint/CAS.
Read individual child IDs when changing the contents of a group. Insert a page under the root with `slides.edit.inserts`; preserve
unrelated objects. Whole-document replacement requires `expectedRevision`.

Inspection example: `slides.inspect({path:"Proposals/inventory.svg", expectedRevision,
previewPages:[1], referenceImages:[{page:1,path:"Proposals/design-1.png"}], language:"ko-KR"})`. Export requires `path`, `expectedRevision`, `format` (`pptx` or
`pdf`) and a new `outputPath`. Set `language:"ko-KR"` for Korean. `reversePages`
changes export page order only when requested for the actual printing workflow.
