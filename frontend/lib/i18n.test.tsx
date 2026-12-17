// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider, isLocale, useI18n } from "./i18n";

function Probe() {
  const { locale, setLocale, t } = useI18n();
  return (
    <div>
      <span data-testid="locale">{locale}</span>
      <span data-testid="title">{t("heroPrimaryCta")}</span>
      <button onClick={() => setLocale("fr")}>fr</button>
      <button onClick={() => setLocale("constructor" as never)}>bad</button>
    </div>
  );
}

function renderProvider() {
  return render(
    <LanguageProvider>
      <Probe />
    </LanguageProvider>,
  );
}

function setNavigatorLanguage(language: string) {
  vi.spyOn(window.navigator, "language", "get").mockReturnValue(language);
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe("isLocale", () => {
  it("accepts only the supported locales, not inherited object keys", () => {
    expect(["en", "es", "fr"].every(isLocale)).toBe(true);
    for (const value of [
      "constructor",
      "toString",
      "__proto__",
      "de",
      "",
      null,
      undefined,
      1,
    ]) {
      expect(isLocale(value)).toBe(false);
    }
  });
});

describe("LanguageProvider", () => {
  it("restores a saved locale", () => {
    window.localStorage.setItem("votedine-locale", "es");
    renderProvider();
    expect(screen.getByTestId("locale").textContent).toBe("es");
    expect(document.documentElement.lang).toBe("es");
  });

  it("ignores a saved value that is only an inherited key and uses the browser language", () => {
    window.localStorage.setItem("votedine-locale", "constructor");
    setNavigatorLanguage("fr-CA");
    renderProvider();
    expect(screen.getByTestId("locale").textContent).toBe("fr");
    expect(screen.getByTestId("title").textContent).not.toBe("");
  });

  it("matches an upper-case browser language and falls back to English for unsupported ones", () => {
    setNavigatorLanguage("ES-mx");
    renderProvider();
    expect(screen.getByTestId("locale").textContent).toBe("es");
    cleanup();

    setNavigatorLanguage("de-DE");
    renderProvider();
    expect(screen.getByTestId("locale").textContent).toBe("en");
  });

  it("still renders and switches language when storage is blocked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    const setItem = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new DOMException("blocked", "SecurityError");
      });
    setNavigatorLanguage("en-US");
    renderProvider();
    expect(screen.getByTestId("locale").textContent).toBe("en");

    act(() => screen.getByText("fr").click());
    expect(screen.getByTestId("locale").textContent).toBe("fr");
    expect(setItem).toHaveBeenCalledWith("votedine-locale", "fr");
  });

  it("saves a valid choice and refuses an inherited key", () => {
    setNavigatorLanguage("en-US");
    renderProvider();
    act(() => screen.getByText("fr").click());
    expect(window.localStorage.getItem("votedine-locale")).toBe("fr");

    act(() => screen.getByText("bad").click());
    expect(screen.getByTestId("locale").textContent).toBe("fr");
    expect(window.localStorage.getItem("votedine-locale")).toBe("fr");
  });
});
