import { CAR_SIZES, SPACE_KINDS, type CarSize, type PhoneVisibility, type SpaceKind } from "@/lib/spaceDetails";

export interface SpaceDetailDraft {
  kind: SpaceKind | "";
  /** null = not answered yet */
  covered: boolean | null;
  maxCarSize: CarSize | "";
  phoneVisibility: PhoneVisibility;
}

export const emptySpaceDetailDraft: SpaceDetailDraft = { kind: "", covered: null, maxCarSize: "", phoneVisibility: "after_accept" };

/** What is still missing, in plain words, or null when everything is answered. */
export const checkSpaceDetails = (d: SpaceDetailDraft, takesCars: boolean): string | null =>
  (!d.kind && "Please choose Residential or Commercial") ||
  (d.kind === "commercial" ? null :
    (d.covered === null && "Please choose Covered or Open to sky") ||
    (takesCars && !d.maxCarSize && "Please choose the biggest car that fits") || null);

/** The columns to save for these answers */
export const spaceDetailColumns = (d: SpaceDetailDraft, takesCars: boolean) => ({
  space_kind: d.kind || null,
  is_covered: d.covered === true,
  max_car_size: takesCars ? d.maxCarSize || null : null,
  phone_visibility: d.phoneVisibility,
});

const Choice = ({
  selected, onClick, label, hint,
}: { selected: boolean; onClick: () => void; label: string; hint?: string }) => (
  <button
    type="button"
    role="radio"
    aria-checked={selected}
    onClick={onClick}
    className={`flex min-h-[52px] flex-col items-center justify-center rounded-xl border-2 px-2 py-2 text-center transition-colors ${
      selected ? "border-primary bg-primary/10 text-primary" : "border-border text-foreground hover:border-primary/50"
    }`}
  >
    <span className="text-sm font-semibold leading-tight">{label}</span>
    {hint && <span className="mt-0.5 text-[11px] leading-tight text-muted-foreground">{hint}</span>}
  </button>
);

/** "Who can see your mobile number?" */
export const PhoneVisibilityChoice = ({
  value, onChange, idPrefix,
}: { value: PhoneVisibility; onChange: (v: PhoneVisibility) => void; idPrefix: string }) => (
  <div className="space-y-2">
    <p className="text-sm font-semibold" id={`${idPrefix}-phone`}>Who can see your mobile number?</p>
    <div role="radiogroup" aria-labelledby={`${idPrefix}-phone`} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      <Choice
        selected={value === "after_accept"}
        onClick={() => onChange("after_accept")}
        label="Only after I accept a request"
        hint="The Space Seeker sees it once you say yes"
      />
      <Choice
        selected={value === "all"}
        onClick={() => onChange("all")}
        label="Everyone who is logged in"
        hint="They can call you before asking"
      />
    </div>
    <p className="text-xs text-muted-foreground">
      Your name is always shown to people who are logged in. Visitors who have not signed up never see your number.
    </p>
  </div>
);

interface Props {
  value: SpaceDetailDraft;
  onChange: (v: SpaceDetailDraft) => void;
  /** false for a bike-only space: the car size question is not asked */
  takesCars: boolean;
  /** Hide the "who sees my number" question (for example when there is no number) */
  showPhoneChoice?: boolean;
  idPrefix: string;
}

/** The questions about a space: kind, covered, biggest car, who sees the number. */
export const SpaceDetailFields = ({ value, onChange, takesCars, showPhoneChoice = true, idPrefix }: Props) => {
  const set = (patch: Partial<SpaceDetailDraft>) => onChange({ ...value, ...patch });
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="text-sm font-semibold" id={`${idPrefix}-kind`}>What kind of space is it? *</p>
        <div role="radiogroup" aria-labelledby={`${idPrefix}-kind`} className="grid grid-cols-2 gap-2">
          {SPACE_KINDS.map((k) => (
            <Choice key={k.value} selected={value.kind === k.value} onClick={() => set({ kind: k.value })} label={k.label} hint={k.hint} />
          ))}
        </div>
      </div>

      {value.kind === "residential" && <>
      <div className="space-y-2">
        <p className="text-sm font-semibold" id={`${idPrefix}-covered`}>Is it covered? *</p>
        <div role="radiogroup" aria-labelledby={`${idPrefix}-covered`} className="grid grid-cols-2 gap-2">
          <Choice selected={value.covered === true} onClick={() => set({ covered: true })} label="Covered" hint="Roof, basement or stilt" />
          <Choice selected={value.covered === false} onClick={() => set({ covered: false })} label="Open to sky" hint="No roof" />
        </div>
      </div>

      {takesCars && (
        <div className="space-y-2">
          <p className="text-sm font-semibold" id={`${idPrefix}-size`}>What is the biggest car that fits? *</p>
          <div role="radiogroup" aria-labelledby={`${idPrefix}-size`} className="grid grid-cols-3 gap-2">
            {CAR_SIZES.map((s) => (
              <Choice key={s.value} selected={value.maxCarSize === s.value} onClick={() => set({ maxCarSize: s.value })} label={s.label} hint={s.hint} />
            ))}
          </div>
        </div>
      )}

      </>}

      {showPhoneChoice && (
        <PhoneVisibilityChoice value={value.phoneVisibility} onChange={(phoneVisibility) => set({ phoneVisibility })} idPrefix={idPrefix} />
      )}
    </div>
  );
};

export default SpaceDetailFields;
