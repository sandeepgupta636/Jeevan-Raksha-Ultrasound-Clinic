import NepaliDate from "nepali-date-converter";

export type CalendarSystem = "AD" | "BS";

export class CalendarDateError extends Error {
  constructor() {
    super("The selected date is invalid or outside the supported calendar range.");
    this.name = "CalendarDateError";
  }
}

interface DateParts {
  year: number;
  month: number;
  day: number;
}

function parseDateParts(value: string): DateParts {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new CalendarDateError();

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const utcDate = new Date(Date.UTC(year, month - 1, day));

  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    throw new CalendarDateError();
  }

  return { year, month, day };
}

function formatDateParts({ year, month, day }: DateParts): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function toGregorianDate(value: string, calendarSystem: CalendarSystem): string {
  const parts = parseDateParts(value);

  try {
    if (calendarSystem === "AD") {
      const localDate = new Date(parts.year, parts.month - 1, parts.day);
      const actual = {
        year: localDate.getFullYear(),
        month: localDate.getMonth() + 1,
        day: localDate.getDate(),
      };
      if (
        actual.year !== parts.year ||
        actual.month !== parts.month ||
        actual.day !== parts.day
      ) {
        throw new CalendarDateError();
      }

      NepaliDate.fromAD(localDate).getBS();
      return formatDateParts(parts);
    }

    const converted = new NepaliDate(parts.year, parts.month - 1, parts.day);
    const actual = converted.getBS();
    if (
      actual.year !== parts.year ||
      actual.month !== parts.month - 1 ||
      actual.date !== parts.day
    ) {
      throw new CalendarDateError();
    }

    const gregorian = converted.getAD();
    return formatDateParts({
      year: gregorian.year,
      month: gregorian.month + 1,
      day: gregorian.date,
    });
  } catch (error) {
    if (error instanceof CalendarDateError) throw error;
    throw new CalendarDateError();
  }
}

export function toBikramSambatDate(gregorianDate: string): string {
  const parts = parseDateParts(gregorianDate);

  try {
    const localDate = new Date(parts.year, parts.month - 1, parts.day);
    const actual = NepaliDate.fromAD(localDate).getBS();
    return formatDateParts({
      year: actual.year,
      month: actual.month + 1,
      day: actual.date,
    });
  } catch {
    throw new CalendarDateError();
  }
}
