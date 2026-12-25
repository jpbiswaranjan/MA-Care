import React, { useState } from 'react';
import { Image as ImageIcon, Plus, Trash2, Upload } from 'lucide-react';
import { GalleryCategory, GalleryItem } from '../../types/clinic';
import { ConfirmModal } from './ConfirmModal';

interface AdminGalleryTabProps {
  items: GalleryItem[];
  onSaveItem: (item: {
    id?: string;
    title: string;
    category: Exclude<GalleryCategory, GalleryCategory.ALL>;
    caption: string;
    imageUrl: string;
    isRealPhoto: boolean;
    active: boolean;
    sortOrder: number;
  }) => Promise<void>;
  onDeleteItem: (id: string, title: string) => Promise<void>;
}

const PHOTO_CATEGORIES: Array<Exclude<GalleryCategory, GalleryCategory.ALL>> = [
  GalleryCategory.EXTERIOR,
  GalleryCategory.RECEPTION,
  GalleryCategory.WAITING,
  GalleryCategory.CONSULTATION,
  GalleryCategory.DOCTOR_CABIN,
  GalleryCategory.TREATMENT,
  GalleryCategory.LABORATORY,
];

async function compressImageToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const maxWidth = 1000;
  const scale = bitmap.width > maxWidth ? maxWidth / bitmap.width : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize image compressor.');
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

  for (const quality of [0.78, 0.62, 0.48]) {
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length <= 340000) return dataUrl;
  }
  throw new Error('Image is still too large after compression. Try a smaller photo.');
}

export const AdminGalleryTab: React.FC<AdminGalleryTabProps> = ({
  items,
  onSaveItem,
  onDeleteItem,
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<Exclude<GalleryCategory, GalleryCategory.ALL>>(
    GalleryCategory.EXTERIOR,
  );
  const [caption, setCaption] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [isRealPhoto, setIsRealPhoto] = useState(true);
  const [sortOrder, setSortOrder] = useState(items.length + 1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GalleryItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (!file.type.startsWith('image/')) {
      setError('Select a JPEG, PNG, or WebP image file.');
      return;
    }
    try {
      const compressed = await compressImageToDataUrl(file);
      setImageUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to compress image.');
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim() || !imageUrl.trim()) {
      setError('Provide both a title and an image URL or uploaded photo.');
      return;
    }
    setSaving(true);
    try {
      await onSaveItem({
        title: title.trim(),
        category,
        caption: caption.trim(),
        imageUrl: imageUrl.trim(),
        isRealPhoto,
        active: true,
        sortOrder: Number(sortOrder) || 0,
      });
      setTitle('');
      setCaption('');
      setImageUrl('');
      setSortOrder(items.length + 2);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save gallery photo.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await onDeleteItem(deleteTarget.id, deleteTarget.title);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleAdd} className="card-soft-depth rounded-2xl bg-white p-5 sm:p-6">
        <h3 className="font-display text-lg font-semibold text-[var(--color-ink)]">
          Manage MA Care Polyclinic Photos
        </h3>
        <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
          Upload or replace clinic photographs anytime — compressed automatically and displayed live in the public MA Care Polyclinic Gallery.
        </p>

        {error && (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            {error}
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold">Photo Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ma Care Main Entrance"
              className="min-h-[40px] w-full rounded-xl border border-[var(--color-border-hairline)] px-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Category</label>
            <select
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as Exclude<GalleryCategory, GalleryCategory.ALL>)
              }
              className="min-h-[40px] w-full rounded-xl border border-[var(--color-border-hairline)] bg-white px-3 text-sm"
            >
              {PHOTO_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Display Order</label>
            <input
              type="number"
              value={sortOrder}
              onChange={(e) => setSortOrder(Number(e.target.value) || 0)}
              className="min-h-[40px] w-full rounded-xl border border-[var(--color-border-hairline)] px-3 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold">
              HTTPS Image URL or Upload File *
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={imageUrl.startsWith('data:') ? '(Compressed image ready)' : imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://example.com/clinic-front.jpg"
                className="min-h-[40px] flex-1 min-w-[200px] rounded-xl border border-[var(--color-border-hairline)] px-3 text-xs"
              />
              <label className="btn-tactile-secondary inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-semibold">
                <Upload className="h-3.5 w-3.5" />
                Upload File
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={handleFileChange}
                />
              </label>
            </div>
          </div>
          <div className="flex items-end pb-2">
            <label className="inline-flex items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={isRealPhoto}
                onChange={(e) => setIsRealPhoto(e.target.checked)}
                className="h-4 w-4 rounded accent-[var(--color-teal-primary)]"
              />
              Real Clinic Photograph
            </label>
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="mb-1 block text-xs font-semibold">Caption</label>
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Short description shown on the public gallery card"
              className="min-h-[40px] w-full rounded-xl border border-[var(--color-border-hairline)] px-3 text-sm"
            />
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="btn-tactile-primary inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-5 text-xs font-semibold sm:text-sm disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            {saving ? 'Saving Photo…' : 'Add to Gallery'}
          </button>
        </div>
      </form>

      {/* Existing Photos */}
      {items.length === 0 ? (
        <div className="card-soft-depth rounded-2xl bg-white px-6 py-10 text-center">
          <ImageIcon className="mx-auto h-8 w-8 text-[var(--color-ink-muted)]/60" />
          <p className="mt-2 text-sm font-medium text-[var(--color-ink)]">
            No custom gallery photos uploaded yet
          </p>
          <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
            The public website displays default preview photos until you add real photos above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="card-soft-depth overflow-hidden rounded-2xl bg-white"
            >
              <div className="aspect-[16/10] w-full overflow-hidden bg-[var(--color-surface-muted)]">
                <img
                  src={item.imageUrl}
                  alt={item.title}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-[var(--color-teal-primary)]">
                      {item.category} · Order {item.sortOrder ?? 0}
                    </p>
                    <h4 className="truncate font-display text-sm font-semibold text-[var(--color-ink)]">
                      {item.title}
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                    aria-label={`Remove ${item.title}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-[var(--color-ink-muted)]">
                  {item.caption}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete gallery photo?"
        description={`Remove "${deleteTarget?.title || ''}" from the live Ma Care gallery?`}
        confirmLabel="Delete Photo"
        variant="danger"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
