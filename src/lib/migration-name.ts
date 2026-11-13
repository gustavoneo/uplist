/** A single unnamed/generic destination is identified by its registered connection. */
export function migrationPlaylistName(connectionName: string, servers: { id: string; name: string }[], selectedId: string): string {
  const named = servers.filter((server) => server.name.trim());
  const selected = named.find((server) => server.id === selectedId);
  return named.length > 1 && selected ? selected.name.trim() : connectionName.trim();
}