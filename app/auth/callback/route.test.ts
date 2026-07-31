import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const { mockCreateClient } = vi.hoisted(() => ({
  mockCreateClient: vi.fn(),
}));

vi.mock("@/src/lib/supabase/server", () => ({
  createClient: mockCreateClient,
}));

describe("auth callback GET", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects to next after creating a missing OAuth profile", async () => {
    const insert = vi.fn().mockResolvedValue({ error: null });
    mockCreateClient.mockResolvedValue({
      auth: {
        exchangeCodeForSession: vi.fn().mockResolvedValue({ error: null }),
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: "user-42", email: "new.user@example.com" } },
        }),
      },
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: null }),
          }),
        }),
        insert,
      }),
    });

    const response = await GET(
      new Request("https://gellog.app/auth/callback?code=abc123&next=/feed"),
    );

    // Successful exchange renders a 200 HTML page that self-navigates via
    // meta-refresh + location.replace(), rather than a 307, so Safari's ITP
    // doesn't treat the gellog.app -> accounts.google.com -> gellog.app hop
    // as a cross-site redirect bounce and drop the session cookie.
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    const body = await response.text();
    // A brand-new OAuth profile never chose its username, so it goes through
    // the one-time step first, carrying the original destination along.
    expect(body).toContain(
      "https://gellog.app/welcome/username?next=%2Ffeed",
    );
    expect(insert).toHaveBeenCalledWith({
      id: "user-42",
      username: "new_user",
    });
  });

  it("sends a user who already chose a username straight to next", async () => {
    const insert = vi.fn().mockResolvedValue({ error: null });
    mockCreateClient.mockResolvedValue({
      auth: {
        exchangeCodeForSession: vi.fn().mockResolvedValue({ error: null }),
        getUser: vi
          .fn()
          .mockResolvedValue({ data: { user: { id: "user-42", email: "new.user@example.com" } } }),
      },
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi
              .fn()
              .mockResolvedValue({ data: { id: "user-42", username_confirmed: true } }),
          }),
        }),
        insert,
      }),
    });

    const response = await GET(
      new Request("https://gellog.app/auth/callback?code=abc123&next=/feed"),
    );

    const body = await response.text();
    expect(body).toContain("https://gellog.app/feed");
    expect(body).not.toContain("/welcome/username");
    expect(insert).not.toHaveBeenCalled();
  });

  it("redirects to login when code exchange fails", async () => {
    mockCreateClient.mockResolvedValue({
      auth: {
        exchangeCodeForSession: vi.fn().mockResolvedValue({ error: new Error("bad code") }),
      },
    });

    const response = await GET(new Request("https://gellog.app/auth/callback?code=bad"));

    expect(response.headers.get("location")).toBe("https://gellog.app/login?error=auth_callback_error");
  });
});
