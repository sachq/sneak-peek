/** The square cut out of a picture, in that picture's pixels */
export interface CropArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Round {
  id: string;
  /** Square, resized to about 1000x1000 on upload */
  image: Blob;
  /** Title shown at the reveal */
  answer: string;
  /** Short text shown under the title */
  description: string;
  /**
   * The uncropped picture and the square last cut from it. The reveal zooms out to
   * it, and the pack editor uses it to adjust the crop. Older rounds do not have it.
   */
  source?: { image: Blob; area: CropArea };
}

export interface Pack {
  id: string;
  name: string;
  /** One category for the whole pack, shown as a hint when the setting is on. Empty until the admin sets it. */
  category: string;
  rounds: Round[];
  /**
   * Listed in the gallery, where other signed-in hosts can copy it. Off unless the host
   * ticks it; it takes effect once the pack has synced to the host's account.
   */
  isPublic?: boolean;
  /** When the pack was last saved, in milliseconds; set on every save. Sync keeps the newer copy. */
  updatedAt?: number;
}
