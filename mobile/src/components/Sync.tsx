import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, Text } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { drainOutbox } from "@/lib/outbox";

/** Sends what is queued on the phone and fetches everything again, so something created on the
 *  desktop shows up right away instead of at the next 30 s poll. */
export function useSync() {
  const queryClient = useQueryClient();
  const [syncing, setSyncing] = useState(false);

  const sync = useCallback(async () => {
    setSyncing(true);
    try {
      await drainOutbox();
    } catch {
      // The outbox keeps its items and retries later; still refresh what can be read.
    }
    try {
      await queryClient.invalidateQueries();
    } finally {
      setSyncing(false);
    }
  }, [queryClient]);

  return { sync, syncing };
}

/** Header button shown on every screen. */
export function SyncButton() {
  const { sync, syncing } = useSync();
  return (
    <Pressable onPress={sync} disabled={syncing} hitSlop={10} accessibilityLabel="Sincronizar">
      {syncing ? <ActivityIndicator color="#fff" /> : <Text style={{ fontSize: 18 }}>🔄</Text>}
    </Pressable>
  );
}

/** Pull-to-refresh with the same behaviour as the header button. Use as
 *  `<ScrollView refreshControl={useSyncRefreshControl()}>`. */
export function useSyncRefreshControl() {
  const { sync, syncing } = useSync();
  return <RefreshControl refreshing={syncing} onRefresh={sync} tintColor="#888" />;
}
