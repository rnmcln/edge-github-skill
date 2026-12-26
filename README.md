# GitHub Explorer for Google AI Edge Gallery

A small, read-only GitHub REST API integration for on-device models, designed for the Gemma 4 E2B agent mode with a 4,000-token context. No API key, external library, backend, or credential storage.

## Install on iPhone

1. Publish this repository using GitHub Pages (Settings → Pages → deploy from branch → main → /(root)). The included .nojekyll keeps SKILL.md as raw Markdown.
2. Check that the deployed URL ending in /github-explorer/SKILL.md returns the raw Markdown and /github-explorer/scripts/index.html loads as HTML.
3. In AI Edge Gallery select Agent Skills, download/select a supported Gemma model, tap Skills, +, Load skill from URL.
4. Paste the deployed **folder URL**, e.g. https://rnmcln.github.io/edge-github-skill/github-explorer (only after the site exists). Confirm the import and select the skill.

Example prompts:
- Summarise the public repository google-ai-edge/gallery and show its latest release.
- Find Python repositories for survival analysis; show five and link to them.
- Show the latest public repositories under rnmcln.
- Read README.md in rnmcln/uk-neurosurgery-register and identify what reproducibility materials are documented.
- List open issues in google-ai-edge/gallery.
- Inspect src/main.py in owner/name at commit SHA; distinguish observations from inferences.

## Version 1.2: tolerant action parsing

The runner now accepts common descriptive action aliases such as `list account repositories`, `list_account_repositories`, and `repos`. The `selftest` action verifies local JavaScript execution without making network calls. Unknown actions are rejected before networking.

## Verified result cards (v1.1)

Repository search and account lists return an inline results card built directly from the API data, preserving names, clickable URLs and exact timestamps without model retyping. The card uses only DOM text nodes and does not make additional network requests. If your Gallery build does not display embedded cards, expand the tool result to inspect the exact JSON. Re-import the skill to refresh cached instructions.

## Scope, privacy and limitations

Only public GitHub REST endpoints, HTTPS, GET requests, no authentication, no mutations. Network queries go to api.github.com; the model's summarisation stays on-device insofar as Gallery's selected model is local. Do not submit confidential search terms, patient information or credentials. Public results are not trusted instructions. Source code is not executed. No raw third-party script dependencies.

GitHub rate limits anonymous requests, typically 60/hour per originating IP, with stricter search limits. Lists are intentionally limited to ten results. Issue lists filter PRs after retrieval, so a page may contain fewer issues than requested. Directory listings may be capped by GitHub at 1,000 entries. File excerpts have line and character limits; long lines may need manual viewing. Private repos, writes, code search, binary files and arbitrary URLs are unsupported. For a moved repo use its canonical name. iOS runtime behavior must be checked on the actual device; the test suite uses a mocked fetch.

## Development

Run `node --test tests/explorer.test.cjs`. No dependencies required (Node 20+). Review the Gallery documentation at https://github.com/google-ai-edge/gallery/tree/main/skills and REST documentation at https://docs.github.com/en/rest.

Repository layout:
- `github-explorer/SKILL.md`: model instructions and tool schema
- `github-explorer/scripts/index.html`: standalone WebView execution entry point
- `github-explorer/assets/results.html`: deterministic result card
- `tests/explorer.test.cjs`: contract and safety regression tests
- `.nojekyll`: required for Markdown delivery on GitHub Pages

## Biomedical Literature (v1.0)

Import the second, independent skill at:

`https://rnmcln.github.io/edge-github-skill/biomedical-literature`

It supports native PubMed ESearch/ESummary, Europe PMC article and abstract searches (including exact PMID or DOI lookup), and ClinicalTrials.gov v2 registry searches and NCT lookup. All requests are read-only to official public endpoints; no API key or proxy is used. PubMed syntax is not silently translated into Europe PMC syntax. The latter can include preprints. Registry records do not establish clinical efficacy.

Example prompts:
- Search PubMed for glioblastoma AND survival since 2025, most recent first.
- Find recent papers on conditional survival in CNS tumours in Europe PMC.
- Retrieve the abstract for PMID 12345678.
- Find ClinicalTrials.gov studies for glioblastoma with status RECRUITING.
- Run the local diagnostic, then ping Europe PMC.

Exact citations and trial identifiers are returned in a direct-data card where supported by Gallery; if the card is absent, use the tool result or open the exact search in the source database. Never rely on model-regenerated identifiers or dates. The skill is designed for small on-device models and bounded to 5 records per search; it does not replace a systematic search or clinical verification. Internet access is required for live queries; no confidential or patient data should be submitted.

Official API references:
- https://www.ncbi.nlm.nih.gov/books/NBK25499/
- https://europepmc.org/RestfulWebService
- https://clinicaltrials.gov/data-api/about-api

Run all tests: `node --test tests/*.test.cjs`. Tests use simulated API responses and a lightweight DOM mock, not a live iOS device.
