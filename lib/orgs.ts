import { ORG_LOGOS } from "./logos";
import { ORG_NAMES } from "./types";

export type OrgOverride = {
  code: string; // original key from PDF (e.g. "ENG")
  shortName?: string; // displayed short code override
  name?: string; // full Thai name override
  logoUrl?: string; // uploaded data URL or public image URL
  updatedAt?: string;
  updatedBy?: string;
};

export function mergeOrgMaps(
  overrides: Record<string, OrgOverride>
): {
  names: Record<string, string>;
  logos: Record<string, string>;
  shortNames: Record<string, string>;
} {
  const names: Record<string, string> = { ...ORG_NAMES };
  const logos: Record<string, string> = { ...ORG_LOGOS };
  const shortNames: Record<string, string> = {};

  for (const [code, ov] of Object.entries(overrides)) {
    if (ov.name?.trim()) names[code] = ov.name.trim();
    if (ov.logoUrl?.trim()) logos[code] = ov.logoUrl.trim();
    if (ov.shortName?.trim()) shortNames[code] = ov.shortName.trim();
  }

  return { names, logos, shortNames };
}
