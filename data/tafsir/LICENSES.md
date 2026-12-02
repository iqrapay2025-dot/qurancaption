# Tafsir Data Sources & License Audit

This folder (`data/tafsir/`) holds documentation only — **no tafsir text or JSON payloads are stored or committed here**.

## Upstream Distribution Tooling
- **Repository:** [https://github.com/spa5k/tafsir_api](https://github.com/spa5k/tafsir_api)
- **Pinned Version:** `v1.2.3`
- **Tooling License:** MIT License (applies to the repository tooling/scripts only; individual tafsir texts originate from third-party repositories and retain their own source terms).

## Feature Flag Policy (Fail-Closed Default)
Because all 8 approved editions below originate on QUL (Quranic Universal Library) with the literal resource `/licence` notice:

> *"We don’t have copyright information for this resource."*

all 8 editions are marked **`UNVERIFIED`** and gated **OFF by default** in production until explicit legal/publisher terms are confirmed. Enable individually or globally via environment configuration:
- `TAFSIR_ENABLE_UNVERIFIED=true` — enables all 8 approved vetted editions
- `TAFSIR_ENABLED_EDITIONS=slug1,slug2` — enables specific approved slugs only

Pre-existing local snapshot aliases (`ibn_kathir` and `muyassar` under `data/quran/tafsir/`) remain active for backward compatibility while vetted editions are verified.

---

## Approved Editions License Table

| # | Slug | Edition Name | Author | Source URL (per `spa5k/tafsir_api`) | License / Terms Found on Source Page | Status |
|---:|---|---|---|---|---|---|
| 1 | `en-tafisr-ibn-kathir` | Ibn Kathir (Abridged) | Hafiz Ibn Kathir (d. 774 AH) | [https://qul.tarteel.ai/resources/tafsir/35](https://qul.tarteel.ai/resources/tafsir/35) | QUL `/licence`: *"We don’t have copyright information for this resource."* (Darussalam abridged English translation copyright unconfirmed) | **UNVERIFIED** |
| 2 | `tafsir-al-jalalayn` | Al-Jalalayn | Jalal al-Din al-Mahalli (d. 864 AH) & Jalal al-Din al-Suyuti (d. 911 AH) | [https://qul.tarteel.ai/resources/tafsir/573](https://qul.tarteel.ai/resources/tafsir/573) | QUL `/licence`: *"We don’t have copyright information for this resource."* (Feras Hamza English translation copyright unconfirmed) | **UNVERIFIED** |
| 3 | `ar-tafsir-ibn-kathir` | Tafsir Ibn Kathir | Hafiz Ibn Kathir (d. 774 AH) | [https://qul.tarteel.ai/resources/tafsir/22](https://qul.tarteel.ai/resources/tafsir/22) | QUL `/licence`: *"We don’t have copyright information for this resource."* (Classical text public domain; critical edition/tahqiq footnotes copyright unconfirmed) | **UNVERIFIED** |
| 4 | `ar-tafsir-al-tabari` | Tafsir al-Tabari | Imam al-Tabari (d. 310 AH) | [https://qul.tarteel.ai/resources/tafsir/37](https://qul.tarteel.ai/resources/tafsir/37) | QUL `/licence`: *"We don’t have copyright information for this resource."* (Classical text public domain; Shakir/modern editorial footnotes unconfirmed) | **UNVERIFIED** |
| 5 | `ar-tafsir-al-baghawi` | Tafsir al-Baghawi | Imam al-Baghawi (d. 516 AH) | [https://qul.tarteel.ai/resources/tafsir/27](https://qul.tarteel.ai/resources/tafsir/27) | QUL `/licence`: *"We don’t have copyright information for this resource."* (Classical text public domain; modern editorial notes unconfirmed) | **UNVERIFIED** |
| 6 | `ar-tafseer-al-qurtubi` | Tafsir al-Qurtubi | Imam al-Qurtubi (d. 671 AH) | [https://qul.tarteel.ai/resources/tafsir/23](https://qul.tarteel.ai/resources/tafsir/23) | QUL `/licence`: *"We don’t have copyright information for this resource."* (Classical text public domain; digitized edition terms unconfirmed) | **UNVERIFIED** |
| 7 | `ar-tafsir-as-saadi` | Tafsir As-Saadi | Shaykh Abd al-Rahman as-Saadi (d. 1376 AH) | [https://qul.tarteel.ai/resources/tafsir/308](https://qul.tarteel.ai/resources/tafsir/308) | QUL `/licence`: *"We don’t have copyright information for this resource."* (20th-century work; heirs/publisher commercial redistribution rights unconfirmed) | **UNVERIFIED** |
| 8 | `ar-tafsir-muyassar` | Tafsir al-Muyassar | Committee of Scholars, King Fahd Glorious Quran Printing Complex | [https://qul.tarteel.ai/resources/tafsir/38](https://qul.tarteel.ai/resources/tafsir/38) | QUL `/licence`: *"We don’t have copyright information for this resource."* (King Fahd Complex free distribution permission vs commercial API terms unconfirmed) | **UNVERIFIED** |

---

## Rejected Duplicate Candidates (Excluded)
- **`en-al-jalalayn`** (`altafsir.com`): Excluded in favor of `tafsir-al-jalalayn` (`qul.tarteel.ai/resources/tafsir/573`) because `en-al-jalalayn/1.json` ayah 2 contains unrelated Sufi/Kashani esoteric commentary (*"archetypal forms ṣuwar nawʿiyya..."*) and strips commas and editorial brackets. Additionally, `altafsir.com/Copyright.asp` returns HTTP 404.
- **`ar-tafseer-al-saddi`** (`qul.tarteel.ai/resources/tafsir/24`): Excluded in favor of `ar-tafsir-as-saadi` (`qul.tarteel.ai/resources/tafsir/308`) because `ar-tafseer-al-saddi` omits ayahs in Surah 2 (`2:107`, `2:109`, `2:111`, `2:286`), uses Latin commas `,` in Arabic prose, and collapses entries into single unbroken paragraphs.
- **Strictly excluded categories:** No *Ma'ariful Quran*, *Tazkirul Quran*, *Tanwir al-Miqbas*, Sufi/esoteric tafsirs, *Qutb*, *I'rab*, vocabulary, or dependency-graph datasets are permitted in configuration or ingestion scripts.
