# Design Your House — Photo-to-3D House Configurator Setup, Admin & SketchUp-to-GLB Guide

## 1. Architecture Overview
- **Customer Routes:** `/design-your-house` (primary) and `/try-at-home` (both preserve existing header, footer, catalog, cart, and WhatsApp quote flows; Three.js is lazy-loaded strictly on these routes so homepage PageSpeed remains 98–100).
- **Server-Side Reconstruction API:** `app/api/house-reconstruct/route.ts` + `src/server/houseReconstructor.ts`
  - Validates uploaded photo orientation, blur (Laplacian variance), brightness, foliage obstruction, edge visibility, and multi-building detection.
  - Builds a unique procedural 3D exterior per photo (walls, roof shape, storeys, pillars, recessed openings, balconies strictly when observed, boundary walls, side stairs, and independently editable replaceable parts).
  - Unseen elevations (`left`, `right`, `rear`) are completed conservatively and labeled **`Estimated view`** until optional side/rear photos are uploaded.
  - Original gate/railing pixels are cleaned from the observed front texture so old steelwork never bleeds through replacements.
- **Private Project Storage:** Customer houses, placements, and exported binary `.GLB` files are saved privately in the customer's local IndexedDB (`MughalSteelPrivateHouseProjectsDB`) keyed by customer ID with full Save, Reopen, and Delete controls — never published to the public catalog.

## 2. Optional External Vision AI Credentials (Server-Side Only)
Out of the box, the server runs **Server Structural CV + Procedural 3D Exterior** at **\$0/photo** with zero external API keys required.
To upgrade architectural parsing to full Vision LLM extraction, set **one** of these server-only environment variables in Vercel Dashboard → Settings → Environment Variables (never expose them with `NEXT_PUBLIC_`):
- `GEMINI_API_KEY` — uses `gemini-2.5-flash` (~$0.001 / photo, generous free tier on Google AI Studio).
- `OPENAI_API_KEY` — uses `gpt-4o-mini` (~$0.003 / photo).

Check live server status anytime at `GET /api/house-reconstruct?action=capabilities`.

## 3. Hosting Requirements & Limits
- Standard Vercel Hobby/Pro Node.js Serverless Functions (`runtime = 'nodejs'`, `maxDuration = 60`).
- Max photo upload size: 12 MB (`JPG`, `PNG`, `WebP`), automatically orientation-corrected and downsampled to 1280px before upload.
- External processing disclosure checkbox is presented to customers before transferring photos; customers can delete their private house project and photo data at any time.

## 4. Admin Catalog Management & SketchUp-to-GLB Workflow
### Product Metadata Fields (`Product` in `src/types/index.ts`)
Each catalog product supports:
- `productCode`, `name`, `category`, `item`, `pricePerSqFt`, `images` (existing Admin Product Editor)
- Optional 3D configurator fields: `mountingRule` (`between_pillars` | `inside_opening` | `edge_path` | `spiral_landing`), `minSpanFt`, `maxSpanFt`, `transparentPngUrl`, `glbUrl`.
- Opaque product photos can be cleaned directly with the built-in **Remove Product BG (PNG)** tool (automatic border flood-fill + manual Erase/Restore brush).

### Prepared House Model / Product SketchUp-to-GLB Workflow
1. In **SketchUp**, group each replaceable section cleanly (`Main_Gate`, `Balcony_Railing`, `Window_Grille`, `Boundary_Wall`) and purge unused materials (`Window → Model Info → Statistics → Purge Unused`).
2. Orient the front elevation facing **`+Z`** with ground level at **`Y = 0`** and units in meters/feet.
3. Export via SketchUp **glTF / GLB Exporter** (or export `.dae`/`.obj` → open in **Blender** → `File → Export → glTF 2.0 (.glb)` with **Draco Compression** enabled and textures max `1024×1024` WebP/JPEG).
4. Keep final `.glb` under **5 MB** and **< 60,000 triangles** for smooth mobile touch orbiting.
5. Host the `.glb` in Supabase Storage / `public/models/` and link its URL in the product's `glbUrl` field (or import directly via the 3D studio).
