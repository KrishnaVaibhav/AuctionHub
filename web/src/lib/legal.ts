/**
 * Who runs AuctionHub, shown on the Terms and Privacy pages.
 *
 * TODO before launch (owner): fill in every empty value below. Indian law
 * (IT Rules 2021, rule 3(2); DPDP Act 2023) asks a platform hosting user
 * content to publish the operator and a Grievance Officer people can write
 * to. Empty values show "to be added" on the pages so a gap is visible, not hidden.
 * Have a lawyer review the Terms and Privacy pages once these are in.
 */
export const LEGAL = {
  /** Legal name of the person or company running the service. */
  operator: "",
  /** Postal address for legal notices (city and state at the least). */
  address: "",
  /** Grievance Officer: a named person. */
  grievanceOfficer: "",
  /** Email the Grievance Officer reads. */
  grievanceEmail: "",
  /** City and state whose courts hear disputes, e.g. "Hyderabad, Telangana". */
  jurisdiction: "",
  /** Bump when the Terms or Privacy text changes in substance; sign-ups record the version they accepted. */
  version: "2026-12-20",
  /** Shown as "Last updated" on both pages. */
  updated: "20 December 2026",
  /** Minimum age to use AuctionHub (bids are contracts: 18 in India). */
  minAge: 18,
};

/** A value, or a visible placeholder while it is still empty. */
export function legalValue(v: string): string {
  return v.trim() || "to be added";
}
