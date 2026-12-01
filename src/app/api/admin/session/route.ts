import { getAdminSessionFromRequest } from "@/server/auth/session";

export async function GET(request: Request): Promise<Response> {
  const session = await getAdminSessionFromRequest(request);
  if (!session) {
    return Response.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  return Response.json(
    { user: session.user },
    { headers: { "Cache-Control": "no-store" } },
  );
}
