import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  UploadCloud,
  X,
  ZoomIn,
} from 'lucide-react';
import { WorkPhotoItem } from '../types';
import {
  deleteWorkPhotoFromDrive,
  fetchWorkPhotosFromDrive,
  getCachedWorkPhotos,
  uploadWorkPhotoToDrive,
  WORK_PHOTOS_DRIVE_FOLDER_URL,
} from '../services/googleSheetsService';
import { getCurrentDateISO } from '../utils/formatters';
import { ConfirmDialog } from './ConfirmDialog';
import { Badge, Button, Card, DateField, InputField, SelectField, toast } from './ui/DesignSystem';

interface WorkPhotosViewProps {
  onBackToDashboard: () => void;
  onGoToSetup: () => void;
}

const GROUP_OPTIONS = [
  { value: 'ช่างวันจันทร์', label: 'ช่างวันจันทร์ (กลุ่ม 1)' },
  { value: 'ช่างวันอังคาร', label: 'ช่างวันอังคาร (กลุ่ม 2)' },
  { value: 'ช่างวันศุกร์', label: 'ช่างวันศุกร์ (กลุ่ม 3)' },
  { value: 'งานซ่อมทั่วไป', label: 'งานซ่อม / บริการ IT Support ทั่วไป' },
];

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatUploadedDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }) + ' น.';
}

export const WorkPhotosView: React.FC<WorkPhotosViewProps> = ({
  onBackToDashboard,
  onGoToSetup,
}) => {
  const [photos, setPhotos] = useState<WorkPhotoItem[]>(() => getCachedWorkPhotos());
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [photoDate, setPhotoDate] = useState<string>(() => getCurrentDateISO());
  const [groupLabel, setGroupLabel] = useState<string>('ช่างวันจันทร์');
  const [description, setDescription] = useState<string>('');
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [uploadingStatus, setUploadingStatus] = useState<{
    current: number;
    total: number;
  } | null>(null);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeGroupFilter, setActiveGroupFilter] = useState<string>('all');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [lightboxPhoto, setLightboxPhoto] = useState<WorkPhotoItem | null>(null);
  const [photoToDelete, setPhotoToDelete] = useState<WorkPhotoItem | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const PHOTOS_PER_PAGE = 12;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const gallerySectionRef = useRef<HTMLDivElement | null>(null);

  const loadPhotos = useCallback(async (showToast = false) => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await fetchWorkPhotosFromDrive();
      setPhotos(res.photos);
      if (!res.success && res.error) {
        setLoadError(res.error);
      } else if (showToast) {
        toast.success(`โหลดภาพการทำงานล่าสุดแล้ว (${res.photos.length} ภาพ)`);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPhotos(false);
  }, [loadPhotos]);

  useEffect(() => {
    if (!lightboxPhoto) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxPhoto(null);
    };
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [lightboxPhoto]);

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;

    const imageFiles = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) {
      toast.error('กรุณาเลือกไฟล์รูปภาพเท่านั้น (JPG, PNG, WEBP)');
      return;
    }

    setUploadingStatus({ current: 0, total: imageFiles.length });
    let successCount = 0;
    let lastError = '';

    for (let i = 0; i < imageFiles.length; i++) {
      setUploadingStatus({ current: i + 1, total: imageFiles.length });
      const res = await uploadWorkPhotoToDrive({
        file: imageFiles[i],
        date: photoDate,
        groupLabel,
        description,
      });
      if (res.success && res.file) {
        successCount++;
        setPhotos((prev) => [res.file!, ...prev.filter((p) => p.id !== res.file!.id)]);
      } else if (res.error) {
        lastError = res.error;
      }
    }

    setUploadingStatus(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }

    if (successCount > 0) {
      setDescription('');
      setLoadError(null);
      toast.success(`บันทึกภาพการทำงานลง Google Drive สำเร็จ ${successCount} ภาพ`, {
        title: 'อัปโหลดภาพเรียบร้อย',
      });
    }
    if (lastError) {
      setLoadError(lastError);
      toast.error(lastError);
    }
  };

  const handleConfirmDelete = async () => {
    if (!photoToDelete) return;
    setIsDeleting(true);
    try {
      const res = await deleteWorkPhotoFromDrive(photoToDelete.id);
      if (res.success) {
        setPhotos((prev) => prev.filter((p) => p.id !== photoToDelete.id));
        if (lightboxPhoto?.id === photoToDelete.id) {
          setLightboxPhoto(null);
        }
        toast.success('ย้ายภาพไปยังถังขยะใน Google Drive เรียบร้อยแล้ว');
      } else {
        toast.error(res.error || 'ไม่สามารถลบภาพได้');
      }
    } finally {
      setIsDeleting(false);
      setPhotoToDelete(null);
    }
  };

  const filteredPhotos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return photos.filter((p) => {
      if (activeGroupFilter !== 'all' && !p.name.includes(activeGroupFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        formatUploadedDate(p.uploadedAt).toLowerCase().includes(q)
      );
    });
  }, [photos, searchQuery, activeGroupFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredPhotos.length / PHOTOS_PER_PAGE));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, activeGroupFilter]);

  const paginatedPhotos = useMemo(() => {
    const startIdx = (safeCurrentPage - 1) * PHOTOS_PER_PAGE;
    return filteredPhotos.slice(startIdx, startIdx + PHOTOS_PER_PAGE);
  }, [filteredPhotos, safeCurrentPage]);

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    setCurrentPage(clamped);
    gallerySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="w-full space-y-6 sm:space-y-8 animate-fadeIn">
      {/* แถบนำทางด้านบน */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToDashboard}
          className="min-h-[40px] px-2.5 py-1.5 -ml-2.5 rounded-xl inline-flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>กลับหน้าหลัก</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="blue" icon={<Camera className="w-3.5 h-3.5" />}>
            Google Drive อัตโนมัติ
          </Badge>
          <a
            href={WORK_PHOTOS_DRIVE_FOLDER_URL}
            target="_blank"
            rel="noreferrer"
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 transition"
          >
            <FolderOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>เปิดโฟลเดอร์ Google Drive</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </div>

      {/* ส่วนหัวหน้าคลังภาพการทำงาน */}
      <Card className="p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-3xl">
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
              คลังภาพถ่ายประกอบการทำงาน
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              อัปโหลดภาพบรรยากาศการทำงาน การซ่อมคอมพิวเตอร์ หรือหลักฐานการปฏิบัติงานของทีมช่าง
              ระบบจะย่อขนาดภาพให้เหมาะสมและจัดเก็บเข้าสู่โฟลเดอร์ Google Drive โดยอัตโนมัติ
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={() => loadPhotos(true)}
              disabled={isLoading}
              icon={<RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />}
            >
              รีเฟรชรายการภาพ
            </Button>
          </div>
        </div>
      </Card>

      {/* โซนอัปโหลดภาพการทำงานใหม่ */}
      <Card className="p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-2.5">
          <UploadCloud className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              อัปโหลดภาพการทำงานเข้า Google Drive
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              ระบุรายละเอียดด้านล่างเพื่อให้ระบบตั้งชื่อไฟล์เป็นระเบียบ แล้วเลือกหรือลากภาพมาวางได้หลายภาพพร้อมกัน
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <DateField
            label="วันที่ปฏิบัติงาน"
            value={photoDate}
            onChange={setPhotoDate}
            onSetCurrentDate={() => setPhotoDate(getCurrentDateISO())}
          />

          <SelectField
            label="กลุ่มช่าง / หมวดหมู่งาน"
            value={groupLabel}
            onChange={(e) => setGroupLabel(e.target.value)}
            options={GROUP_OPTIONS}
          />

          <InputField
            label="คำอธิบายงานสั้น ๆ"
            optionalText="ถ้ามี"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="เช่น ลงโปรแกรมห้อง 3, ซ่อมเครื่อง PC..."
          />
        </div>

        {/* Dropzone สำหรับเลือกไฟล์หรือถ่ายภาพ */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            void handleFilesSelected(e.dataTransfer.files);
          }}
          onClick={() => !uploadingStatus && fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !uploadingStatus) {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`relative rounded-2xl border-2 border-dashed p-8 sm:p-10 text-center cursor-pointer transition-all ${
            isDragging
              ? 'border-blue-500 bg-blue-50/80 dark:bg-blue-950/40 scale-[1.01]'
              : 'border-slate-300 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-600 bg-slate-50/60 dark:bg-slate-900/50'
          } ${uploadingStatus ? 'pointer-events-none opacity-80' : ''}`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            onChange={(e) => void handleFilesSelected(e.target.files)}
          />

          {uploadingStatus ? (
            <div className="flex flex-col items-center justify-center gap-3 py-2">
              <Loader2 className="w-10 h-10 text-blue-600 dark:text-blue-400 animate-spin" />
              <div className="space-y-1">
                <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  กำลังอัปโหลดภาพที่ {uploadingStatus.current} จาก {uploadingStatus.total} ไปยัง Google Drive...
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  ระบบกำลังย่อขนาดภาพและส่งขึ้นโฟลเดอร์ปลายทาง กรุณารอสักครู่
                </p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-3">
              <div className="w-14 h-14 rounded-2xl bg-blue-100 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <Camera className="w-7 h-7" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  คลิกเพื่อเลือกรูปภาพ หรือลากไฟล์มาวางที่นี่
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  รองรับไฟล์ JPG, PNG, WEBP เลือกได้หลายภาพพร้อมกัน • บันทึกตรงเข้าโฟลเดอร์ Google Drive
                </p>
              </div>
            </div>
          )}
        </div>

        {/* แจ้งเตือนหากยังไม่ได้ Deploy Code.gs เวอร์ชันใหม่ */}
        {loadError && (
          <div
            role="alert"
            className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="leading-relaxed">{loadError}</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onGoToSetup}
              className="shrink-0 bg-white dark:bg-slate-900"
            >
              ไปหน้าตั้งค่าโค้ด
            </Button>
          </div>
        )}
      </Card>

      {/* แกลเลอรีภาพทั้งหมดในโฟลเดอร์ Google Drive */}
      <div ref={gallerySectionRef} className="scroll-mt-20">
      <Card className="p-5 sm:p-8 space-y-5">
        <div className="space-y-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <ImageIcon className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  ภาพการทำงานทั้งหมด ({filteredPhotos.length} ภาพ)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  แสดงหน้าละ {PHOTOS_PER_PAGE} ภาพ เรียงจากภาพล่าสุดก่อน
                </p>
              </div>
            </div>

            <div className="relative w-full sm:w-72">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาตามชื่อไฟล์ หรือวันที่..."
                className="w-full min-h-[42px] pl-10 pr-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>

          {/* ตัวกรองตามหมวดหมู่ */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {[
              { value: 'all', label: 'ทั้งหมด' },
              { value: 'ช่างวันจันทร์', label: 'ช่างวันจันทร์' },
              { value: 'ช่างวันอังคาร', label: 'ช่างวันอังคาร' },
              { value: 'ช่างวันศุกร์', label: 'ช่างวันศุกร์' },
              { value: 'งานซ่อมทั่วไป', label: 'งานซ่อมทั่วไป' },
            ].map((tab) => {
              const active = activeGroupFilter === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setActiveGroupFilter(tab.value)}
                  className={`shrink-0 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition border ${
                    active
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {isLoading && photos.length === 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-100 dark:bg-slate-800/50 animate-pulse"
              >
                <div className="aspect-[4/3] bg-slate-200 dark:bg-slate-800" />
                <div className="p-3 space-y-2">
                  <div className="h-3.5 w-3/4 rounded bg-slate-200 dark:bg-slate-700" />
                  <div className="h-3 w-1/2 rounded bg-slate-200 dark:bg-slate-700" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredPhotos.length === 0 ? (
          <div className="py-14 text-center space-y-3">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center">
              <ImageIcon className="w-7 h-7" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                {searchQuery || activeGroupFilter !== 'all'
                  ? 'ไม่พบภาพที่ตรงกับตัวกรอง'
                  : 'ยังไม่มีภาพการทำงานในโฟลเดอร์'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {searchQuery || activeGroupFilter !== 'all'
                  ? 'ลองเปลี่ยนหมวดหมู่หรือล้างคำค้นหาเพื่อดูภาพทั้งหมด'
                  : 'อัปโหลดภาพแรกด้านบน เพื่อจัดเก็บลงโฟลเดอร์ Google Drive ได้เลย'}
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
              {paginatedPhotos.map((photo) => (
                <div
                  key={photo.id}
                  className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col hover:border-blue-300 dark:hover:border-blue-700 transition shadow-xs"
                >
                  <div
                    className="relative aspect-[4/3] bg-slate-100 dark:bg-slate-950 overflow-hidden cursor-pointer"
                    onClick={() => setLightboxPhoto(photo)}
                  >
                    <img
                      src={photo.thumbnailUrl || photo.viewUrl || photo.url}
                      alt={photo.name}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/30 transition-colors flex items-center justify-center">
                      <span className="opacity-0 group-hover:opacity-100 transition-opacity px-2.5 py-1.5 rounded-xl bg-white/95 dark:bg-slate-900/95 text-slate-900 dark:text-white text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1 shadow-md">
                        <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>ดูขยาย</span>
                      </span>
                    </div>
                  </div>

                  <div className="p-2.5 sm:p-3.5 flex-1 flex flex-col justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <p
                        className="text-[11px] sm:text-xs font-bold text-slate-900 dark:text-white truncate"
                        title={photo.name}
                      >
                        {photo.name}
                      </p>
                      <div className="flex items-center justify-between text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="truncate">{formatUploadedDate(photo.uploadedAt)}</span>
                        {photo.size ? (
                          <span className="hidden sm:inline shrink-0 font-mono ml-2">
                            {formatFileSize(photo.size)}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1.5">
                      <a
                        href={photo.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline truncate"
                      >
                        <span>เปิดใน Drive</span>
                        <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        onClick={() => setPhotoToDelete(photo)}
                        title="ลบภาพนี้"
                        aria-label={`ลบภาพ ${photo.name}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* แถบเปลี่ยนหน้า (Pagination) ป้องกันการเลื่อนยาวเมื่อมีภาพจำนวนมาก */}
            {totalPages > 1 && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums-thai">
                  แสดงภาพที่ {(safeCurrentPage - 1) * PHOTOS_PER_PAGE + 1}–
                  {Math.min(safeCurrentPage * PHOTOS_PER_PAGE, filteredPhotos.length)} จากทั้งหมด{' '}
                  {filteredPhotos.length} ภาพ (หน้า {safeCurrentPage}/{totalPages})
                </p>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safeCurrentPage <= 1}
                    onClick={() => handlePageChange(safeCurrentPage - 1)}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none inline-flex items-center gap-1 transition"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                    <span>ก่อนหน้า</span>
                  </button>

                  <div className="flex items-center gap-1">
                    {Array.from({ length: totalPages }, (_, i) => i + 1)
                      .filter(
                        (page) =>
                          page === 1 ||
                          page === totalPages ||
                          Math.abs(page - safeCurrentPage) <= 1
                      )
                      .map((page, idx, arr) => {
                        const prevPage = arr[idx - 1];
                        const showEllipsis = prevPage && page - prevPage > 1;
                        return (
                          <React.Fragment key={page}>
                            {showEllipsis && (
                              <span className="px-1.5 text-xs text-slate-400">...</span>
                            )}
                            <button
                              type="button"
                              onClick={() => handlePageChange(page)}
                              className={`min-w-[38px] min-h-[38px] rounded-xl text-xs font-bold tabular-nums-thai transition border ${
                                page === safeCurrentPage
                                  ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                              }`}
                            >
                              {page}
                            </button>
                          </React.Fragment>
                        );
                      })}
                  </div>

                  <button
                    type="button"
                    disabled={safeCurrentPage >= totalPages}
                    onClick={() => handlePageChange(safeCurrentPage + 1)}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none inline-flex items-center gap-1 transition"
                  >
                    <span>ถัดไป</span>
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>
      </div>

      {/* Lightbox แสดงภาพขนาดเต็ม (ใช้ Portal ล็อกกลางหน้าจอ เบลอทับเต็มจอ 100% รองรับทั้งโหมดสว่างและโหมดมืด) */}
      {lightboxPhoto &&
        createPortal(
          <div
            className="fixed inset-0 z-[200] w-screen h-[100dvh] bg-slate-950/60 dark:bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-hidden overscroll-none touch-none"
            role="dialog"
            aria-modal="true"
            onClick={() => setLightboxPhoto(null)}
          >
            <div
              className="relative w-full max-w-3xl max-h-[92dvh] bg-white dark:bg-slate-900 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700/80 shadow-2xl flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                    {lightboxPhoto.name}
                  </p>
                  <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                    อัปโหลดเมื่อ {formatUploadedDate(lightboxPhoto.uploadedAt)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  <a
                    href={lightboxPhoto.url}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/80 border border-blue-200 dark:border-blue-800/70 text-blue-700 dark:text-blue-300 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-blue-100 dark:hover:bg-blue-900/80 transition"
                  >
                    <span>เปิดต้นฉบับ</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    onClick={() => setLightboxPhoto(null)}
                    aria-label="ปิดหน้าต่างดูภาพ"
                    className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                  >
                    <X className="w-5 h-5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="bg-slate-100 dark:bg-slate-950 flex items-center justify-center overflow-hidden flex-1 min-h-0">
                <img
                  src={lightboxPhoto.thumbnailUrl || lightboxPhoto.viewUrl || lightboxPhoto.url}
                  alt={lightboxPhoto.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full max-h-[72dvh] object-contain block select-none"
                />
              </div>

              <div className="px-4 py-3 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400 shrink-0">
                <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium truncate">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">จัดเก็บใน Google Drive แล้ว</span>
                </span>
                <button
                  type="button"
                  onClick={() => setPhotoToDelete(lightboxPhoto)}
                  className="text-red-600 dark:text-red-400 font-semibold hover:text-red-700 dark:hover:text-red-300 inline-flex items-center gap-1 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>ลบภาพนี้</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* กล่องยืนยันการลบภาพ */}
      <ConfirmDialog
        isOpen={Boolean(photoToDelete)}
        onCancel={() => setPhotoToDelete(null)}
        onConfirm={handleConfirmDelete}
        title="ยืนยันการลบภาพการทำงาน"
        description={`คุณต้องการย้ายภาพ "${photoToDelete?.name || ''}" ไปยังถังขยะใน Google Drive ใช่หรือไม่?`}
        confirmLabel="ยืนยันการลบภาพ"
        cancelLabel="ยกเลิก"
        variant="danger"
        isLoading={isDeleting}
      />
    </div>
  );
};
