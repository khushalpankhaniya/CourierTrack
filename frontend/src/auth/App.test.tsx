import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { getMe, requestCode, verifyCode } from "../api/client";

vi.mock("../api/client", () => ({
  getMe: vi.fn(),
  requestCode: vi.fn(),
  verifyCode: vi.fn(),
  logout: vi.fn(),
}));

const admin = {
  id: 1,
  name: "Asha Admin",
  email: "asha@example.com",
  role: "admin" as const,
};
const rider = {
  id: 2,
  name: "Ravi Rider",
  email: "ravi@example.com",
  role: "rider" as const,
};

describe("authentication routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState({}, "", "/login");
    vi.mocked(getMe).mockRejectedValue(new Error("Unauthenticated"));
    vi.mocked(requestCode).mockResolvedValue({
      message: "If this email has an account, a code was sent.",
    });
    vi.mocked(verifyCode).mockResolvedValue(admin);
  });

  it("validates email and guides the user through sending and verifying a code", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole("button", { name: /send code/i }));
    expect(requestCode).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/email/i), "asha@example.com");
    await user.click(screen.getByRole("button", { name: /send code/i }));
    expect(await screen.findByLabelText(/6-digit code/i)).toBeInTheDocument();
    expect(requestCode).toHaveBeenCalledWith("asha@example.com");

    await user.type(screen.getByLabelText(/6-digit code/i), "12345");
    await user.click(screen.getByRole("button", { name: /verify/i }));
    expect(verifyCode).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/6-digit code/i), "6");
    await user.click(screen.getByRole("button", { name: /verify/i }));
    expect(await screen.findByText("Welcome, Asha Admin")).toBeInTheDocument();
    expect(verifyCode).toHaveBeenCalledWith("asha@example.com", "123456");
  });

  it("redirects a rider away from admin routes to the rider home", async () => {
    vi.mocked(getMe).mockResolvedValue(rider);
    window.history.replaceState({}, "", "/admin");
    render(<App />);

    expect(await screen.findByText("Welcome, Ravi Rider")).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe("/rider"));
  });

  it("keeps guarded routes in a loading state while the current user is pending", async () => {
    let resolveUser: ((value: typeof admin) => void) | undefined;
    vi.mocked(getMe).mockReturnValue(
      new Promise((resolve) => {
        resolveUser = resolve;
      }),
    );
    window.history.replaceState({}, "", "/admin");
    render(<App />);

    expect(screen.getByText(/loading/i)).toBeInTheDocument();
    resolveUser?.(admin);
    expect(await screen.findByText("Welcome, Asha Admin")).toBeInTheDocument();
  });

  it("restores the authenticated user after a page refresh", async () => {
    vi.mocked(getMe).mockResolvedValue(admin);
    window.history.replaceState({}, "", "/admin");
    const { unmount } = render(<App />);
    expect(await screen.findByText("Welcome, Asha Admin")).toBeInTheDocument();

    unmount();
    vi.mocked(getMe).mockResolvedValue(admin);
    render(<App />);
    await waitFor(() => expect(getMe).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("Welcome, Asha Admin")).toBeInTheDocument();
  });
});
