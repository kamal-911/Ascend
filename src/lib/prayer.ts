import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from "adhan";
import { addDays } from "./day";

export const PRAYERS = ["fajr", "dhuhr", "asr", "maghrib", "isha"] as const;
export type Prayer = (typeof PRAYERS)[number];

export const METHODS = {
  Karachi: "University of Islamic Sciences, Karachi",
  MuslimWorldLeague: "Muslim World League",
  Egyptian: "Egyptian General Authority",
  UmmAlQura: "Umm al-Qura, Makkah",
  Dubai: "Dubai",
  Qatar: "Qatar",
  Kuwait: "Kuwait",
  MoonsightingCommittee: "Moonsighting Committee",
  Singapore: "Singapore",
  Turkey: "Turkey (Diyanet)",
  Tehran: "Tehran",
  NorthAmerica: "ISNA (North America)",
} as const;
export type Method = keyof typeof METHODS;

function times(dateKey: string, lat: number, lng: number, method: Method, asr: string) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const params = CalculationMethod[method]();
  params.madhab = asr === "Hanafi" ? Madhab.Hanafi : Madhab.Shafi;
  // Noon UTC on that date keeps adhan on the right calendar day for any timezone.
  return new PrayerTimes(new Coordinates(lat, lng), new Date(Date.UTC(y, m - 1, d, 12)), params);
}

/**
 * Prayer times for an app day (8 AM -> 8 AM): Dhuhr..Isha of that date, and Fajr of the next morning.
 */
export function prayerTimesForDay(dayKey: string, lat: number, lng: number, method: Method, asr: string) {
  const today = times(dayKey, lat, lng, method, asr);
  const tomorrow = times(addDays(dayKey, 1), lat, lng, method, asr);
  return {
    dhuhr: today.dhuhr,
    asr: today.asr,
    maghrib: today.maghrib,
    isha: today.isha,
    fajr: tomorrow.fajr,
  } as Record<Prayer, Date>;
}

/** When each prayer's window closes for an app day (the next prayer starts; Fajr closes at sunrise). */
export function prayerEndsForDay(dayKey: string, lat: number, lng: number, method: Method, asr: string) {
  const today = times(dayKey, lat, lng, method, asr);
  const tomorrow = times(addDays(dayKey, 1), lat, lng, method, asr);
  return {
    dhuhr: today.asr,
    asr: today.maghrib,
    maghrib: today.isha,
    isha: tomorrow.fajr,
    fajr: tomorrow.sunrise,
  } as Record<Prayer, Date>;
}
