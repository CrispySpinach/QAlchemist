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
          <Link
            to={`/dashboard/projects/${projectId}`}
            className="landing-focus font-mono text-[11px] uppercase tracking-[0.12em] text-label transition-colors duration-150 hover-ink"
          >
            ← Back to reports
          </Link>
          <h1 className="mt-2 truncate font-display text-3xl font-black tracking-[-0.035em] text-coal">{report.title}</h1>
          <div className="mt-3 flex flex-wrap gap-2">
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
        <div role="alert" className="border border-coral/60 bg-coral/10 px-4 py-3 text-sm text-coal">
          <p className="font-semibold">Quota exceeded</p>
          <p className="mt-1 leading-relaxed text-body">
            Your {quotaExceeded.plan ?? 'current'} plan quota is used up for this period.
            {quotaExceeded.reset_at && ` It resets on ${new Date(quotaExceeded.reset_at).toISOString().slice(0, 10)} (UTC).`} Upgrade to Premium for a higher limit.
          </p>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="font-display text-lg font-bold tracking-[-0.01em] text-coal">Original input</h2>
          <dl className="mt-3 space-y-3 text-sm">
            <Description label="Description" text={report.description} />
            <Description label="Expected behavior" text={report.expected_behavior} />
            <Description label="Actual behavior" text={report.actual_behavior} />
          </dl>
          <p className="mt-4 font-mono text-[11px] text-label">Created {new Date(report.created_at).toISOString().replace('T', ' ').slice(0, 16)} UTC</p>
        </Card>

        <Card>
          <h2 className="font-display text-lg font-bold tracking-[-0.01em] text-coal">Evidence</h2>
          {evidence.length === 0 ? (
            <p className="mt-3 text-sm text-body">No evidence files attached.</p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm">
              {evidence.map((file) => (
                <li key={file.id} className="flex items-center justify-between gap-2 border border-line px-3 py-2">
                  <span className="truncate text-coal">{file.file_name}</span>
                  <span className="font-mono text-[11px] text-label">{file.mime_type} · {(file.file_size / 1024).toFixed(0)} KB</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold tracking-[-0.01em] text-coal">AI analysis</h2>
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
          <p className="mt-3 text-sm text-body">No analysis yet. Run one to get a structured report from your evidence.</p>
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
    <div className="border border-line bg-paper p-4">
      <div className="flex items-center justify-between gap-2">
        <Badge label={analysis.status} kind="status" />
        <p className="font-mono text-[11px] text-label">
          {analysis.completed_at ? new Date(analysis.completed_at).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : analysis.started_at.slice(0, 16).replace('T', ' ')}
        </p>
      </div>

      {analysis.status === 'processing' && <p className="mt-3 text-sm text-body">Analyzing evidence… this usually takes a few seconds.</p>}
      {analysis.status === 'failed' && (
        <p className="mt-3 text-sm text-red-800">
          Analysis failed{analysis.error_message ? ` (${analysis.error_message})` : ''}. Failed analyses do not consume quota — you can retry.
        </p>
      )}

      {analysis.status === 'completed' && analysis.result && (
        <div className="mt-4 space-y-4 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Badge label={analysis.result.severity} kind="severity" />
            <Badge label={analysis.result.category} kind="neutral" />
          </div>
          <p className="leading-relaxed text-body">{analysis.result.summary}</p>

          {analysis.result.observations.length > 0 && (
            <Section title="Observed facts" tone="fact">
              {analysis.result.observations.map((o, i) => (
                <li key={i} className="text-body">{o.description} <span className="font-mono text-[11px] text-label">from {o.source}</span></li>
              ))}
            </Section>
          )}
          {analysis.result.probable_causes.length > 0 && (
            <Section title="Probable causes — hypotheses, not confirmed root causes" tone="hypothesis">
              {analysis.result.probable_causes.map((c, i) => (
                <li key={i} className="text-body">
                  {c.hypothesis} <Badge label={`${c.confidence} confidence`} kind="neutral" />
                  {c.supporting_evidence.length > 0 && (
                    <span className="block text-xs text-label">Evidence: {c.supporting_evidence.join('; ')}</span>
                  )}
                </li>
              ))}
            </Section>
          )}
          {analysis.result.reproduction_steps.length > 0 && (
            <Section title="Reproduction steps" tone="fact">
              {analysis.result.reproduction_steps.map((s, i) => <li key={i} className="text-body">{i + 1}. {s}</li>)}
            </Section>
          )}
          {analysis.result.recommended_actions.length > 0 && (
            <Section title="Recommended actions" tone="fact">
              {analysis.result.recommended_actions.map((s, i) => <li key={i} className="text-body">{s}</li>)}
            </Section>
          )}
          {analysis.result.missing_information.length > 0 && (
            <Section title="Missing information" tone="hypothesis">
              {analysis.result.missing_information.map((s, i) => <li key={i} className="text-label">{s}</li>)}
            </Section>
          )}
          {analysis.result.limitations.length > 0 && (
            <Section title="Limitations" tone="hypothesis">
              {analysis.result.limitations.map((s, i) => <li key={i} className="text-label">{s}</li>)}
            </Section>
          )}
        </div>
      )}
    </div>
  )
}

function Section({ title, tone, children }: { title: string; tone: 'fact' | 'hypothesis'; children: React.ReactNode }) {
  return (
    <div className="border-t border-line pt-3">
      <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-label">
        <span aria-hidden className={`size-1.5 shrink-0 ${tone === 'fact' ? 'bg-coal' : 'bg-coral'}`} />
        {title}
      </p>
      <ul className="mt-2 list-disc space-y-1.5 pl-5">{children}</ul>
    </div>
  )
}

function Description({ label, text }: { label: string; text: string | null }) {
  if (!text) return null
  return (
    <div>
      <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-label">{label}</dt>
      <dd className="mt-1 whitespace-pre-wrap leading-relaxed text-body">{text}</dd>
    </div>
  )
}
