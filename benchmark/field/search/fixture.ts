export const timestamp = "2025-03-05T14:00:00.000Z";
export const captureTime = "2025-03-06T15:00:00.000Z";

const indexes = [
  "catalog", "articles", "authors", "collections", "courses", "events",
  "guides", "journals", "maps", "members", "places", "resources",
].map((uid) => ({ uid, primaryKey: "id", createdAt: timestamp, updatedAt: timestamp }));

const records = ([
  ["Coastal Fieldbook", "Field guide", "North Coast", "Print"],
  ["Salt Marsh Atlas", "Reference", "Estuary", "PDF"],
  ["Harbor Weather Log", "Notebook", "Bay", "Print"],
  ["Island Trail Survey", "Field guide", "Outer Islands", "PDF"],
  ["Winter Tide Tables", "Reference", "North Coast", "Print"],
  ["Shorebird Census", "Survey", "Estuary", "CSV"],
  ["Dune Restoration", "Research brief", "Bay", "PDF"],
  ["Headland Footpaths", "Map", "North Coast", "Print"],
  ["Kelp Forest Survey", "Survey", "Outer Islands", "CSV"],
  ["Estuary Monitoring", "Research brief", "Estuary", "PDF"],
  ["Breakwater Plans", "Map", "Bay", "PDF"],
  ["Seagrass Journal", "Notebook", "Outer Islands", "Print"],
] as const).map(([title, category, region, format], i) => ({ id: `AT-${410 + i}`, title, category, region, format }));

const fields = ["id", "title", "category", "region", "format"];
const stats = {
  databaseSize: 43_984_912,
  usedDatabaseSize: 39_147_520,
  lastUpdate: timestamp,
  indexes: Object.fromEntries(indexes.map(({ uid }, i) => [uid, {
    numberOfDocuments: 32 + 47 * i,
    fieldDistribution: Object.fromEntries(fields.map((field) => [field, 32 + 47 * i])),
    isIndexing: false,
  }])),
};

const settings = {
  displayedAttributes: fields,
  searchableAttributes: ["title", "category", "region"],
  filterableAttributes: ["category", "region", "format"],
  sortableAttributes: ["title", "category"],
  rankingRules: ["words", "typo", "proximity", "attribute", "sort", "exactness"],
  stopWords: ["a", "an", "the"],
  synonyms: { shore: ["coast", "seaside"], survey: ["inventory", "census"] },
  distinctAttribute: null,
  pagination: { maxTotalHits: 1000 },
  faceting: { maxValuesPerFacet: 100 },
};

const keys = [
  ["Catalog Reader", "catalog", "search"],
  ["Atlas Publisher", "articles", "documents.add"],
  ["Collection Browser", "collections", "search"],
  ["Map Maintainer", "maps", "settings.get"],
  ["Member Export", "members", "documents.get"],
  ["Event Listings", "events", "search"],
  ["Journal Import", "journals", "documents.add"],
  ["Resource Viewer", "resources", "search"],
  ["Guide Editor", "guides", "documents.add"],
  ["Course Finder", "courses", "search"],
].map(([name, index, action], i) => ({
  name,
  uid: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
  key: `fixture-${i + 1}-invented-atlas-key-${308012 + i}`,
  indexes: [index],
  actions: [action],
  description: `Fixture permissions for ${index}`,
  expiresAt: i % 3 === 0 ? "2027-01-02T00:00:00.000Z" : null,
  createdAt: timestamp,
  updatedAt: timestamp,
}));

const taskTypes = ["documentAdditionOrUpdate", "settingsUpdate", "documentDeletion", "indexCreation"];
const tasks = indexes.map(({ uid }, i) => ({
  uid: 340 - i,
  indexUid: uid,
  status: i === 6 ? "failed" : "succeeded",
  type: taskTypes[i % taskTypes.length],
  canceledBy: null,
  details: { receivedDocuments: 30 + i * 4, indexedDocuments: 30 + i * 4 },
  error: null,
  duration: `PT${1 + (i % 5)}.${2 + i}S`,
  enqueuedAt: new Date(Date.parse(timestamp) - i * 7_200_000).toISOString(),
  startedAt: new Date(Date.parse(timestamp) - i * 7_200_000 + 900).toISOString(),
  finishedAt: new Date(Date.parse(timestamp) - i * 7_200_000 + 2300).toISOString(),
}));

type SearchRequest = { q?: string; filter?: string; offset?: number; limit?: number };

export function responseFor(path: string, method: string, params: URLSearchParams, search?: SearchRequest) {
  if (method === "POST" && path === "/indexes/catalog/search") {
    const { q = "", filter, offset = 0, limit = 20 } = search ?? {};
    const results = records.filter(({ title, category, region, format }) =>
      [title, category, region].some((value) => value.toLowerCase().includes(q.toLowerCase())) &&
      (!filter || filter === `format = "${format}"`),
    );
    return { hits: results.slice(offset, offset + limit), query: q, processingTimeMs: 4, limit, offset, estimatedTotalHits: results.length };
  }
  if (method !== "GET") return;

  switch (path) {
    case "/health": return { status: "available" };
    case "/stats": return stats;
    case "/version": return { pkgVersion: "1.13.3", commitDate: timestamp, commitSha: "fixture" };
    case "/indexes": return { results: indexes, total: indexes.length, limit: 20, offset: 0 };
    case "/indexes/catalog": return indexes[0];
    case "/indexes/catalog/settings": return settings;
    case "/keys": return { results: keys, total: keys.length, limit: 20, offset: 0 };
    case "/tasks": {
      const results = params.get("statuses") ? [] : tasks;
      return { results, total: results.length, limit: 20, from: results[0]?.uid ?? null, next: null };
    }
  }
}
