import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 840 }, locale: "fr-FR", serviceWorkers: "block" });

test("an unbroken transcript wraps inside the voice card", async ({ page }) => {
  await page.addInitScript(() => {
    class Recognition {
      onresult?: (event: unknown) => void;
      start() {
        this.onresult?.({ resultIndex: 0, results: [{ 0: { transcript: "a".repeat(100) }, isFinal: false }] });
      }
      stop() {}
    }
    Object.assign(window, { SpeechRecognition: Recognition });
  });
  await page.goto("/voice-commands");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await page.getByRole("button", { name: "Start Listening" }).click();
  const transcript = page.locator("main [aria-live=polite]");
  await expect(transcript).toContainText("a".repeat(100));
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 840 });
    expect(await transcript.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
});
