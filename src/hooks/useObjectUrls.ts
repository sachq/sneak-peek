import { useEffect, useState } from 'react';

/** Display URLs for stored images, or null until they are ready. Pass a stable array. */
export function useObjectUrls(blobs: Blob[]): string[] | null {
  const [urls, setUrls] = useState<string[] | null>(null);
  useEffect(() => {
    const created = blobs.map((blob) => URL.createObjectURL(blob));
    setUrls(created);
    return () => created.forEach((url) => URL.revokeObjectURL(url));
  }, [blobs]);
  return urls;
}
