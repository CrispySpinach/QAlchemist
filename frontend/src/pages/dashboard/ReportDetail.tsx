import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { apiClient, type Analysis, type Report, type EvidenceFile } from '../../services/apiClient'
import { Badge } from '../../components/dashboard/Badge'
import { Button, Card, ErrorNote, Loading } from '../../components/dashboard/ui'

const STATUSES = ['Open', 'In Progress', 'Resolved'] as const

export default function ReportDetail() {
  const { projectId, reportId } = useParams()
  const [report, setReport] = useState<Report | null>(null)
  const [evidence, setEvidence] = useState<EvidenceFile[]>([])
  const [analyses, setAnalyses] = useState<Analysis[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const [actionError, setActionError] = useState<unknown>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [quotaExceeded, setQuotaExceeded] = useState<{ reset_at?: string; plan?: string } | null>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const load = useCallback(async () => {
    if (!reportId) return
    try {
      const data = await apiClient.getReport(reportId)
      setReport(data.report)
      setEvidence(data.evidence)
      setAnalyses(data.analyses)
      return data
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }, [reportId])

  useEffect(() => { void load() }, [load])

  // Poll while any analysis is processing.
  useEffect(() => {
    const processing = analyses.some((a) => a.status === 'processing')
    if (!processing) {
      if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null }
      return
    }
    pollRef.current ??= setInterval(() => { void load() }, 3000)
    return () => { if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null } }
  }, [analyses, load])

  const analyze = async () => {
    setAnalyzing(true)
    setActionError(null)
    setQuotaExceeded(null)
    try {
      // Key derived from the report: a retry of the same analyze action reuses the original.
      const { analysis } = await apiClient.analyze(reportId!, `analyze-${reportId}`)
      if (analysis.status === 'processing') await load()
      else await load()
    } catch (err) {
      const apiErr = err as { status?: number; code?: string; details?: { reset_at?: string; plan?: string } }
      if (apiErr.code === 'QUOTA_EXCEEDED') setQuotaExceeded(apiErr.details ?? {})
      else setActionError(err)
    } finally {
      setAnalyzing(false)
    }
  }

  const setStatus = async (status: (typeof STATUSES)[number]) => {
    setActionError(null)
    try {
      await apiClient.updateStatus(reportId!, status)
      await load()
    } catch (err) { setActionError(err) }
  }

  if (loading) return <Loading />
  if (error || !report) return <ErrorNote error={error ?? new Error('Report not found')} />

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link to={`/dashboard/projects/${projectId}`} className="text-sm text-fog hover:text-white">← Back to reports</Link>
          <h1 className="mt-1 truncate text-xl font-semibold text-white">{report.title}</h1>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge label={report.status} kind="status" />
            <Badge label={`source: ${report.source_type}`} kind="neutral" />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {STATUSES.map((status) => (
            <Button key={status} variant={report.status === status ? 'primary' : 'ghost'} onClick={() => void setStatus(status)} disabled={report.status === status}>
              {status}
            </Button>
          ))}
        </div>
      </div>

      <ErrorNote error={actionError} />
      {quotaExceeded && (
        <div role="alert" className="rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          <p className="font-medium">Quota exceeded</p>
          <p className="mt-1 text-amber-200/80">
            Your {quotaExceeded.plan ?? 'current'} plan quota is used up for this period.
            {quotaExceeded.reset_at && ` It resets on ${new Date(quotaExceeded.reset_at).toISOString().slice(0, 10)} (UTC).`} Upgrade to Premium for a higher limit.
          </p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="font-medium text-white">Original input</h2>
          <dl className="mt-3 space-y-3 text-sm">
            <Description label="Description" text={report.description} />
            <Description label="Expected behavior" text={report.expected_behavior} />
            <Description label="Actual behavior" text={report.actual_behavior} />
          </dl>
          <p className="mt-4 font-mono text-xs text-fog">Created {new Date(report.created_at).toISOString().replace('T', ' ').slice(0, 16)} UTC</p>
        </Card>

        <Card>
          <h2 className="font-medium text-white">Evidence</h2>
          {evidence.length === 0 ? (
            <p className="mt-3 text-sm text-fog">No evidence files attached.</p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm">
              {evidence.map((file) => (
                <li key={file.id} className="flex items-center justify-between gap-2 rounded-md border border-edge px-3 py-2">
                  <span className="truncate text-slate-200">{file.file_name}</span>
                  <span className="font-mono text-xs text-fog">{file.mime_type} · {(file.file_size / 1024).toFixed(0)} KB</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-medium text-white">AI analysis</h2>
          <div className="flex items-center gap-2">
            <a href={apiClient.exportUrl(reportId!)} download>
              <Button variant="ghost">Export Markdown</Button>
            </a>
            <Button onClick={() => void analyze()} disabled={analyzing || analyses.some((a) => a.status === 'processing')}>
              {analyzing || analyses.some((a) => a.status === 'processing') ? 'Analyzing…' : analyses.length ? 'Retry analysis' : 'Analyze'}
            </Button>
          </div>
        </div>

        {analyses.length === 0 ? (
          <p className="mt-3 text-sm text-fog">No analysis yet. Run one to get a structured report from your evidence.</p>
        ) : (
          <div className="mt-4 space-y-4">
            {analyses.map((analysis) => <AnalysisView key={analysis.id} analysis={analysis} />)}
          </div>
        )}
      </Card>
    </div>
  )
}

function AnalysisView({ analysis }: { analysis: Analysis }) {
  return (
    <div className="rounded-lg border border-edge bg-ink p-4">
      <div className="flex items-center justify-between gap-2">
        <Badge label={analysis.status} kind="status" />
        <p className="font-mono text-xs text-fog">
          {analysis.completed_at ? new Date(analysis.completed_at).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : analysis.started_at.slice(0, 16).replace('T', ' ')}
        </p>
      </div>

      {analysis.status === 'processing' && <p className="mt-3 text-sm text-fog">Analyzing evidence… this usually takes a few seconds.</p>}
      {analysis.status === 'failed' && (
        <p className="mt-3 text-sm text-red-300">
          Analysis failed{analysis.error_message ? ` (${analysis.error_message})` : ''}. Failed analyses do not consume quota — you can retry.
        </p>
      )}

      {analysis.status === 'completed' && analysis.result && (
        <div className="mt-4 space-y-4 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Badge label={analysis.result.severity} kind="severity" />
            <Badge label={analysis.result.category} kind="neutral" />
          </div>
          <p className="leading-relaxed text-slate-200">{analysis.result.summary}</p>

          {analysis.result.observations.length > 0 && (
            <Section title="Observed facts" tone="fact">
              {analysis.result.observations.map((o, i) => (
                <li key={i} className="text-slate-200">{o.description} <span className="font-mono text-xs text-fog">from {o.source}</span></li>
              ))}
            </Section>
          )}
          {analysis.result.probable_causes.length > 0 && (
            <Section title="Probable causes — hypotheses, not confirmed root causes" tone="hypothesis">
              {analysis.result.probable_causes.map((c, i) => (
                <li key={i} className="text-slate-200">
                  {c.hypothesis} <Badge label={`${c.confidence} confidence`} kind="neutral" />
                  {c.supporting_evidence.length > 0 && (
                    <span className="block text-xs text-fog">Evidence: {c.supporting_evidence.join('; ')}</span>
                  )}
                </li>
              ))}
            </Section>
          )}
          {analysis.result.reproduction_steps.length > 0 && (
            <Section title="Reproduction steps" tone="fact">
              {analysis.result.reproduction_steps.map((s, i) => <li key={i} className="text-slate-200">{i + 1}. {s}</li>)}
            </Section>
          )}
          {analysis.result.recommended_actions.length > 0 && (
            <Section title="Recommended actions" tone="fact">
              {analysis.result.recommended_actions.map((s, i) => <li key={i} className="text-slate-200">{s}</li>)}
            </Section>
          )}
          {analysis.result.missing_information.length > 0 && (
            <Section title="Missing information" tone="hypothesis">
              {analysis.result.missing_information.map((s, i) => <li key={i} className="text-fog">{s}</li>)}
            </Section>
          )}
          {analysis.result.limitations.length > 0 && (
            <Section title="Limitations" tone="hypothesis">
              {analysis.result.limitations.map((s, i) => <li key={i} className="text-fog">{s}</li>)}
            </Section>
          )}
        </div>
      )}
    </div>
  )
}

function Section({ title, tone, children }: { title: string; tone: 'fact' | 'hypothesis'; children: React.ReactNode }) {
  return (
    <div>
      <p className={`font-mono text-xs uppercase tracking-widest ${tone === 'fact' ? 'text-mint' : 'text-amber'}`}>{title}</p>
      <ul className="mt-2 list-disc space-y-1.5 pl-5">{children}</ul>
    </div>
  )
}

function Description({ label, text }: { label: string; text: string | null }) {
  if (!text) return null
  return (
    <div>
      <dt className="font-mono text-xs uppercase tracking-widest text-fog">{label}</dt>
      <dd className="mt-1 whitespace-pre-wrap leading-relaxed text-slate-200">{text}</dd>
    </div>
  )
}
