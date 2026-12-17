"use client";
import Link from "next/link";
import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import s from "./dinner.module.css";

const copy = {
  en: [
    "Where should we eat?",
    "Make a shortlist, send the room link to your friends and see which place gets the most votes.",
    "Sample poll",
    "Friday dinner",
    "Choose a place to try voting.",
    "Your pick",
    "votes",
    "Explore restaurants",
  ],
  es: [
    "¿Dónde comemos?",
    "Elige algunos lugares, comparte la sala con tus amigos y descubre cuál recibe más votos.",
    "Ejemplo de votación",
    "Cena del viernes",
    "Elige un lugar para probar.",
    "Tu elección",
    "votos",
    "Explorar restaurantes",
  ],
  fr: [
    "On mange où ?",
    "Proposez des adresses, partagez le salon avec vos amis et découvrez le résultat du vote.",
    "Exemple de vote",
    "Dîner du vendredi",
    "Choisissez une adresse pour essayer.",
    "Votre choix",
    "votes",
    "Explorer les restaurants",
  ],
};
const choices = [
  ["Forno", "Pizza", 4],
  ["Koko", "Ramen", 3],
  ["El Sol", "Tacos", 2],
] as const;
export default function Landing() {
  const { t, locale } = useI18n();
  const [title, sub, sample, meal, hint, selected, votes, explore] =
    copy[locale];
  const [pick, setPick] = useState(-1);
  return (
    <div className={s.menu}>
      <div className={s.spread}>
        <section>
          <svg
            viewBox="0 0 160 84"
            width="156"
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          >
            <path d="M9 65Q78 78 150 65L137 75Q80 86 22 75Z M18 66Q25 12 78 15Q131 10 141 66M71 15Q62 1 79 3Q93 3 86 15M34 49Q39 34 56 28M139 25l10-8M133 17l4-11M145 35l11-2" />
          </svg>
          <h1>
            <span className="sr-only">VoteDine · </span>
            {title}
          </h1>
          <p>{sub}</p>
          <div className={s.links}>
            <Link href="/rooms">{t("heroPrimaryCta")} ↗</Link>
            <Link href="/search">{explore} →</Link>
          </div>
        </section>
        <section className={s.ballot} aria-label={sample}>
          <div className={s.rule}>
            {sample} <span>№ 01</span>
          </div>
          <h2>{meal}</h2>
          <p>{hint}</p>
          {choices.map(([name, kind, n], i) => (
            <button
              type="button"
              aria-pressed={pick === i}
              onClick={() => setPick(pick === i ? -1 : i)}
              key={name}
            >
              <span className={s.radio}>{pick === i ? "✓" : ""}</span>
              <span className={s.restaurant}>
                {name}
                <small>{kind}</small>
              </span>
              <b>
                {n + Number(i === pick)} {votes}
              </b>
              <span
                className={s.bar}
                style={{
                  width:
                    ((n + Number(i === pick)) * 100) / (pick < 0 ? 9 : 10) +
                    "%",
                }}
              />
            </button>
          ))}
          <div className={s.result} role="status">
            {pick === -1
              ? "9 " + votes
              : selected + " · " + choices[pick]?.[0] + " / 10 " + votes}
          </div>
        </section>
      </div>
      <nav className={s.courses}>
        {(
          [
            ["/ai-recommendations", "sectionAiTitle"],
            ["/voice-commands", "sectionVoiceTitle"],
            ["/share", "sectionShareTitle"],
            ["/calendar", "sectionCalendarTitle"],
            ["/analytics", "sectionAnalyticsTitle"],
          ] as const
        ).map(([href, key], i) => (
          <Link href={href} key={key}>
            <small>0{i + 1}</small>
            {t(key)}
            <span aria-hidden>↗</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
