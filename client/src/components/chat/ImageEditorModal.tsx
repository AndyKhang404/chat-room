import { useCallback, useEffect, useRef, useState } from "react";
import ReactCrop, { type Crop, type PixelCrop } from "react-image-crop";
import "react-image-crop/dist/ReactCrop.css";
import {
  Check,
  Crop as CropIcon,
  PenLine,
  RotateCw,
  Type,
  Undo2,
  X,
} from "lucide-react";

/**
 * Editor ảnh trước khi gửi: crop (react-image-crop) + vẽ pen + thêm text,
 * render bằng canvas thuần. "Xong" export PNG -> File mới -> chạy lại flow
 * upload bình thường (giữ đúng contract upload trước, gửi bằng id).
 */

interface Stroke {
  color: string;
  width: number;
  points: { x: number; y: number }[];
}

interface TextAnno {
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
}

type Tool = "draw" | "text" | "crop";
type Action = "stroke" | "text" | "base";

const COLORS = ["#EF4444", "#F59E0B", "#10B981", "#3B82F6", "#8B5CF6", "#FFFFFF"];
const WIDTHS = [4, 8, 14];
const TEXT_SIZES = [0.03, 0.05, 0.075]; // tỷ lệ theo chiều rộng canvas

interface ImageEditorModalProps {
  file: File;
  onApply: (file: File) => void;
  onClose: () => void;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Không đọc được ảnh"));
    img.src = url;
  });
}

export function ImageEditorModal({ file, onApply, onClose }: ImageEditorModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cropImgRef = useRef<HTMLImageElement>(null);

  const [base, setBase] = useState<HTMLImageElement | null>(null);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [texts, setTexts] = useState<TextAnno[]>([]);
  const [actions, setActions] = useState<Action[]>([]);
  const [baseHistory, setBaseHistory] = useState<string[]>([]);
  const [tool, setTool] = useState<Tool>("draw");
  const [color, setColor] = useState(COLORS[0]);
  const [lineWidth, setLineWidth] = useState(WIDTHS[1]);
  const [textSizeIdx, setTextSizeIdx] = useState(1);
  const [textDraft, setTextDraft] = useState<{
    x: number;
    y: number;
    value: string;
    cw: number;
    ch: number;
  } | null>(null);
  const [crop, setCrop] = useState<Crop>();
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const drawingRef = useRef<Stroke | null>(null);

  // Load ảnh gốc vào base. Tạo object URL riêng trong effect: StrictMode (dev)
  // chạy effect 2 lần — nếu dùng chung 1 URL từ useMemo thì cleanup lần 1
  // revoke URL trước khi ảnh kịp load -> canvas đen.
  useEffect(() => {
    let cancelled = false;
    const url = URL.createObjectURL(file);
    loadImage(url)
      .then((img) => {
        if (!cancelled) setBase(img);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  // Render base + annotations ra canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !base) return;
    canvas.width = base.naturalWidth;
    canvas.height = base.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(base, 0, 0);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const stroke of strokes) {
      if (stroke.points.length < 2) continue;
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.width;
      ctx.beginPath();
      ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
      for (const p of stroke.points.slice(1)) ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
    for (const t of texts) {
      ctx.font = `600 ${t.size}px "Inter Variable", sans-serif`;
      ctx.fillStyle = t.color;
      ctx.strokeStyle = "rgba(0,0,0,0.55)";
      ctx.lineWidth = Math.max(2, t.size / 8);
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillText(t.text, t.x, t.y);
    }
  }, [base, strokes, texts]);

  const toCanvasCoords = (e: React.PointerEvent | React.MouseEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (tool === "draw") {
      const p = toCanvasCoords(e);
      drawingRef.current = { color, width: lineWidth, points: [p] };
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    } else if (tool === "text") {
      const p = toCanvasCoords(e);
      const canvas = canvasRef.current;
      setTextDraft({
        x: p.x,
        y: p.y,
        value: "",
        cw: canvas?.width ?? 1,
        ch: canvas?.height ?? 1,
      });
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const current = drawingRef.current;
    if (!current || tool !== "draw") return;
    current.points.push(toCanvasCoords(e));
    // vẽ realtime: nét đang vẽ luôn nằm cuối mảng strokes
    setStrokes((prev) => [
      ...prev.filter((s) => s !== current),
      { ...current, points: [...current.points] },
    ]);
  };

  const onPointerUp = () => {
    if (drawingRef.current) {
      drawingRef.current = null;
      setActions((prev) => [...prev, "stroke"]);
    }
  };

  const commitText = () => {
    if (!textDraft || !base) return;
    if (textDraft.value.trim()) {
      const size = Math.round(base.naturalWidth * TEXT_SIZES[textSizeIdx]);
      setTexts((prev) => [
        ...prev,
        { x: textDraft.x, y: textDraft.y, text: textDraft.value.trim(), color, size },
      ]);
      setActions((prev) => [...prev, "text"]);
    }
    setTextDraft(null);
  };

  // Bake mọi annotation vào base mới (dùng cho crop/rotate)
  const bake = useCallback(
    async (transform: (ctx: CanvasRenderingContext2D, src: HTMLCanvasElement) => void) => {
      const src = canvasRef.current;
      if (!src || !base) return null;
      const out = document.createElement("canvas");
      const ctx = out.getContext("2d");
      if (!ctx) return null;
      transform(ctx, src);
      return loadImage(out.toDataURL("image/png"));
    },
    [base]
  );

  const applyBaked = (img: HTMLImageElement, historySnapshot: string | null) => {
    if (!base) return;
    // Undo về đúng composite (base + annotation) trước khi bake
    if (historySnapshot) {
      setBaseHistory((prev) => [...prev, historySnapshot]);
    }
    setBase(img);
    setStrokes([]);
    setTexts([]);
    setTextDraft(null);
    setActions((prev) => [...prev, "base"]);
  };

  const confirmCrop = async () => {
    const cropImg = cropImgRef.current;
    if (!cropImg || !crop?.width || !crop.height) {
      setCrop(undefined);
      setTool("draw");
      return;
    }
    const scaleX = cropImg.naturalWidth / cropImg.width;
    const scaleY = cropImg.naturalHeight / cropImg.height;
    const px: PixelCrop = {
      x: crop.x * scaleX,
      y: crop.y * scaleY,
      width: crop.width * scaleX,
      height: crop.height * scaleY,
      unit: "px",
    };
    // Canvas chính đang unmount ở chế độ crop -> cắt trực tiếp từ <img> nguồn
    const out = document.createElement("canvas");
    out.width = px.width;
    out.height = px.height;
    const ctx = out.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(cropImg, px.x, px.y, px.width, px.height, 0, 0, px.width, px.height);
    const img = await loadImage(out.toDataURL("image/png"));
    applyBaked(img, cropSrc);
    setCrop(undefined);
    setTool("draw");
  };

  const rotate = async () => {
    const img = await bake((ctx, src) => {
      ctx.canvas.width = src.height;
      ctx.canvas.height = src.width;
      ctx.translate(src.height / 2, src.width / 2);
      ctx.rotate(Math.PI / 2);
      ctx.drawImage(src, -src.width / 2, -src.height / 2);
    });
    if (img) applyBaked(img, canvasRef.current?.toDataURL("image/png") ?? null);
  };

  const undo = async () => {
    const last = actions[actions.length - 1];
    if (!last) return;
    setActions((prev) => prev.slice(0, -1));
    if (last === "stroke") setStrokes((prev) => prev.slice(0, -1));
    else if (last === "text") setTexts((prev) => prev.slice(0, -1));
    else {
      const prevUrl = baseHistory[baseHistory.length - 1];
      setBaseHistory((prev) => prev.slice(0, -1));
      if (prevUrl) setBase(await loadImage(prevUrl));
    }
  };

  const apply = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setApplying(true);
    const toBlob = (type: string, quality?: number) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

    let blob = await toBlob("image/png");
    let ext = "png";
    let mime = "image/png";
    if (blob && blob.size > 5 * 1024 * 1024) {
      const jpgBlob = await toBlob("image/jpeg", 0.9);
      if (jpgBlob) {
        blob = jpgBlob;
        ext = "jpg";
        mime = "image/jpeg";
      }
    }
    setApplying(false);
    if (!blob) return;
    const name = file.name.replace(/\.\w+$/, "") + `-edited.${ext}`;
    onApply(new File([blob], name, { type: mime }));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if ((e.ctrlKey || e.metaKey) && e.key === "z") {
        e.preventDefault();
        void undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const toolButton = (
    id: Tool,
    label: string,
    icon: React.ReactNode
  ) => (
    <button
      onClick={() => {
        if (id === "crop") {
          // Chụp composite hiện tại làm nguồn cắt (canvas sắp bị unmount)
          setCropSrc(canvasRef.current?.toDataURL() ?? null);
          setCrop(undefined);
        }
        setTool(id);
      }}
      aria-pressed={tool === id}
      title={label}
      className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors ${
        tool === id
          ? "bg-primary-light text-primary"
          : "text-muted hover:bg-surface-hover hover:text-ink"
      }`}
    >
      {icon}
      {label}
    </button>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Chỉnh sửa ảnh"
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
          <p className="text-sm font-semibold text-ink">Chỉnh sửa ảnh trước khi gửi</p>
          <button
            onClick={onClose}
            aria-label="Đóng trình chỉnh sửa"
            className="rounded-lg p-1.5 text-muted transition-colors hover:bg-surface-hover hover:text-ink"
          >
            <X size={17} />
          </button>
        </div>

        <div className="flex min-h-0 flex-1">
          {/* Toolbar trái */}
          <div className="flex w-36 shrink-0 flex-col gap-1 border-r border-border p-2">
            {toolButton("draw", "Vẽ", <PenLine size={14} />)}
            {toolButton("text", "Thêm chữ", <Type size={14} />)}
            {toolButton("crop", "Cắt ảnh", <CropIcon size={14} />)}
            <button
              onClick={() => void rotate()}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-muted transition-colors hover:bg-surface-hover hover:text-ink"
            >
              <RotateCw size={14} />
              Xoay 90°
            </button>
            <button
              onClick={() => void undo()}
              disabled={actions.length === 0}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-muted transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-40"
            >
              <Undo2 size={14} />
              Hoàn tác
            </button>

            {tool !== "crop" && (
              <div className="mt-2 border-t border-border pt-2">
                <p className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-wide text-muted">
                  Màu
                </p>
                <div className="grid grid-cols-3 gap-1.5 px-1">
                  {COLORS.map((c) => (
                    <button
                      key={c}
                      onClick={() => setColor(c)}
                      aria-label={`Chọn màu ${c}`}
                      aria-pressed={color === c}
                      style={{ backgroundColor: c }}
                      className={`h-6 w-6 rounded-full border border-border transition-transform ${
                        color === c ? "scale-110 ring-2 ring-primary" : ""
                      }`}
                    />
                  ))}
                </div>
                {tool === "draw" && (
                  <>
                    <p className="mb-1.5 mt-3 px-1 text-[10px] font-semibold uppercase tracking-wide text-muted">
                      Nét vẽ
                    </p>
                    <div className="flex gap-1.5 px-1">
                      {WIDTHS.map((w) => (
                        <button
                          key={w}
                          onClick={() => setLineWidth(w)}
                          aria-label={`Nét ${w}px`}
                          aria-pressed={lineWidth === w}
                          className={`flex h-7 flex-1 items-center justify-center rounded-lg transition-colors ${
                            lineWidth === w
                              ? "bg-primary-light"
                              : "hover:bg-surface-hover"
                          }`}
                        >
                          <span
                            className="rounded-full bg-ink"
                            style={{ width: w, height: w }}
                          />
                        </button>
                      ))}
                    </div>
                  </>
                )}
                {tool === "text" && (
                  <>
                    <p className="mb-1.5 mt-3 px-1 text-[10px] font-semibold uppercase tracking-wide text-muted">
                      Cỡ chữ
                    </p>
                    <div className="flex gap-1.5 px-1">
                      {["S", "M", "L"].map((s, i) => (
                        <button
                          key={s}
                          onClick={() => setTextSizeIdx(i)}
                          aria-pressed={textSizeIdx === i}
                          className={`h-7 flex-1 rounded-lg text-xs font-bold transition-colors ${
                            textSizeIdx === i
                              ? "bg-primary-light text-primary"
                              : "text-muted hover:bg-surface-hover"
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Canvas trung tâm */}
          <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-background p-4">
            {tool === "crop" && cropSrc ? (
              <div>
                <ReactCrop
                  crop={crop}
                  onChange={(c) => setCrop(c)}
                  className="max-h-[55vh]"
                >
                  <img
                    ref={cropImgRef}
                    src={cropSrc}
                    alt="Ảnh đang cắt"
                    className="max-h-[55vh] object-contain"
                  />
                </ReactCrop>
                <div className="mt-3 flex justify-center gap-2">
                  <button
                    onClick={() => {
                      setCrop(undefined);
                      setTool("draw");
                    }}
                    className="rounded-lg px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-surface-hover"
                  >
                    Huỷ cắt
                  </button>
                  <button
                    onClick={() => void confirmCrop()}
                    disabled={!crop?.width}
                    className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-40"
                  >
                    <Check size={13} /> Áp dụng cắt
                  </button>
                </div>
              </div>
            ) : (
              <div className="relative">
                <canvas
                  ref={canvasRef}
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  className="max-h-[58vh] max-w-full rounded-lg object-contain"
                  style={{
                    cursor: tool === "draw" ? "crosshair" : tool === "text" ? "text" : "default",
                    touchAction: "none",
                  }}
                />
                {textDraft && (
                  <input
                    autoFocus
                    value={textDraft.value}
                    onChange={(e) =>
                      setTextDraft({ ...textDraft, value: e.target.value })
                    }
                    onBlur={commitText}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") commitText();
                      if (e.key === "Escape") setTextDraft(null);
                    }}
                    placeholder="Nhập chữ…"
                    aria-label="Nhập chữ lên ảnh"
                    style={{
                      left: `${(textDraft.x / textDraft.cw) * 100}%`,
                      top: `${(textDraft.y / textDraft.ch) * 100}%`,
                      color,
                    }}
                    className="absolute min-w-28 -translate-y-full rounded-md border border-primary bg-surface px-1.5 py-0.5 text-sm outline-none"
                  />
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-border px-4 py-2.5">
          <button
            onClick={onClose}
            className="rounded-xl px-3.5 py-2 text-sm font-medium text-muted transition-colors hover:bg-surface-hover hover:text-ink"
          >
            Huỷ
          </button>
          <button
            onClick={() => void apply()}
            disabled={!base || applying || tool === "crop"}
            className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all hover:bg-primary-hover active:scale-95 disabled:opacity-40"
          >
            {applying ? "Đang xử lý…" : "Xong"}
          </button>
        </div>
      </div>
    </div>
  );
}
