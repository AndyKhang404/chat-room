import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { avatarColor } from "../../utils/avatarColor";

export interface LightboxImage {
  src: string;
  messageId: string;
  senderName: string;
  createdAt: number;
}

interface LightboxProps {
  images: LightboxImage[];
  index: number;
  onNavigate: (index: number) => void;
  onClose: () => void;
}

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.25;

/** Xem ảnh fullscreen kiểu Messenger: header thông tin, prev/next, zoom, kéo ảnh, tải về. */
export function Lightbox({ images, index, onNavigate, onClose }: LightboxProps) {
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ startX: number; startY: number; baseX: number; baseY: number } | null>(null);

  const image = images[index];
  const hasPrev = index > 0;
  const hasNext = index < images.length - 1;

  const resetView = useCallback(() => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  }, []);

  // Đổi ảnh -> reset zoom/vị trí (render-phase reset)
  const [prevIndex, setPrevIndex] = useState(index);
  if (prevIndex !== index) {
    setPrevIndex(index);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" && hasPrev) onNavigate(index - 1);
      if (e.key === "ArrowRight" && hasNext) onNavigate(index + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, onNavigate, index, hasPrev, hasNext]);

  const zoomBy = (delta: number) =>
    setZoom((z) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z + delta)));

  const onPointerDown = (e: React.PointerEvent) => {
    if (zoom <= 1) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      baseX: offset.x,
      baseY: offset.y,
    };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    setOffset({
      x: drag.baseX + (e.clientX - drag.startX),
      y: drag.baseY + (e.clientY - drag.startY),
    });
  };
  const onPointerUp = () => {
    dragRef.current = null;
  };

  if (!image) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Xem ảnh"
      className="animate-fade-in fixed inset-0 z-50 flex flex-col bg-black/90"
    >
      {/* Header thông tin */}
      <div className="flex items-center gap-3 px-4 py-3">
        <div
          aria-hidden="true"
          className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white ${avatarColor(image.senderName)}`}
        >
          {image.senderName.charAt(0).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-sm font-semibold text-white">
            {image.senderName}
          </p>
          <p className="text-[11px] text-white/60">
            {new Intl.DateTimeFormat("vi-VN", {
              hour: "2-digit",
              minute: "2-digit",
              day: "2-digit",
              month: "2-digit",
              year: "numeric",
            }).format(image.createdAt)}
            {images.length > 1 && ` · ${index + 1}/${images.length}`}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => zoomBy(-ZOOM_STEP)}
            disabled={zoom <= MIN_ZOOM}
            aria-label="Thu nhỏ"
            className="rounded-full p-2 text-white/80 transition-colors hover:bg-white/10 disabled:opacity-30"
          >
            <ZoomOut size={18} />
          </button>
          <span className="w-11 text-center text-xs font-medium text-white/70">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={() => zoomBy(ZOOM_STEP)}
            disabled={zoom >= MAX_ZOOM}
            aria-label="Phóng to"
            className="rounded-full p-2 text-white/80 transition-colors hover:bg-white/10 disabled:opacity-30"
          >
            <ZoomIn size={18} />
          </button>
          <a
            href={image.src}
            download={`roomly-${image.messageId}`}
            aria-label="Tải ảnh về"
            className="rounded-full p-2 text-white/80 transition-colors hover:bg-white/10"
          >
            <Download size={18} />
          </a>
          <button
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-full p-2 text-white/80 transition-colors hover:bg-white/10"
          >
            <X size={20} />
          </button>
        </div>
      </div>

      {/* Vùng ảnh */}
      <div
        className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden"
        onClick={onClose}
      >
        {hasPrev && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onNavigate(index - 1);
            }}
            aria-label="Ảnh trước"
            className="absolute left-3 z-10 rounded-full bg-white/10 p-2.5 text-white transition-colors hover:bg-white/20"
          >
            <ChevronLeft size={22} />
          </button>
        )}

        <img
          src={image.src}
          alt={`Ảnh của ${image.senderName}`}
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => {
            e.stopPropagation();
            if (zoom > 1) resetView();
            else setZoom(2);
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          draggable={false}
          style={{
            transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
            cursor: zoom > 1 ? "grab" : "zoom-in",
          }}
          className="max-h-full max-w-full select-none object-contain transition-transform duration-150"
        />

        {hasNext && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onNavigate(index + 1);
            }}
            aria-label="Ảnh tiếp theo"
            className="absolute right-3 z-10 rounded-full bg-white/10 p-2.5 text-white transition-colors hover:bg-white/20"
          >
            <ChevronRight size={22} />
          </button>
        )}
      </div>
    </div>
  );
}
