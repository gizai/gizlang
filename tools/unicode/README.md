# Unicode tables

`generate.giz` generates the tables of `sdk/core/unicode.giz` (`gizlang/unicode`) from the Unicode **17.0.0** UCD.
The code before the first table is the SDK file's own, and the generator keeps it.

> **Note:** Edit the code in `sdk/core/unicode.giz` and the tables only through `generate.giz`.

## API

| Function | Behavior |
| --- | --- |
| `codePoints(text)` | The scalars of a text |
| `fromCodePoints(points)` | A text from scalars |
| `appendCodePoint(out, scalar)` | The single UTF-8 encoder |
| `toUpper`, `toLower` | Case mapping, with Final_Sigma. Independent of locale. |
| `fold` | Full default case fold, with no Turkic T mappings |
| `normalize(text, form)` | NFC, NFD, NFKC or NFKD |
| `graphemes(text)` | UAX #29 extended grapheme clusters, also GB9c |
| `idStart(cp)`, `idContinue(cp)`, `spaceSeparator(cp)` | ID_Start, ID_Continue and Zs, for identifier and white space scanners |
| `propertyRanges(key)` | The set of `\p{key}` in an ECMAScript regular expression: binary properties, General_Category, Script and Script_Extensions by any alias, matched exactly. Sorted, merged `[lo, hi]` pairs. |
| `stringProperty(name)` | The sequences of a property of strings (`/v`): Basic_Emoji, the RGI_Emoji sets and RGI_Emoji |
| `simpleFold(cp)`, `simpleUpper(cp)` | Simple case folding (C and S) and simple uppercase |
| `foldOrbit(cp)`, `upperOrbit(cp)` | Every scalar with the same simple folding or uppercase, for case-insensitive matching |
| `slug(text)` | Lowercase NFC letters, marks and digits; other runs as one `-` |

## Inputs and tables

The generator reads:

- UnicodeData;
- SpecialCasing (unconditional entries);
- CaseFolding (C and F);
- DerivedNormalizationProps (Full_Composition_Exclusion);
- GraphemeBreakProperty;
- emoji-data (Extended_Pictographic, Emoji_Presentation);
- emoji-sequences and emoji-zwj-sequences (RGI emoji);
- DerivedCoreProperties (Cased, Case_Ignorable, Indic_Conjunct_Break);
- extracted/DerivedGeneralCategory (L, M and N for `slug`);
- for the ECMAScript properties: PropList, DerivedCoreProperties, emoji-data, DerivedBinaryProperties,
  DerivedNormalizationProps, DerivedGeneralCategory, Scripts, ScriptExtensions, PropertyValueAliases,
  CaseFolding (C and S), emoji-sequences and emoji-zwj-sequences (in `emoji/`, from https://www.unicode.org/Public/17.0.0/emoji/).

Implementation:

- Scalar tables use ranges or mapping entries. Emoji sequences use a sorted, unique string Vec.
- Table lookup takes logarithmic time. Exact entries share one search helper.
- Hangul is algorithmic.
- Canonical order is a stable insertion sort in a combining sequence. It is quadratic only for a
  pathological descending sequence.

## Generate the tables again

1. Get UCD.zip from https://www.unicode.org/Public/17.0.0/ucd/, and extract it into `ucd/`.
   Get `emoji-sequences.txt` and `emoji-zwj-sequences.txt` from
   https://www.unicode.org/Public/17.0.0/emoji/. Put them in `ucd/emoji/`.
   Use the same pinned version for all inputs. The generator checks their version headers.
2. Run these commands outside the repository:

   ```sh
   bin/gizlang build tools/unicode/generate.giz -o generate
   cp sdk/core/unicode.giz current.giz
   ./generate ucd current.giz unicode.giz
   bin/gizlang build tools/unicode/conformance.giz -o conformance
   ./conformance ucd
   ```

3. Copy `unicode.giz` to `sdk/core/unicode.giz` and add it to `sdk/package.json`. No compiler change is needed.

## Conformance

`conformance` checks:

- all twenty NormalizationTest identities of each row;
- that every scalar that is not listed normalizes to itself;
- every GraphemeBreakTest boundary.

| Run (2026-10-09, UCD 17.0.0) | Result |
| --- | --- |
| NormalizationTest | 20,034 rows, 400,680 checks |
| Scalars that are not listed | 4,379,912 checks |
| GraphemeBreakTest | 766 rows |
| Failures | 0 |
| Time | 0.39 s |

`tests/sdk/unicode/unicode.giz` is the regression test in the repository.
`tests/sdk/unicode/emoji/` checks every fully qualified entry in the official
`emoji-test.txt` from https://www.unicode.org/Public/17.0.0/emoji/.
Run `bin/gizlang test sdk/unicode`. Keep the file unchanged as a test fixture.
