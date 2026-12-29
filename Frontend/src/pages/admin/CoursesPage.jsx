import { useState } from 'react'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { BookOpen, GripVertical, Loader2, Pencil, Plus, Power, RotateCcw, Save, Trash2 } from 'lucide-react'
import { Card, EmptyState, ErrorState, Spinner } from '../../components/ui/Common'
import { ActiveBadge } from '../../components/ui/Badges'
import Modal, { ConfirmDialog } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import useAsync from '../../hooks/useAsync'
import { createCourse, deleteCourse, listCoursesAdmin, reorderCourses, updateCourse } from '../../services/adminService'
import { getErrorInfo } from '../../services/api'
import { fmtDate } from '../../utils/format'

function CourseForm({ open, course, onClose, onSaved }) {
  const toast = useToast()
  const editing = Boolean(course)
  const [values, setValues] = useState({ name: '', description: '', isActive: true })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [seenKey, setSeenKey] = useState(null)

  const key = open ? (course?.id || 'new') : null
  if (key !== seenKey) {
    setSeenKey(key)
    if (open) {
      setValues(course ? { name: course.name, description: course.description, isActive: course.isActive } : { name: '', description: '', isActive: true })
      setErrors({})
    }
  }

  const set = (e) => {
    const { name, value, type, checked } = e.target
    setValues((v) => ({ ...v, [name]: type === 'checkbox' ? checked : value }))
    setErrors((er) => ({ ...er, [name]: '' }))
  }

  const submit = async (e) => {
    e.preventDefault()
    if (saving) return
    if (!values.name.trim()) return setErrors({ name: 'Course name is required' })
    setSaving(true)
    try {
      const body = { name: values.name.trim(), description: values.description.trim() }
      if (editing) {
        await updateCourse(course.id, { ...body, isActive: values.isActive })
        toast.success('Course updated')
      } else {
        await createCourse(body)
        toast.success('Course created')
      }
      onSaved()
      onClose()
    } catch (err) {
      const info = getErrorInfo(err)
      setErrors(info.errors)
      if (!Object.keys(info.errors).length) toast.error(info.message)
    } finally {
      setSaving(false)
    }
    return undefined
  }

  return (
    <Modal
      open={open}
      title={editing ? 'Edit course' : 'Create course'}
      onClose={saving ? () => {} : onClose}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" form="course-form" className="btn-primary" disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} {editing ? 'Save changes' : 'Save course'}
          </button>
        </>
      }
    >
      <form id="course-form" onSubmit={submit} noValidate className="space-y-4">
        <div>
          <label htmlFor="c-name" className="mb-1 block text-sm font-medium text-slate-700">Course name</label>
          <input id="c-name" name="name" value={values.name} onChange={set} maxLength={120} className="field" />
          {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name}</p>}
        </div>
        <div>
          <label htmlFor="c-desc" className="mb-1 block text-sm font-medium text-slate-700">Description <span className="text-xs font-normal text-slate-400">(optional)</span></label>
          <textarea id="c-desc" name="description" rows={3} maxLength={500} value={values.description} onChange={set} className="field" />
          {errors.description && <p className="mt-1 text-xs text-red-600">{errors.description}</p>}
        </div>
        {editing && (
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <input type="checkbox" name="isActive" checked={values.isActive} onChange={set} /> Active (shown in the public enquiry form)
          </label>
        )}
      </form>
    </Modal>
  )
}

function SortableCourseCard({ course, index, onEdit, onToggle, onDelete }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: course.id })
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`rounded-xl border bg-white p-4 shadow-xs transition-shadow ${
        isDragging ? 'z-20 border-brand-400 shadow-lg ring-2 ring-brand-500/20' : 'border-slate-200/80'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2.5">
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`Drag to reorder ${course.name}`}
            className="mt-0.5 inline-flex h-9 w-9 shrink-0 touch-none cursor-grab items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100 active:cursor-grabbing"
          >
            <GripVertical className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded bg-slate-100 px-1.5 text-[11px] font-bold text-slate-600">
                #{index + 1}
              </span>
              <h3 className="min-w-0 break-words text-base font-bold text-slate-900">{course.name}</h3>
            </div>
            <p className="mt-1.5 break-words text-xs text-slate-600">
              {course.description || <span className="italic text-slate-400">No description provided</span>}
            </p>
            <p className="mt-2 text-[11px] text-slate-400">
              Created: <span className="font-medium text-slate-600">{fmtDate(course.createdAt)}</span>
            </p>
          </div>
        </div>
        <ActiveBadge active={course.isActive} />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        <button
          type="button"
          onClick={() => onEdit(course)}
          className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Pencil className="h-3.5 w-3.5" /> Edit
        </button>
        <button
          type="button"
          onClick={() => onToggle(course)}
          className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold ${
            course.isActive
              ? 'border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100'
              : 'border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100'
          }`}
        >
          <Power className="h-3.5 w-3.5" /> {course.isActive ? 'Deactivate' : 'Activate'}
        </button>
        <button
          type="button"
          onClick={() => onDelete(course)}
          aria-label={`Delete ${course.name}`}
          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50/60 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-100"
        >
          <Trash2 className="h-3.5 w-3.5" /> Delete
        </button>
      </div>
    </div>
  )
}

function SortableCourseRow({ course, index, onEdit, onToggle, onDelete }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: course.id })
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  return (
    <tr
      ref={setNodeRef}
      style={style}
      className={isDragging ? 'relative z-20 bg-brand-50/80 shadow-md' : 'hover:bg-slate-50/60'}
    >
      <td className="td w-24 whitespace-nowrap">
        <div className="flex items-center gap-2">
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`Drag to reorder ${course.name}`}
            title="Drag to reorder"
            className="inline-flex h-8 w-8 touch-none cursor-grab items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600 active:cursor-grabbing"
          >
            <GripVertical className="h-4 w-4" />
          </button>
          <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded bg-slate-100 px-1.5 text-xs font-semibold text-slate-600">
            {index + 1}
          </span>
        </div>
      </td>
      <td className="td font-medium text-slate-900">{course.name}</td>
      <td className="td max-w-xs truncate" title={course.description}>{course.description || '—'}</td>
      <td className="td">
        <button type="button" onClick={() => onToggle(course)} title="Click to toggle">
          <ActiveBadge active={course.isActive} />
        </button>
      </td>
      <td className="td whitespace-nowrap">{fmtDate(course.createdAt)}</td>
      <td className="td">
        <div className="flex justify-end gap-1">
          <button
            type="button"
            onClick={() => onEdit(course)}
            aria-label={`Edit ${course.name}`}
            className="rounded p-2 text-slate-500 hover:bg-slate-100"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onToggle(course)}
            aria-label={course.isActive ? `Deactivate ${course.name}` : `Activate ${course.name}`}
            title={course.isActive ? 'Deactivate' : 'Activate'}
            className="rounded p-2 text-slate-500 hover:bg-slate-100"
          >
            <Power className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(course)}
            aria-label={`Delete ${course.name}`}
            className="rounded p-2 text-red-500 hover:bg-red-50"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </td>
    </tr>
  )
}

export default function CoursesPage() {
  const toast = useToast()
  const { data, loading, error, reload } = useAsync(() => listCoursesAdmin(), [])
  const [draftCourses, setDraftCourses] = useState(null)
  const [savingOrder, setSavingOrder] = useState(false)
  const [formFor, setFormFor] = useState(undefined)
  const [toDelete, setToDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const serverCourses = data?.courses || []
  const courses = draftCourses ?? serverCourses
  const hasUnsavedOrder = draftCourses !== null

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const handleDragEnd = (event) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = courses.findIndex((c) => c.id === active.id)
    const newIndex = courses.findIndex((c) => c.id === over.id)
    if (oldIndex < 0 || newIndex < 0) return
    setDraftCourses(arrayMove(courses, oldIndex, newIndex))
  }

  const saveOrder = async () => {
    if (savingOrder || !hasUnsavedOrder) return
    setSavingOrder(true)
    try {
      await reorderCourses(courses.map((c) => c.id))
      toast.success('Course order saved')
      setDraftCourses(null)
      reload()
    } catch (err) {
      toast.error(getErrorInfo(err).message)
    } finally {
      setSavingOrder(false)
    }
  }

  const discardOrder = () => setDraftCourses(null)

  const confirmDelete = async () => {
    setDeleting(true)
    try {
      await deleteCourse(toDelete.id)
      toast.success('Course deleted')
      setToDelete(null)
      setDraftCourses(null)
      reload()
    } catch (err) {
      toast.error(getErrorInfo(err).message)
    } finally {
      setDeleting(false)
    }
  }

  const toggle = async (c) => {
    try {
      const res = await updateCourse(c.id, { isActive: !c.isActive })
      toast.success(c.isActive ? 'Course deactivated' : 'Course activated')
      if (hasUnsavedOrder && res?.course) {
        setDraftCourses((prev) => prev?.map((item) => (item.id === c.id ? res.course : item)) ?? null)
      }
      reload()
    } catch (err) {
      toast.error(getErrorInfo(err).message)
    }
  }

  const handleSaved = () => {
    setDraftCourses(null)
    reload()
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900 sm:text-xl">Course Management</h2>
          <p className="text-sm text-slate-500">
            Drag courses using the handle to set their display order on the public selection page.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          {hasUnsavedOrder && (
            <>
              <button
                type="button"
                className="btn-secondary w-full sm:w-auto"
                onClick={discardOrder}
                disabled={savingOrder}
              >
                <RotateCcw className="h-4 w-4" /> Discard
              </button>
              <button
                type="button"
                className="btn-primary w-full bg-emerald-600 hover:bg-emerald-700 sm:w-auto"
                onClick={saveOrder}
                disabled={savingOrder}
              >
                {savingOrder ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {savingOrder ? 'Saving…' : 'Save Order'}
              </button>
            </>
          )}
          <button className="btn-primary w-full sm:w-auto" onClick={() => setFormFor(null)}>
            <Plus className="h-4 w-4" /> Create course
          </button>
        </div>
      </div>

      {hasUnsavedOrder && (
        <div
          role="status"
          className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between"
        >
          <span className="font-medium">
            Unsaved order changes. Click <strong>Save Order</strong> to publish this arrangement to the public page.
          </span>
          <span className="text-xs font-semibold uppercase tracking-wide text-amber-700">Unsaved</span>
        </div>
      )}

      {loading && !data ? (
        <Card><Spinner /></Card>
      ) : error ? (
        <Card><ErrorState message={error} onRetry={reload} /></Card>
      ) : !courses.length ? (
        <Card>
          <EmptyState
            icon={BookOpen}
            title="No courses yet"
            message="Add a course so students can pick it on the enquiry form."
            action={<button className="btn-primary" onClick={() => setFormFor(null)}><Plus className="h-4 w-4" /> Create course</button>}
          />
        </Card>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={courses.map((c) => c.id)} strategy={verticalListSortingStrategy}>
            {/* Mobile Card Layout (< 768px) */}
            <div className="space-y-3 md:hidden">
              {courses.map((c, idx) => (
                <SortableCourseCard
                  key={c.id}
                  course={c}
                  index={idx}
                  onEdit={setFormFor}
                  onToggle={toggle}
                  onDelete={setToDelete}
                />
              ))}
            </div>

            {/* Tablet / Desktop Table (>= 768px) */}
            <Card padded={false} className="hidden md:block">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[740px]">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="th">Order</th>
                      <th className="th">Course name</th>
                      <th className="th">Description</th>
                      <th className="th">Status</th>
                      <th className="th">Created</th>
                      <th className="th text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {courses.map((c, idx) => (
                      <SortableCourseRow
                        key={c.id}
                        course={c}
                        index={idx}
                        onEdit={setFormFor}
                        onToggle={toggle}
                        onDelete={setToDelete}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </SortableContext>
        </DndContext>
      )}

      <CourseForm open={formFor !== undefined} course={formFor || null} onClose={() => setFormFor(undefined)} onSaved={handleSaved} />
      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Delete course"
        message={toDelete ? `Delete "${toDelete.name}"? It will disappear from the enquiry form. Existing enquiries keep their course name.` : ''}
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </div>
  )
}
