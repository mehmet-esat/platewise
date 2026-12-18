// Ortak test kurulumu: ilk açılış soruları (giriş) atlanmış sayılır. Girişin kendisi onboarding.spec.ts'te denenir.
import { test as base, expect, type Page } from "@playwright/test";

export const test = base.extend<{ onboarded: boolean }>({
  onboarded: [true, { option: true }],
  context: async ({ context, onboarded }, use) => {
    if (onboarded) await context.addInitScript(() => localStorage.setItem("platewise-onboarded", "1"));
    await use(context);
  },
});
export { expect, type Page };
