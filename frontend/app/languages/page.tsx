"use client";

import { Globe, Check } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";

const languages = [
  { code: "en", name: "English", native: "English" },
  { code: "es", name: "Spanish", native: "Español" },
  { code: "fr", name: "French", native: "Français" },
  { code: "de", name: "German", native: "Deutsch" },
  { code: "hi", name: "Hindi", native: "हिन्दी" },
  { code: "zh", name: "Chinese", native: "中文" },
  { code: "ja", name: "Japanese", native: "日本語" },
  { code: "ko", name: "Korean", native: "한국어" },
];

export default function LanguagesPage() {
  const { locale, setLocale, supportedLocales } = useI18n();

  return (
    <div className="container mx-auto px-4 py-16">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-12 h-12 bg-orange-100 rounded-xl flex items-center justify-center text-orange-600">
            <Globe className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-3xl font-bold">Language Settings</h1>
            <p className="text-gray-600">
              Choose your preferred language for VoteDine
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {languages.map((lang) => {
            const supportedLocale = supportedLocales.find((value) => value === lang.code);
            const isSelected = locale === lang.code;

            return (
              <Card
                key={lang.code}
                className={isSelected ? "border-orange-500 bg-orange-50" : undefined}
              >
                <button
                  type="button"
                  aria-pressed={isSelected}
                  disabled={!supportedLocale}
                  onClick={() => supportedLocale && setLocale(supportedLocale)}
                  className="flex w-full items-center justify-between rounded-xl p-6 text-left transition-colors enabled:cursor-pointer enabled:hover:bg-orange-50 disabled:opacity-60 disabled:grayscale"
                >
                  <span>
                    <span className="block text-lg font-bold">{lang.native}</span>
                    <span className="block text-sm text-gray-500">{lang.name}</span>
                  </span>
                  {isSelected && (
                    <Check aria-hidden="true" className="w-6 h-6 text-orange-600" />
                  )}
                  {!supportedLocale && (
                    <span className="text-xs bg-gray-100 px-2 py-1 rounded text-gray-500">
                      Coming Soon
                    </span>
                  )}
                </button>
              </Card>
            );
          })}
        </div>

        <div className="mt-12 p-6 bg-blue-50 rounded-2xl border border-blue-100">
          <h3 className="font-bold text-blue-900 mb-2">
            Help translate VoteDine
          </h3>
          <p className="text-blue-700 text-sm mb-4">
            We're always looking for help to bring VoteDine to more languages.
            If you're a native speaker and want to contribute, we'd love to hear
            from you.
          </p>
          <Button className="bg-blue-600 hover:bg-blue-700 text-white">
            Join Translation Team
          </Button>
        </div>
      </div>
    </div>
  );
}
