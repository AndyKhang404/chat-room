export type ErrorCode =
  | "VALIDATION"
  | "NOT_FOUND"
  | "IMAGE_INVALID"
  | "TOO_LARGE"
  | "INTERNAL";

const STATUS_MAP: Record<ErrorCode, number> = {
  VALIDATION: 400,
  IMAGE_INVALID: 400,
  NOT_FOUND: 404,
  TOO_LARGE: 413,
  INTERNAL: 500,
};

/** Typed application error mapped consistently to HTTP status and Socket ack errors. */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = STATUS_MAP[code];
  }
}

export function toErrorPayload(err: unknown): {
  status: number;
  body: { error: { code: ErrorCode; message: string } };
} {
  if (err instanceof AppError) {
    return {
      status: err.status,
      body: { error: { code: err.code, message: err.message } },
    };
  }
  return {
    status: 500,
    body: {
      error: {
        code: "INTERNAL",
        message: "Lỗi máy chủ, vui lòng thử lại sau",
      },
    },
  };
}
