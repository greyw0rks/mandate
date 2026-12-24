import { ApiError } from "./stellar/api-error";

export async function apiHandler<T>(handler: () => Promise<T>): Promise<Response> {
  try {
    return Response.json(await handler());
  } catch (error) {
    if (error instanceof ApiError) {
      return Response.json(
        { ok: false, error: { code: error.code, message: error.message } },
        { status: error.status },
      );
    }
    console.error("[mandate-api]", error);
    return Response.json(
      {
        ok: false,
        error: {
          code: "internal_error",
          message: "The request could not be completed.",
        },
      },
      { status: 500 },
    );
  }
}

export async function parseJson<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new ApiError(400, "invalid_json", "Request body must be valid JSON.");
  }
}
