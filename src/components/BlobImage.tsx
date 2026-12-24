import { useMemo } from 'react';
import { useObjectUrls } from '../hooks/useObjectUrls';

/** A stored image. It is loaded only when it comes near the screen, and decoded off the main thread. */
export function BlobImage({ blob, alt, className }: { blob: Blob; alt: string; className?: string }) {
  const urls = useObjectUrls(useMemo(() => [blob], [blob]));
  return urls ? <img className={className} src={urls[0]} alt={alt} loading="lazy" decoding="async" /> : <div className={className} />;
}
