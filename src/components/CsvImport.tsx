import { useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import type { UnitSystem } from '../engine/types'
import { formatDay, todayIso } from '../log/dates'
import type { LogEntry } from '../log/entries'
import type { CsvFile, CsvMapping } from '../log/csvImport'
import { combineImports, csvToEntries, guessMapping, MAX_CSV_BYTES, mergeImport, readCsv } from '../log/csvImport'
import { weightForDisplay } from '../log/draft'
import { Choice } from './fields'

interface CsvImportProps {
  entries: LogEntry[]
  unit: UnitSystem
  /** Saves the new log; false when storage is blocked (the caller shows the message). */
  persist: (next: LogEntry[]) => boolean
  showToast: (message: string) => void
}

const COLUMN_FIELDS = [
  { key: 'date', label: 'Date' },
  { key: 'calories', label: 'Calories' },
  { key: 'protein', label: 'Protein (g)' },
  { key: 'carbs', label: 'Carbs (g)' },
  { key: 'fats', label: 'Fats (g)' },
  { key: 'weight', label: 'Weight' },
  { key: 'completed', label: 'Day completed (yes / no)' },
] as const

type ColumnKey = (typeof COLUMN_FIELDS)[number]['key']

const UNIT_OPTIONS = [
  { value: 'lb' as const, label: 'lb' },
  { value: 'kg' as const, label: 'kg' },
]

const PREVIEW_DAYS = 3
// Enough for a food export and a weight export from a couple of apps; more is likely a wrong pick
const MAX_FILES = 10

interface ImportFile {
  id: number
  name: string
  csv: CsvFile
  mapping: CsvMapping
}

/**
 * Import daily totals from other apps' CSV exports: guess each file's columns, let the user
 * check them, then merge every file into the log at once.
 */
export function CsvImport({ entries, unit, persist, showToast }: CsvImportProps) {
  const [files, setFiles] = useState<ImportFile[]>([])
  const fileInput = useRef<HTMLInputElement>(null)
  const nextId = useRef(1)
  const today = todayIso()

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(event.target.files ?? [])
    event.target.value = '' // so picking the same file again still fires a change
    if (picked.length === 0) return

    const room = MAX_FILES - files.length
    const added: ImportFile[] = []
    const problems: string[] = []
    for (const each of picked.slice(0, room)) {
      if (each.size > MAX_CSV_BYTES) {
        problems.push(`${each.name} is too big to import (over 5 MB).`)
        continue
      }
      const result = readCsv(await each.text())
      if (!result.ok) {
        problems.push(picked.length > 1 || files.length > 0 ? `${each.name}: ${result.message}` : result.message)
        continue
      }
      const guessed = guessMapping(result.file)
      // A weight column with no unit in its name is read in the unit the user has picked in the app.
      const headerSaysUnit = guessed.weight !== null && /\b(kg|lb|lbs)\b/i.test(result.file.headers[guessed.weight])
      added.push({
        id: nextId.current++,
        name: each.name,
        csv: result.file,
        mapping: headerSaysUnit ? guessed : { ...guessed, weightUnit: unit === 'metric' ? 'kg' : 'lb' },
      })
    }
    if (picked.length > room) problems.push(`Up to ${MAX_FILES} files at a time; the rest were left out.`)
    if (problems.length > 0) showToast(problems.join(' '))
    if (added.length > 0) setFiles(current => [...current, ...added])
  }

  function updateMapping(id: number, change: Partial<CsvMapping>) {
    setFiles(current => current.map(file => (file.id === id ? { ...file, mapping: { ...file.mapping, ...change } } : file)))
  }

  function removeFile(id: number) {
    setFiles(current => current.filter(file => file.id !== id))
  }

  const picker = (
    <input
      ref={fileInput}
      type="file"
      accept=".csv,text/csv"
      multiple
      className="visually-hidden"
      tabIndex={-1}
      aria-label="CSV file"
      onChange={handleFiles}
    />
  )

  if (files.length === 0) {
    return (
      <div className="card">
        <h2 className="card-title">Import from another app</h2>
        <p className="card-text">
          Bring in daily totals from CSV exports, such as Cronometer&apos;s daily nutrition and biometrics exports or MyFitnessPal&apos;s nutrition
          and measurement summaries. You can pick several files at once, and you check the columns before anything is saved.
        </p>
        <div className="actions">
          <button type="button" className="btn btn-secondary" onClick={() => fileInput.current?.click()}>
            Choose CSV files
          </button>
          {picker}
        </div>
      </div>
    )
  }

  const previews = files.map(file => csvToEntries(file.csv, file.mapping, today))
  const combined = combineImports(previews.map(preview => preview.entries))
  const days = combined.entries
  const skippedRows = previews.reduce((total, preview) => total + preview.skippedRows, 0)
  const withCalories = days.filter(entry => entry.calories !== undefined).length
  const withWeight = days.filter(entry => entry.weightKg !== undefined).length
  const notComplete = days.filter(entry => entry.incomplete).length
  const existing = new Set(entries.map(entry => entry.date))
  const alreadyLogged = days.filter(entry => existing.has(entry.date)).length
  const several = files.length > 1

  function handleImport() {
    const merged = mergeImport(entries, days)
    if (persist(merged.entries)) {
      const fromFiles = several ? ` from ${files.length} files` : ''
      const updated = merged.updated > 0 ? ` (${merged.updated} already in your log updated)` : ''
      showToast(`Imported ${days.length} days${fromFiles}${updated}`)
      setFiles([])
    }
  }

  return (
    <div className="card stack">
      <h2 className="card-title">Import from another app</h2>

      {files.map((file, index) => (
        <ImportFileCheck
          key={file.id}
          file={file}
          idPrefix={`csv-${file.id}`}
          firstFile={index === 0}
          canRemove={several}
          onChange={change => updateMapping(file.id, change)}
          onRemove={() => removeFile(file.id)}
        />
      ))}

      {files.length < MAX_FILES ? (
        <div>
          <button type="button" className="btn btn-secondary btn-small" onClick={() => fileInput.current?.click()}>
            Add another file
          </button>
          {picker}
        </div>
      ) : null}

      <div className="import-preview" data-testid="import-preview" aria-live="polite">
        {days.length === 0 ? (
          <p className="card-text">
            {files.some(file => file.mapping.date === null) ? 'Pick the date column to see what will be imported.' : 'No days to import with these columns.'}
          </p>
        ) : (
          <>
            <p className="card-text">
              {days.length} days from {formatDay(days[0].date, today)} to {formatDay(days[days.length - 1].date, today)}: {withCalories} with calories,{' '}
              {withWeight} with weight.
              {notComplete > 0 ? ` ${notComplete} marked not complete.` : ''}
              {alreadyLogged > 0 ? ` ${alreadyLogged} are already in your log; the file's numbers replace theirs.` : ''}
              {combined.inSeveralFiles > 0
                ? ` ${combined.inSeveralFiles} days are in more than one file; where two files both have food or weight for a day, the one listed later is used.`
                : ''}
              {skippedRows > 0 ? ` ${skippedRows} rows skipped (no readable date, a future date, or nothing to import).` : ''}
            </p>
            <ul className="preview-days">
              {days.slice(-PREVIEW_DAYS).map(entry => (
                <li key={entry.date}>
                  <span>{formatDay(entry.date, today)}</span>
                  <span>
                    {[
                      entry.calories !== undefined ? `${entry.calories.toLocaleString('en-US')} cal` : '',
                      entry.weightKg !== undefined ? `${weightForDisplay(entry.weightKg, unit)} ${unit === 'imperial' ? 'lb' : 'kg'}` : '',
                      entry.incomplete ? 'not complete' : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <div className="actions">
        <button type="button" className="btn btn-primary" onClick={handleImport} disabled={days.length === 0}>
          {days.length === 0 ? 'Import' : `Import ${days.length} days`}
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => setFiles([])}>
          Cancel
        </button>
      </div>
    </div>
  )
}

interface ImportFileCheckProps {
  file: ImportFile
  idPrefix: string
  firstFile: boolean
  canRemove: boolean
  onChange: (change: Partial<CsvMapping>) => void
  onRemove: () => void
}

/** One file's column check, in a group named after the file so each file's dropdowns stay apart. */
function ImportFileCheck({ file, idPrefix, firstFile, canRemove, onChange, onRemove }: ImportFileCheckProps) {
  const { mapping, csv } = file
  const isMetricFile = mapping.metric !== null
  const showUnit = mapping.weight !== null && (!isMetricFile || mapping.unit === null)

  function setColumn(key: ColumnKey, value: string) {
    onChange({ [key]: value === '' ? null : Number(value) })
  }

  return (
    <fieldset className={`import-file${firstFile ? '' : ' import-file-more'}`}>
      <legend className="visually-hidden">{file.name}</legend>
      <div className="import-file-head">
        <p className="card-text">
          <strong>{file.name}</strong>: {csv.rows.length.toLocaleString('en-US')} rows.{' '}
          {isMetricFile ? 'One measurement per row, so only body weight is read.' : 'Check which column holds what.'}
        </p>
        {canRemove ? (
          <button type="button" className="btn btn-secondary btn-small" onClick={onRemove} aria-label={`Remove ${file.name}`}>
            Remove
          </button>
        ) : null}
      </div>

      {!isMetricFile ? (
        <div className="column-picks">
          {COLUMN_FIELDS.map(field => (
            <div className="field" key={field.key}>
              <label htmlFor={`${idPrefix}-${field.key}`} className="field-label">
                {field.label}
              </label>
              <div className="select-input">
                <select id={`${idPrefix}-${field.key}`} value={mapping[field.key] ?? ''} onChange={event => setColumn(field.key, event.target.value)}>
                  <option value="">Not in this file</option>
                  {csv.headers.map((header, index) => (
                    <option key={index} value={index}>
                      {header || `Column ${index + 1}`}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {showUnit ? (
        <Choice
          legend="Weight unit in this file"
          name={`${idPrefix}-unit`}
          variant="segmented"
          options={UNIT_OPTIONS}
          value={mapping.weightUnit}
          onChange={value => onChange({ weightUnit: value })}
        />
      ) : null}
    </fieldset>
  )
}
