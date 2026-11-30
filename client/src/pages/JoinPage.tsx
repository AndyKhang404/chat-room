import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Moon, Sun } from "lucide-react";
import { chatApi } from "../services";
import { useTheme } from "../hooks/useTheme";
import { RoomIcon } from "../components/common/RoomIcon";
import { saveSession } from "../types/session";
import type { Room } from "../types/room";

export function JoinPage() {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [displayName, setDisplayName] = useState("");
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ name?: string; room?: string }>({});

  useEffect(() => {
    let cancelled = false;
    chatApi.getRooms().then((list) => {
      if (!cancelled) setRooms(list);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const join = () => {
    const next: typeof errors = {};
    if (!displayName.trim()) next.name = "Vui lòng nhập tên hiển thị.";
    if (!selectedRoomId) next.room = "Hãy chọn một phòng để tham gia.";
    setErrors(next);
    if (next.name || next.room || !selectedRoomId) return;
    saveSession({ displayName: displayName.trim(), roomId: selectedRoomId });
    navigate("/chat");
  };

  return (
    <div className="flex min-h-full flex-col items-center justify-center bg-background px-4 py-10 transition-colors">
      <button
        onClick={toggleTheme}
        aria-label={theme === "dark" ? "Chuyển sang sáng" : "Chuyển sang tối"}
        className="absolute right-5 top-5 rounded-xl border border-border bg-surface p-2.5 text-muted transition-colors hover:text-ink"
      >
        {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
      </button>

      <div className="w-full max-w-xl">
        <div className="mb-8 text-center">
          {theme === "dark" ? (
            <>
              <img
                src="/logo-icon.png"
                alt="Roomly logo"
                className="mx-auto mb-4 h-14 w-14 rounded-2xl object-cover shadow-lg shadow-primary/25"
              />
              <h1 className="text-2xl font-bold tracking-tight text-ink">
                Welcome to Roomly
              </h1>
            </>
          ) : (
            <>
              <img
                src="/logo-horizontal.png"
                alt="Roomly"
                className="mx-auto mb-4 h-12 w-auto"
              />
              <h1 className="text-2xl font-bold tracking-tight text-ink">
                Welcome to Roomly
              </h1>
            </>
          )}
          <p className="mt-1.5 text-sm text-muted">
            Connect, share and collaborate together.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm">
          <label
            htmlFor="display-name"
            className="mb-1.5 block text-sm font-semibold text-ink"
          >
            Tên hiển thị
          </label>
          <input
            id="display-name"
            value={displayName}
            onChange={(e) => {
              setDisplayName(e.target.value);
              if (errors.name) setErrors((p) => ({ ...p, name: undefined }));
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") join();
            }}
            placeholder="VD: Minh Anh"
            maxLength={40}
            autoFocus
            aria-invalid={!!errors.name}
            aria-describedby={errors.name ? "name-error" : undefined}
            className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-ink outline-none transition-all placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
          {errors.name && (
            <p id="name-error" role="alert" className="mt-1.5 text-xs font-medium text-error">
              {errors.name}
            </p>
          )}

          <p className="mb-2 mt-5 text-sm font-semibold text-ink">Chọn phòng</p>
          <div
            role="radiogroup"
            aria-label="Chọn phòng"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2"
          >
            {rooms.map((room) => {
              const selected = room.id === selectedRoomId;
              return (
                <button
                  key={room.id}
                  role="radio"
                  aria-checked={selected}
                  onClick={() => {
                    setSelectedRoomId(room.id);
                    if (errors.room) setErrors((p) => ({ ...p, room: undefined }));
                  }}
                  className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all active:scale-[0.98] ${
                    selected
                      ? "border-primary bg-primary-light ring-1 ring-primary"
                      : "border-border bg-background hover:border-primary/50 hover:bg-primary-light/40"
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      selected ? "bg-primary text-white" : "bg-surface-hover text-muted"
                    }`}
                  >
                    <RoomIcon icon={room.icon} size={17} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-ink">
                      {room.name}
                    </span>
                    <span className="mt-0.5 block text-xs leading-snug text-muted">
                      {room.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          {errors.room && (
            <p role="alert" className="mt-1.5 text-xs font-medium text-error">
              {errors.room}
            </p>
          )}

          <button
            onClick={join}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:bg-primary-hover active:scale-[0.98]"
          >
            Join Room
            <ArrowRight size={16} />
          </button>
        </div>

        <p className="mt-4 text-center text-xs text-muted">
          A space for every conversation.
        </p>
      </div>
    </div>
  );
}
