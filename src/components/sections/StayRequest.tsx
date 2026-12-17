"use client";

import { useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { DayPicker } from "react-day-picker";
import { enGB } from "react-day-picker/locale/en-GB";
import { ro } from "react-day-picker/locale/ro";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import type { Dictionary, Locale } from "@/content/i18n";
import { site } from "@/content/site";
import { cn } from "@/lib/cn";
import { whatsappHref } from "@/lib/contact";

type Field = "from" | "to";

const locales = { ro: { tag: "ro-RO", calendar: ro }, en: { tag: "en-GB", calendar: enGB } };

/** Room the open calendar needs, in px, to fit below (or above) the fields. */
const CALENDAR_HEIGHT = 450;

const nightsBetween = (from: Date, to: Date) => Math.round((to.getTime() - from.getTime()) / 86_400_000);

/** "{n} nopți" + { n: 3 } → "3 nopți" */
const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key]));

/**
 * Asks the family whether the cottage is free: arrival, departure and guests, sent as a
 * ready-written WhatsApp message. It does not know which dates are taken.
 */
export function StayRequest({ lang, t }: { lang: Locale; t: Dictionary["stayRequest"] }) {
  const [from, setFrom] = useState<Date>();
  const [to, setTo] = useState<Date>();
  const [picking, setPicking] = useState<Field>("from");
  // Set when the calendar opens, so the server never renders a date.
  const [today, setToday] = useState<Date>();
  const [months, setMonths] = useState(1);
  const [problem, setProblem] = useState<Field>();
  const dialog = useRef<HTMLDialogElement>(null);
  const fields = useRef<HTMLDivElement>(null);
  const fromButton = useRef<HTMLButtonElement>(null);
  const toButton = useRef<HTMLButtonElement>(null);

  const date = (d: Date, month: "short" | "long") =>
    new Intl.DateTimeFormat(locales[lang].tag, { day: "numeric", month, year: "numeric" }).format(d);
  const count = (forms: { one: string; few: string; other: string }, n: number) => {
    const rule = new Intl.PluralRules(locales[lang].tag).select(n);
    return fill(rule === "one" || rule === "few" ? forms[rule] : forms.other, { n });
  };

  function open(field: Field) {
    const box = dialog.current;
    const bar = fields.current?.getBoundingClientRect();
    if (!box || !bar) return;
    const now = new Date();
    flushSync(() => {
      setToday(new Date(now.getFullYear(), now.getMonth(), now.getDate()));
      setMonths(window.matchMedia("(width >= 64rem)").matches ? 2 : 1);
      setPicking(field === "to" && from ? "to" : "from");
      setProblem(undefined);
    });
    // Desktop: below the fields, or above them when there is no room. On phones the
    // classes make it a sheet at the bottom of the screen and these are ignored.
    const above = window.innerHeight - bar.bottom < CALENDAR_HEIGHT && bar.top >= CALENDAR_HEIGHT;
    box.style.setProperty("--right", `${document.documentElement.clientWidth - bar.right}px`);
    box.style.setProperty("--top", `${window.scrollY + (above ? bar.top - 8 : bar.bottom + 8)}px`);
    box.style.setProperty("--shift", above ? "-100%" : "0");
    box.showModal();
    // Neither side has room: move the page just enough to show the whole calendar.
    box.scrollIntoView({ block: "nearest" });
  }

  function pick(day: Date) {
    if (picking === "to" && from && day > from) {
      setTo(day);
      setPicking("from");
    } else {
      setFrom(day);
      setTo(undefined);
      setPicking("to");
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!from || !to) {
      setProblem(from ? "to" : "from");
      (from ? toButton : fromButton).current?.focus();
      return;
    }
    const guests = Number(new FormData(event.currentTarget).get("guests"));
    const message = fill(t.message, {
      from: date(from, "long"),
      to: date(to, "long"),
      nights: count(t.nights, nightsBetween(from, to)),
      guests: count(t.guestsCount, guests),
    });
    window.open(whatsappHref(message), "_blank", "noopener");
  }

  const cell = "min-w-0 px-4 py-3 text-left focus-visible:outline-offset-[-2px]";
  const dateField = (field: Field, value: Date | undefined) => (
    <button
      ref={field === "from" ? fromButton : toButton}
      type="button"
      aria-haspopup="dialog"
      aria-describedby={problem === field ? "stay-request-note" : undefined}
      onClick={() => open(field)}
      className={cn(
        cell,
        "cursor-pointer transition-colors hover:bg-paper",
        field === "to" && "border-l border-line",
        problem === field && "outline-1 outline-offset-[-1px] outline-error",
      )}
    >
      <span className="type-caption block text-muted">{t[field]}</span>{" "}
      <span className={cn("type-body block whitespace-nowrap", !value && "text-muted")}>
        {value ? date(value, "short") : t.choose}
      </span>
    </button>
  );

  return (
    <section id="date" aria-labelledby="stay-request-title">
      <Container className="pt-10 lg:grid lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:items-start lg:gap-x-8 lg:pt-16">
        <h2 id="stay-request-title" className="type-service-selector lg:pt-2">
          {t.title}
        </h2>
        <form onSubmit={submit} noValidate className="mt-5 lg:mt-0">
          <div
            ref={fields}
            className="grid grid-cols-2 rounded-control border border-line bg-white lg:grid-cols-[1fr_1fr_0.65fr_auto]"
          >
            {dateField("from", from)}
            {dateField("to", to)}
            <label
              className={cn(
                cell,
                "relative col-span-2 block cursor-pointer border-t border-line focus-within:outline-2 focus-within:outline-offset-[-2px] focus-within:outline-forest lg:col-span-1 lg:border-t-0 lg:border-l",
              )}
            >
              <span className="type-caption block text-muted">{t.guests}</span>
              <select
                name="guests"
                defaultValue="2"
                autoComplete="off"
                className="type-body block w-full cursor-pointer appearance-none bg-white text-ink outline-none"
              >
                {Array.from({ length: site.stayMaxGuests }, (_, i) => (
                  <option key={i + 1}>{i + 1}</option>
                ))}
              </select>
              <svg aria-hidden="true" width="12" height="8" viewBox="0 0 12 8" fill="none" className="pointer-events-none absolute right-4 bottom-5 text-muted">
                <path d="M1 1.5L6 6.5L11 1.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </label>
            <Button type="submit" className="col-span-2 cursor-pointer rounded-none lg:col-span-1">
              {t.submit}
            </Button>
          </div>
          <p id="stay-request-note" aria-live="polite" className={cn("type-caption mt-3", problem ? "text-error" : "text-muted")}>
            {problem ? t.missing[problem] : t.note}
          </p>
        </form>
      </Container>

      <dialog
        ref={dialog}
        aria-label={t.dialog}
        onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
        className={cn(
          "fixed inset-x-0 top-auto bottom-0 m-0 w-full max-w-none overscroll-contain bg-white text-ink backdrop:bg-ink/50",
          "lg:absolute lg:scroll-my-4 lg:top-(--top) lg:right-(--right) lg:bottom-auto lg:left-auto lg:w-[720px] lg:translate-y-(--shift) lg:rounded-control lg:border lg:border-line lg:backdrop:bg-transparent",
        )}
      >
        {today && (
          <div className="p-5 pb-[calc(20px+env(safe-area-inset-bottom))] lg:p-6">
            <DayPicker
              key={months}
              mode="range"
              autoFocus
              locale={locales[lang].calendar}
              numberOfMonths={months}
              selected={{ from, to }}
              onSelect={(_, day) => pick(day)}
              defaultMonth={from ?? today}
              startMonth={today}
              endMonth={new Date(today.getFullYear(), today.getMonth() + 18)}
              disabled={{ before: today }}
              classNames={{
                root: "relative",
                months: "flex gap-10",
                month: "flex-1",
                month_caption: "flex h-11 items-center justify-center font-serif text-[24px] first-letter:uppercase",
                caption_label: "inline-block first-letter:uppercase",
                nav: "pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-between",
                button_previous: arrow,
                button_next: arrow,
                chevron: "size-4 fill-ink",
                month_grid: "w-full table-fixed border-collapse",
                weekday: "type-caption h-8 text-muted",
                day: "bg-clip-content p-0 py-px text-center",
                day_button:
                  "type-body mx-auto grid h-11 w-full max-w-11 cursor-pointer place-items-center rounded-control tabular-nums hover:outline-1 hover:outline-offset-[-1px] hover:outline-forest focus-visible:outline-2 lg:h-10",
                today: "font-semibold underline underline-offset-4",
                disabled: "text-muted/50 [&>button]:cursor-default [&>button]:outline-none",
                hidden: "invisible",
                range_start: cn(chosen, to && "bg-linear-to-r from-transparent from-50% to-stone to-50%"),
                range_middle: "bg-stone",
                range_end: cn(chosen, to && "bg-linear-to-l from-transparent from-50% to-stone to-50%"),
              }}
            />
            <div className="mt-4 flex items-center gap-5 border-t border-line pt-4">
              <p aria-live="polite" className="type-nav flex-1">
                {from && to ? count(t.nights, nightsBetween(from, to)) : t.pick[picking]}
              </p>
              {from && (
                <button
                  type="button"
                  className="type-nav cursor-pointer py-3 text-muted underline underline-offset-4 hover:text-ink"
                  onClick={() => {
                    setFrom(undefined);
                    setTo(undefined);
                    setPicking("from");
                  }}
                >
                  {t.clear}
                </button>
              )}
              <Button className="cursor-pointer" onClick={() => dialog.current?.close()}>
                {t.done}
              </Button>
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
}

const arrow =
  "pointer-events-auto grid size-11 cursor-pointer place-items-center rounded-control hover:bg-paper aria-disabled:cursor-default aria-disabled:opacity-25";
const chosen = "[&>button]:bg-forest [&>button]:text-paper";
