const text = (value, max = 120) =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= max;
function strings(value, limit = 100) {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= limit &&
    value.every((item) => text(item)) &&
    new Set(value).size === value.length
  );
}
export function parseReferenceData(data) {
  if (
    !data ||
    !text(data.version, 80) ||
    !strings(data.categories) ||
    !Array.isArray(data.locations) ||
    !data.locations.length ||
    data.locations.length > 500 ||
    !data.locations.every(
      (location) =>
        location && text(location.id) && text(location.name) && strings(location.rooms)
    ) ||
    new Set(data.locations.map((location) => location.id)).size !==
      data.locations.length
  ) {
    throw Error(
      'The server returned invalid reference lists. Previously saved choices remain on this device.'
    );
  }
  // Cache only these domain values, never a whole API response or session token.
  return {
    version: data.version,
    locations: data.locations.map((location) => ({
      id: location.id,
      name: location.name,
      rooms: [...location.rooms]
    })),
    categories: [...data.categories]
  };
}
