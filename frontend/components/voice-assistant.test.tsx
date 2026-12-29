// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import VoiceAssistant from "./voice-assistant";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function mount(prefixed = false) {
  const session = {
    start: vi.fn(),
    stop: vi.fn(),
    abort: prefixed ? undefined : vi.fn(),
    onresult: null,
    onerror: null,
    onend: null as (() => void) | null,
  };
  vi.stubGlobal(prefixed ? "webkitSpeechRecognition" : "SpeechRecognition", function () {
    return session;
  });
  const { unmount } = render(<VoiceAssistant />);
  return { session, unmount };
}

it.each(["not-allowed", "service-not-allowed"])("explains %s and clears the alert on retry", (error) => {
  const { session } = mount();
  fireEvent.click(screen.getByText("Start Listening"));
  const fail = session.onerror as ((event: unknown) => void) | null;
  act(() => {
    fail?.({ error });
    session.onend?.();
  });
  expect(screen.getByRole("alert").textContent).toMatch(/microphone/i);
  fireEvent.click(screen.getByText("Start Listening"));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(session.start).toHaveBeenCalledTimes(2);
});

it.each([false, true])("ends an active session and detaches listeners on unmount (prefixed=%s)", (prefixed) => {
  const { session, unmount } = mount(prefixed);
  fireEvent.click(screen.getByText("Start Listening"));
  expect(session.start).toHaveBeenCalledOnce();
  unmount();
  expect(session.abort ?? session.stop).toHaveBeenCalledOnce();
  expect(session).toMatchObject({ onresult: null, onerror: null, onend: null });
});

it.each(["idle", "manual", "ended"])("does not cancel a session twice (%s)", (state) => {
  const { session, unmount } = mount();
  if (state !== "idle") fireEvent.click(screen.getByText("Start Listening"));
  if (state === "manual") fireEvent.click(screen.getByText("Stop Listening"));
  if (state === "ended") act(() => session.onend?.());
  unmount();
  expect(session.stop).toHaveBeenCalledTimes(state === "manual" ? 1 : 0);
  expect(session.abort).not.toHaveBeenCalled();
});

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

function speak(session: ReturnType<typeof mount>["session"], phrase: string, isFinal = true) {
  const handle = session.onresult as ((event: unknown) => void) | null;
  act(() => handle?.({ resultIndex: 0, results: [{ 0: { transcript: phrase }, isFinal }] }));
}

it.each([
  ["Create a new room", "/rooms"],
  ["Show analytics.", "/analytics"],
  ["ADD TO CALENDAR!", "/calendar"],
  ["Find fish & chips restaurants", "/search?q=fish%20%26%20chips"],
])("routes a final command once: %s", (phrase, destination) => {
  router.push.mockClear();
  const { session } = mount();
  fireEvent.click(screen.getByText("Start Listening"));
  speak(session, phrase, false);
  speak(session, "Don't show analytics");
  expect(router.push).not.toHaveBeenCalled();
  speak(session, phrase);
  speak(session, phrase);
  expect(router.push).toHaveBeenCalledOnce();
  expect(router.push).toHaveBeenCalledWith(destination);
  expect(session.stop).toHaveBeenCalledOnce();
});

it("ignores commands after manual stop", () => {
  router.push.mockClear();
  const { session } = mount();
  fireEvent.click(screen.getByText("Start Listening"));
  fireEvent.click(screen.getByText("Stop Listening"));
  speak(session, "Show analytics");
  expect(router.push).not.toHaveBeenCalled();
});
