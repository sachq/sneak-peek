import { useState, type CSSProperties } from 'react';
import Cropper from 'react-easy-crop';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { cropToSquare, maxZoomFor, MIN_SIDE } from '../data/image';
import type { CropArea } from '../data/types';
import type { Settings } from '../game/types';

const ZOOM_LIMIT = 3;

interface CropDialogProps {
  /** URL of the picture to crop */
  source: string;
  /** Tiles per side in the game; the guidelines show where the tile edges will fall */
  gridSize: Settings['gridSize'];
  /** The square to start from, when adjusting an image that was cropped before */
  initialArea?: CropArea;
  /** Shown when the full picture is not available */
  note?: string;
  confirmLabel: string;
  onCancel: () => void;
  onDone: (image: Blob, area: CropArea) => void;
}

export function CropDialog({
  source,
  gridSize,
  initialArea,
  note,
  confirmLabel,
  onCancel,
  onDone,
}: CropDialogProps) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<CropArea | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // Zooming stops where the chosen square would drop below the minimum size.
  const [maxZoom, setMaxZoom] = useState(ZOOM_LIMIT);

  const confirm = async () => {
    if (!area) return;
    setBusy(true);
    try {
      onDone(await cropToSquare(source, area), area);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  const tracks = `repeat(${gridSize}, minmax(0, 1fr))`;

  return (
    <Dialog open onOpenChange={(open) => !open && onCancel()}>
      {/* The crop area sets the width; longer text wraps instead of widening the dialog.
          It fades in without scaling: the crop tool measures itself as it opens, and a
          scaled dialog would give it the wrong size. */}
      <DialogContent
        className="w-min data-closed:zoom-out-100 data-open:zoom-in-100 sm:max-w-none"
        showCloseButton={false}
      >
        <DialogHeader>
          <DialogTitle>Crop to a square</DialogTitle>
          <DialogDescription>
            Drag to move and use the slider to zoom. The lines show where the tile edges will be.
          </DialogDescription>
        </DialogHeader>
        <div className="relative size-crop overflow-hidden rounded-lg">
          <Cropper
            image={source}
            crop={crop}
            zoom={zoom}
            maxZoom={maxZoom}
            aspect={1}
            // The picture fills the square, so the crop frame and the guidelines are the whole area.
            objectFit="cover"
            showGrid={false}
            initialCroppedAreaPixels={initialArea}
            onMediaLoaded={(media) =>
              setMaxZoom(maxZoomFor(media.naturalWidth, media.naturalHeight, ZOOM_LIMIT))
            }
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={(_, pixels) => setArea(pixels)}
          />
          {/* One cell per tile. Dragging and zooming still reach the picture underneath. */}
          <div
            className="pointer-events-none absolute inset-0 grid grid-cols-(--tracks) grid-rows-(--tracks) border-t border-l border-crop-guide"
            style={{ '--tracks': tracks } as CSSProperties}
            aria-hidden
          >
            {Array.from({ length: gridSize * gridSize }, (_, index) => (
              <span key={index} className="border-r border-b border-crop-guide" />
            ))}
          </div>
        </div>
        <div className="grid gap-3">
          <Label id="crop-zoom">Zoom</Label>
          <Slider
            aria-labelledby="crop-zoom"
            min={1}
            max={maxZoom}
            step={0.01}
            disabled={maxZoom <= 1}
            value={[zoom]}
            onValueChange={([value]) => value !== undefined && setZoom(value)}
          />
        </div>
        {maxZoom < ZOOM_LIMIT && (
          <p className="text-muted-foreground">
            Zoom is limited so the image stays at least {MIN_SIDE}×{MIN_SIDE} pixels.
          </p>
        )}
        {note && <p className="text-muted-foreground">{note}</p>}
        {failed && (
          <Alert variant="destructive">
            <AlertDescription>This file could not be used. Try another image.</AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <Button variant="outline" type="button" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" disabled={!area || busy} onClick={() => void confirm()}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
