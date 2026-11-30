import { buildSearchIndex } from '~/lib/search-index';

// Written to `out/search-index.json` by the static export; the palette fetches it on first open.
export const dynamic = 'force-static';

export function GET() {
  return Response.json(buildSearchIndex());
}
