import dayjs from "dayjs";
import { DatasetModelBase } from "@/types/dataset";
import type { DatasetModelBase as DatasetModelBaseType, OntologyClass } from "@/types/dataset";

/** Convert antd form values → schema-compatible shape, then validate with Zod */
export function validateWithZod(
  values: unknown,
):
  { success: true; data: DatasetModelBaseType } | { success: false; errors: Array<{ path: string; message: string }> } {
  const result = DatasetModelBase.safeParse(values);
  if (result.success) {
    return { success: true, data: result.data };
  }
  return {
    success: false,
    errors: result.error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    })),
  };
}

/** Strip undefined / null leaves so Zod doesn't complain about missing optionals */
export function cleanFormValues(obj: unknown): unknown {
  if (obj === null || obj === undefined || obj === "") return undefined;
  if (Array.isArray(obj)) {
    const cleaned = obj.map(cleanFormValues).filter((v) => v !== undefined);
    return cleaned.length > 0 ? cleaned : undefined;
  }
  if (typeof obj === "object" && !(obj instanceof Date)) {
    const cleaned: Record<string, unknown> = {};
    let hasKeys = false;
    for (const [k, v] of Object.entries(obj)) {
      const cv = cleanFormValues(v);
      if (cv !== undefined) {
        cleaned[k] = cv;
        hasKeys = true;
      }
    }
    return hasKeys ? cleaned : undefined;
  }
  return obj;
}

/** Convert a dayjs date-picker value to YYYY-MM-DD string */
export function dayjsToDateString(d: unknown): string | undefined {
  if (!d) return undefined;
  return dayjs(d as Parameters<typeof dayjs>[0]).format("YYYY-MM-DD");
}

type PathMeta = { tab: string; section: string; item?: string };

const PATH_META: Record<string, PathMeta> = {
  // Core Info
  title: { tab: "Core Info", section: "Title" },
  description: { tab: "Core Info", section: "Description" },
  language: { tab: "Core Info", section: "Language" },
  version: { tab: "Core Info", section: "Version" },
  privacy: { tab: "Core Info", section: "Privacy" },
  release_date: { tab: "Core Info", section: "Release date" },
  last_modified: { tab: "Core Info", section: "Last modified" },
  long_description: { tab: "Core Info", section: "Long description" },
  schema_version: { tab: "Core Info", section: "Schema version" },
  // Contacts
  primary_contact: { tab: "Contacts", section: "Primary contact" },
  interest_holders: { tab: "Contacts", section: "Interest Holders", item: "Interest Holder" },
  // Links & Media
  links: { tab: "Links & Media", section: "Links", item: "Link" },
  typed_links: { tab: "Links & Media", section: "Typed links", item: "Typed link" },
  logos: { tab: "Links & Media", section: "Logos", item: "Logo" },
  // Classification
  keywords: { tab: "Classification", section: "Keywords", item: "Keyword" },
  taxa: { tab: "Classification", section: "Taxonomy", item: "Taxonomy entry" },
  resources: { tab: "Classification", section: "Ontology resources", item: "Resource" },
  license: { tab: "Classification", section: "License" },
  spatial_coverage: { tab: "Classification", section: "Spatial coverage" },
  // Study Details
  counts: { tab: "Study Details", section: "Counts", item: "Count" },
  participant_criteria: { tab: "Study Details", section: "Participant criteria", item: "Criterion" },
  extra_properties: { tab: "Study Details", section: "Extra properties" },
  extra_properties_list: { tab: "Study Details", section: "Extra properties" },
  // Publications & Funding
  publications: { tab: "Publications & Funding", section: "Publications", item: "Publication" },
  funding_sources: { tab: "Publications & Funding", section: "Funding sources", item: "Funding source" },
  // PCGL Info
  study_status: { tab: "PCGL Info", section: "Study status" },
  study_context: { tab: "PCGL Info", section: "Study context" },
  pcgl_dac_id: { tab: "PCGL Info", section: "PCGL DAC ID" },
  program_name: { tab: "PCGL Info", section: "Program name" },
  domain: { tab: "PCGL Info", section: "Domains", item: "Domain" },
  discovery: { tab: "Core Info", section: "Discovery config" },
};

/** Convert a raw Zod dot-path (e.g. "taxa.0.id") to a human-readable breadcrumb. */
export function formatErrorPath(path: string): string {
  if (!path) return "Cross-field validation";
  const [root, indexStr, ...rest] = path.split(".");
  const meta = PATH_META[root];
  if (!meta) return path;

  const hasIndex = indexStr !== undefined && /^\d+$/.test(indexStr);
  const sectionLabel = hasIndex && meta.item ? `${meta.item} #${parseInt(indexStr) + 1}` : meta.section;
  const fieldPart = !hasIndex && rest.length === 0 && indexStr ? ` › ${indexStr}` : "";
  return `${meta.tab} › ${sectionLabel}${fieldPart}`;
}

/** Helper to access a nested value from a plain object by path array */
export function getNestedValue(obj: unknown, path: (string | number)[]): unknown {
  let current = obj;
  for (const key of path) {
    if (current === null || current === undefined) return undefined;
    current = (current as Record<string | number, unknown>)[key];
  }
  return current;
}

/** Shape of a keywords/taxa entry in the form (see OntologyFields) */
export type OntologyFormEntry = { type: "string"; value?: string } | { type: "ontology"; id?: string; label?: string };

/** Convert a keywords/taxa form entry back to the plain string or OntologyClass the schema expects. */
export function stringOrOntologyFromFormValue(entry: string | OntologyFormEntry): string | OntologyClass {
  if (typeof entry === "string") return entry;
  if (entry.type === "ontology") return { id: entry.id ?? "", label: entry.label ?? "" };
  return entry.value ?? "";
}

/** Convert date string fields to dayjs objects so antd DatePicker receives the correct type */
export function prepareInitialValues(
  values: Partial<DatasetModelBaseType> | undefined,
): Record<string, unknown> | undefined {
  if (!values) return undefined;
  const result: Record<string, unknown> = { ...values };
  if (result.release_date) result.release_date = dayjs(result.release_date as string);
  if (result.last_modified) result.last_modified = dayjs(result.last_modified as string);
  if (Array.isArray(result.publications)) {
    result.publications = result.publications.map((pub: Record<string, unknown>) => ({
      ...pub,
      publication_date: pub.publication_date ? dayjs(pub.publication_date as string) : undefined,
    }));
  }
  if (Array.isArray(result.keywords)) {
    result.keywords = result.keywords.map((kw: unknown) =>
      typeof kw === "string"
        ? { type: "string", value: kw }
        : { type: "id" in (kw as object) ? "ontology" : "string", ...(kw as object) },
    );
  }
  if (Array.isArray(result.taxa)) {
    result.taxa = result.taxa.map((t: unknown) =>
      typeof t === "string"
        ? { type: "string", value: t }
        : { type: "id" in (t as object) ? "ontology" : "string", ...(t as object) },
    );
  }
  if (Array.isArray(result.funding_sources)) {
    result.funding_sources = (result.funding_sources as Record<string, unknown>[]).map((fs) => {
      if ("url" in fs && "label" in fs) {
        return { ...fs, _type: "link" };
      }
      return {
        ...fs,
        _type: "funding_source",
        funder: fs.funder && typeof fs.funder === "object" ? ((fs.funder as { name?: string }).name ?? "") : fs.funder,
      };
    });
  }
  if (
    result.spatial_coverage !== null &&
    result.spatial_coverage !== undefined &&
    typeof result.spatial_coverage !== "string"
  ) {
    result.spatial_coverage = JSON.stringify(result.spatial_coverage, null, 2);
  }
  return result;
}
