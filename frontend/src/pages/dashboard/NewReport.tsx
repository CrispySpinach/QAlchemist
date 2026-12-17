import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { apiClient, ApiError } from '../../services/apiClient'
import { Button, Card, ErrorNote, Field, Input, Textarea } from '../../components/dashboard/ui'

export default function NewReport() {
  const { projectId } = useParams()
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [expected, setExpected] = useState('')
  const [actual, setActual] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [fieldErrors, setFieldErrors] = useState<{ title?: string; description?: string }>({})
  const [error, setError] = useState<unknown>(null)
  const [submitting, setSubmitting] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const next: typeof fieldErrors = {}
    if (!title.trim()) next.title = 'Title is required'
    if (!description.trim()) next.description = 'Description is required'
    setFieldErrors(next)
    if (Object.keys(next).length) return

    setSubmitting(true)
    setError(null)
    try {
      const { report } = await apiClient.createReport(projectId!, {
        title: title.trim(),
        description: description.trim(),
        expected_behavior: expected.trim() || undefined,
        actual_behavior: actual.trim() || undefined,
      })
      if (files.length) await apiClient.uploadEvidence(report.id, files)
      navigate(`/dashboard/projects/${projectId}/reports/${report.id}`)
    } catch (err) {
      setError(err instanceof ApiError ? new Error(err.code === 'VALIDATION_ERROR' ? err.message : err.message) : err)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="font-display text-3xl font-black tracking-[-0.035em] text-coal">New bug report</h1>
      <Card>
        <form onSubmit={submit} className="space-y-4">
          <Field label="Title" error={fieldErrors.title}>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="Save button crashes the page" />
          </Field>
          <Field label="Description" error={fieldErrors.description}>
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What happened, and what were you doing when it happened?" />
          </Field>
          <Field label="Expected behavior" hint="optional">
            <Textarea value={expected} onChange={(e) => setExpected(e.target.value)} className="min-h-16" />
          </Field>
          <Field label="Actual behavior" hint="optional">
            <Textarea value={actual} onChange={(e) => setActual(e.target.value)} className="min-h-16" />
          </Field>
          <Field label="Evidence files" hint="screenshots (png/jpeg/webp ≤10MB) and logs (text ≤2MB), max 10 files">
            <Input
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp,text/plain,application/json,text/log"
              onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
              className="py-2 font-mono text-[11px] text-label file:mr-3 file:border file:border-line file:bg-paper file:px-2 file:py-1 file:font-mono file:text-[10px] file:uppercase file:tracking-[0.08em] file:text-label"
            />
          </Field>
          <ErrorNote error={error} />
          <Button type="submit" disabled={submitting}>{submitting ? 'Saving…' : 'Create report'}</Button>
        </form>
      </Card>
    </div>
  )
}
