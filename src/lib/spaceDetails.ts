/**
 * Details a space partner gives about a private space (update 25):
 * the kind of space, covered or not, the biggest car that fits,
 * and who may see their mobile number.
 */

export type SpaceKind = "residential" | "commercial" | "open_land" | "other";
export type CarSize = "small" | "sedan" | "big";
export type PhoneVisibility = "all" | "after_accept";

export const SPACE_KINDS: { value: SpaceKind; label: string; hint: string }[] = [
  { value: "residential", label: "Residential", hint: "House or apartment" },
  { value: "commercial", label: "Commercial", hint: "Shop, office or building parking" },
  { value: "open_land", label: "Open land", hint: "Empty plot" },
  { value: "other", label: "Other", hint: "Anything else" },
];

export const CAR_SIZES: { value: CarSize; label: string; hint: string }[] = [
  { value: "small", label: "Small car", hint: "Hatchback" },
  { value: "sedan", label: "Sedan", hint: "Mid-size car" },
  { value: "big", label: "Big car", hint: "SUV or MUV" },
];

export const NOTE_MAX = 200;

const rank: Record<CarSize, number> = { small: 1, sedan: 2, big: 3 };

export const kindLabel = (k?: string | null) => SPACE_KINDS.find((x) => x.value === k)?.label ?? null;
export const carSizeLabel = (s?: string | null) => CAR_SIZES.find((x) => x.value === s)?.label ?? null;

/** true when the car is bigger than what the space partner says fits */
export const carTooBig = (car?: string | null, fits?: string | null) =>
  !!car && !!fits && car in rank && fits in rank && rank[car as CarSize] > rank[fits as CarSize];

export interface SpaceDetailValues {
  space_kind?: string | null;
  is_covered?: boolean | null;
  max_car_size?: string | null;
}

/**
 * Short labels for a card: "Residential", "Covered", "Fits up to Sedan".
 * Covered / Open to sky is only shown once the space partner has answered
 * the new questions (a space listed before update 25 has no kind yet, and
 * "not covered" on it may simply mean "never asked").
 */
export const detailLabels = (s: SpaceDetailValues, opts: { cars?: boolean } = {}): string[] => {
  const out: string[] = [];
  const kind = kindLabel(s.space_kind);
  if (kind) out.push(kind);
  if (s.is_covered) out.push("Covered");
  else if (kind) out.push("Open to sky");
  const size = carSizeLabel(s.max_car_size);
  if (size && opts.cars !== false) out.push(`Fits up to ${size}`);
  return out;
};
