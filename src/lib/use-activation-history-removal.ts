import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { removeOwnActivationHistory } from "./activation-history.functions";
import type { ActivationHistoryEntry } from "./activation-history";

export function useActivationHistoryRemoval(userId: string) {
  const client = useQueryClient();
  const remove = useServerFn(removeOwnActivationHistory);
  return async (ids: string[]) => {
    await remove({ data: { ids } });
    const removed = new Set(ids);
    client.setQueryData<ActivationHistoryEntry[]>(["activation-history", userId], (rows) => rows?.filter((row) => !removed.has(row.id)));
    await client.invalidateQueries({ queryKey: ["activation-history", userId] });
  };
}