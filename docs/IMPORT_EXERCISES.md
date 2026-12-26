# How to import exercises (CSV)

Add many exercises, or change many at once, with a spreadsheet. Nothing is saved until you have seen a preview
and pressed **Apply**.

Sample file: [`exercises-import-sample.csv`](exercises-import-sample.csv). It changes one existing exercise
(Close-grip bench press: rest becomes 120–180 s) and adds one new one (Kettlebell floor press). It was tested on
the local server on 2026-12-25: the preview showed "1 new, 1 updated, 0 errors".

## Steps

1. **Export first.** Exercises → **Import / Export** → **Export CSV**. You get a file in the right format with
   your exercises in it (the current search and filters apply, up to 1,000 rows).
2. **Edit it** in Excel, Google Sheets or LibreOffice.
   - **Change an exercise:** keep its `id`, edit the other cells.
   - **Add an exercise:** leave `id` empty and fill in at least `name`, `slug`, `category`, `difficulty` and
     `exercise_type`.
   - Don't change the header row. You may delete the grey columns at the end (see below).
3. **Save as "CSV UTF-8"** (Excel: File → Save as → *CSV UTF-8 (Comma delimited)*; Google Sheets: File →
   Download → *Comma-separated values*). At most 1,000 rows and 4 MB.
4. **Import.** Exercises → **Import / Export** → **Import CSV** → choose the file. A preview lists every row as
   **new**, **updated**, **unchanged** or **error** (with the reason next to the cell). Nothing is saved yet.
5. **Fix and retry** if any row has an error: edit the file and import it again. **Apply** only appears when
   there are no errors.
6. **Apply** within 15 minutes. New exercises arrive as **drafts**; add their muscles and media and publish them
   as usual. If someone changed one of the same exercises meanwhile, you'll be asked to import the file again.

## The columns

| Column | What to write | Example |
|---|---|---|
| `id` | Empty for a new exercise. Keep it as exported to change one. | `close_grip_bench_press` |
| `name` | Up to 60 characters, unique. | `Kettlebell floor press` |
| `slug` | Lower-case letters, digits and single dashes. Unique, can't be changed later. | `kettlebell-floor-press` |
| `category` | One of: `abs`, `back`, `biceps`, `chest`, `forearms`, `legs`, `shoulders`, `triceps` | `chest` |
| `description` | Plain text. | |
| `difficulty` | `beginner`, `intermediate` or `advanced` | `beginner` |
| `exercise_type` | `compound`, `isolation`, `stretching` or `cardio` | `compound` |
| `equipment_ids` | One per line in the cell: `barbell`, `dumbbells`, `cable`, `smith_machine`, `resistance_bands`, `bodyweight`, `kettlebells`, `gym_machines`, `bench`, `pull_up_bar` | `barbell` ⏎ `bench` |
| `equipment_match` | `all` (needs every item) or `any` (one of them is enough) | `all` |
| `unlisted_equipment` | Equipment that isn't in the list, as text. | |
| `starting_position` | Plain text. | |
| `movement_steps` | One step per line in the cell. | |
| `breathing` | Plain text. | |
| `common_mistakes` | One per line in the cell. | |
| `safety` | One per line in the cell. | |
| `recommended_sets` | A number 1–10 or a range. | `3` or `3–4` |
| `recommended_reps` | A number or a range, optional words after it. | `8–12` or `30 s each side` |
| `recommended_rest` | Seconds, ending in `s`. | `60–90 s` (not `2 min`) |
| `status`, `primary_muscles`, `secondary_muscles`, `image`, `video`, `updated` | Exported for reference only; **ignored on import**. Publishing, muscles and media have their own screens. | |

**One item per line in a cell:** press **Alt+Enter** (Windows Excel), **Option+Enter** (Mac Excel) or
**Ctrl+Enter** (Google Sheets) between items.

**Dashes:** a range can use `-` or `–` (`8-12` and `8–12` are both fine).

**Cells starting with `=`, `+`, `-` or `@`** are exported with a `'` in front so spreadsheets don't run them as
formulas. Leave the `'` in place; the import removes it.

## Who can import

Staff whose role can both add and edit exercises (admin and content editor). Each changed exercise is recorded
in **All changes**.
