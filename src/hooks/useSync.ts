import { useSyncExternalStore } from 'react';
import { syncStore, type SyncState } from '../data/sync/run';

/** The account and sync state, kept up to date. */
export const useSync = (): SyncState => useSyncExternalStore(syncStore.subscribe, syncStore.get);
