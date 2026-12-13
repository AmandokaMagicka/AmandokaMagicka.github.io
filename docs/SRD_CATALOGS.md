# SRD catalogs and data formats

## Source and license

The catalogs use the current official System Reference Document 5.2.1 (SRD 5.2.1), licensed under Creative Commons Attribution 4.0. The official download and license notice are on the [D&D Beyond SRD page](https://www.dndbeyond.com/srd), and the [official PDF](https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf) contains the referenced page numbers. The required attribution is shipped in `public/data/ATTRIBUTION.txt`.

Structured records were snapshotted from Open5e API v2, filtered to its `srd-2024` document key, whose publisher metadata identifies Wizards of the Coast and CC BY 4.0. The official PDF is the authority; the API is only the structured transcription source. Public-data assets are static and local. The app does not call Open5e or any other remote catalog endpoint. `PUBLIC_DATA_BASE_URL` remains unset; an explicitly configured base URL can serve the same relative paths later.

The API identifies its document as SRD 5.2, not the minor revision 5.2.1. Catalog counts and category boundaries were checked against the official 5.2.1 PDF and current SRD descriptions. This is not a line-by-line audit of every stat block or feature field; individual mechanical transcription differences remain a review limitation. All retained source records are restricted to the 2024 SRD document key, and no 2014-only or third-party records are included.

The source provides English names and mechanical text. `public/data/locales/pt-BR.json` contains project-authored Portuguese category labels and translations for the 18 skill names; those translations are not presented as official WotC translations. Stable IDs and mechanics remain language-neutral. Other source names fall back to English until reviewed translations are added.

## Catalog coverage

| Catalog | Records | Official section |
|---|---:|---|
| Species | 9 | Character Species, p. 83 |
| Classes | 12 | Classes, p. 28 onward |
| Subclasses | 12 | Class Subclasses, p. 30 onward |
| Backgrounds | 4 | Character Backgrounds, p. 83 |
| Feats | 17 | Feats, p. 87 |
| Skills | 18 | Skill List, p. 8 |
| Languages | 19 | Standard and Rare Languages, p. 19 |
| Weapons | 38 | Weapons, p. 89 |
| Armor | 12 | Armor, p. 92 (excluding the separately cataloged shield) |
| Shields | 1 | Shield, p. 92 |
| Tools | 39 | Tools, p. 93 |
| Equipment | 99 | Nonmagical equipment categories, p. 94 onward |
| Spells | 339 | Spells, p. 104 onward |
| Monsters | 235 | Monsters A–Z, p. 258 onward; the separate Animals appendix is not counted as monsters |
| Damage types | 13 | Damage Types, p. 16 and Rules Glossary |

Species, classes, subclasses, backgrounds, feats, spells, equipment, and monster records preserve their source mechanics in structured fields. The catalog is a data pack, not an implementation of those feature rules. Records carry a `pending` execution marker until a corresponding engine capability consumes them. Skill records map to F03-B identifiers, and class IDs map to the existing F03-D Hit Die identifiers through `src/engine/catalog/catalog-adapters.ts`.

F04-C adds only structured creation metadata under the existing background `mechanics` objects: eligible ability IDs, F03-B skill IDs, stable tool/feat IDs, and the A/B starting-equipment packages. Original source benefit descriptions remain intact and are checked against those fields by the character domain. Language records add `mechanics.languageCategory` with the SRD 5.2.1 Standard/Rare classification (10/9). Catalog format/counts remain unchanged because these are additive mechanics fields accepted by the catalog schema.

Catalog record IDs are stable, lowercase, category-prefixed slugs. Cross-catalog relationships use those IDs; subclass records link to their parent class. Each record carries its source document, official PDF reference/page, category, mechanical payload, and execution status. Presentation labels live separately from IDs.

## Files and loading

`public/data/manifest.json` declares format version 1 and each catalog's relative path and expected record count. Data is separated into `character/`, `equipment/`, `rules/`, `spells/`, and `monsters/`. `CatalogDataService` uses `PublicDataService.loadCatalogJson`; without an approved base URL it requests the bundled `data/...` assets. With an explicitly configured URL base, it requests the same safe relative paths from that host.

Runtime validation checks manifest and catalog versions, categories, record shape, safe paths, duplicate IDs, expected counts, and relationship targets. Network/file errors from missing or malformed static JSON reject the loader promise. Catalog validation lives in plain TypeScript under `src/engine/catalog` and has no Angular dependency.

## Engine compatibility and execution limits

The catalog does not duplicate F02 or F03 rules. `toEngineSkillReference` maps SRD skill names and associated abilities into F03-B types. `toEngineClassReference` validates class IDs through the F03-D Hit Die table. Other catalog mechanics are supplied as data for existing and future engines; no character builder, combat, or spellcasting integration is added here. Class features, subclass features, species traits, feats, monster actions, and equipment effects are marked pending because their applicable rules systems are outside this scope or are not fully executable yet.

Catalog loading is available through `CatalogDataService`; no catalog page or character-creation flow consumes it in F03-G. Creature stat blocks are retained as reference data and do not execute attacks, conditions, movement, or rests.

## Post-MVP package transition (planned 2026-12-12)

The manifest/catalog format v1 described above is the delivered MVP contract, not the future package contract. v0.2.0 plans to wrap the current 15 catalogs as the default local SRD content pack and add package identity/version, exact dependencies, compatibility, conflict declarations, qualified IDs and a deterministic resolver. The existing global slugs and `CatalogDataService` remain available behind aliases/adapters until parity with character creation, combat and saved campaigns is demonstrated. No bulk ID rewrite is planned.

The default SRD pack must remain selected automatically and usable without opening package settings. Custom catalogs may add records; replacement requires an explicit, validated override. A disabled or missing pack referenced by a character/campaign must not silently resolve to a different record. Existing `catalogSnapshot` records format/source only and do not pin package identity; v0.2 must add optional pins while keeping legacy records readable and preserving their bytes on incompatibility. See [Architecture](ARCHITECTURE.md#direção-pós-mvp--pacotes-e-regras-modulares-2026-12-12) and [Roadmap](ROADMAP.md#v020--fundação-modular-e-pacotes-de-conteúdo).

## Final integration evidence (2026-12-02)

All 15 manifest entries and 867 records were read from disk. Every declared count and category matched; record IDs were unique across catalogs; all relationship IDs resolved. The engine adapter tests verify skill and class mappings against the F03-B/F03-D contracts. The full suite passed with 305 tests in 26 files. TypeScript and production build passed; the build reports one home CSS budget warning (7.97 kB, 3.97 kB over its 4 kB warning budget). This validates catalog structure and references, not every source mechanic line by line. See [F03 integration audit](RULES_INTEGRATION.md) for the SRD and F04 boundary.
