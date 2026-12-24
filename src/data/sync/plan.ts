/** What sync needs to know about a pack in this browser */
export interface LocalStamp {
  id: string;
  updatedAt: number;
}

/** What sync needs to know about a pack on the server */
export interface RemoteStamp {
  id: string;
  updatedAt: number;
}

/** A pack deleted in this browser */
export interface DeletedStamp {
  id: string;
  deletedAt: number;
}

export interface SyncPlan {
  /** Send this browser's copy to the server */
  push: string[];
  /** Fetch the server's copy into this browser */
  pull: string[];
  /** Remove from this browser: deleted on another device */
  deleteLocal: string[];
  /** Delete from the server: deleted in this browser */
  deleteRemote: string[];
  /** Delete markers in this browser that have done their job */
  forget: string[];
}

/**
 * Decides what to copy where. The rule throughout is that the latest change wins,
 * whether that change was an edit or a delete. Times are milliseconds.
 *
 * The server keeps nothing of a deleted pack. `synced` lists the packs this browser
 * has seen on the server, each with the save time of the copy that matched: a pack
 * in that list that the server no longer has was deleted on another device.
 */
export function planSync(
  local: LocalStamp[],
  remote: RemoteStamp[],
  localDeleted: DeletedStamp[],
  synced: LocalStamp[] = [],
): SyncPlan {
  const plan: SyncPlan = { push: [], pull: [], deleteLocal: [], deleteRemote: [], forget: [] };
  const here = new Map(local.map((pack) => [pack.id, pack]));
  const there = new Map(remote.map((pack) => [pack.id, pack]));
  const gone = new Map(localDeleted.map((pack) => [pack.id, pack]));
  const seen = new Map(synced.map((pack) => [pack.id, pack]));

  for (const id of new Set([...here.keys(), ...there.keys(), ...gone.keys()])) {
    const mine = here.get(id);
    const theirs = there.get(id);
    const marker = gone.get(id);

    // A pack saved again after it was deleted here is simply a pack again.
    if (marker && mine) plan.forget.push(id);

    if (marker && !mine) {
      if (!theirs) {
        plan.forget.push(id);
      } else if (theirs.updatedAt > marker.deletedAt) {
        // Edited elsewhere after it was deleted here: the edit wins.
        plan.pull.push(id);
        plan.forget.push(id);
      } else {
        plan.deleteRemote.push(id);
      }
      continue;
    }

    if (mine && !theirs) {
      const known = seen.get(id);
      // Was on the server and is gone: deleted elsewhere, so gone here too, unless
      // it was edited here since it was last in step with the server.
      if (known && mine.updatedAt <= known.updatedAt) plan.deleteLocal.push(id);
      else plan.push.push(id);
    } else if (!mine && theirs) {
      plan.pull.push(id);
    } else if (mine && theirs) {
      if (mine.updatedAt > theirs.updatedAt) {
        plan.push.push(id);
      } else if (mine.updatedAt < theirs.updatedAt) {
        plan.pull.push(id);
      }
    }
  }
  return plan;
}

/** Which copy of the settings to keep: 'push' this browser's, 'pull' the server's, or neither. */
export function planSettings(localAt: number, remoteAt: number | null): 'push' | 'pull' | null {
  if (remoteAt === null) return localAt > 0 ? 'push' : null;
  if (localAt > remoteAt) return 'push';
  if (localAt < remoteAt) return 'pull';
  return null;
}
