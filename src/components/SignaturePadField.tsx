import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Eraser,
  PenTool,
  Upload,
  CheckCircle2,
  AlertCircle,
  UserCheck,
  CalendarOff,
  UserX,
  Lock,
  Maximize2,
  X,
  Check,
} from 'lucide-react';

export type MemberAttendanceStatus = 'present' | 'leave' | 'absent';

interface SignaturePadFieldProps {
  label: string;
  memberName: string;
  onMemberNameChange?: (name: string) => void;
  value: string; // Base64 PNG Data URL
  onChange: (dataUrl: string) => void;
  error?: string;
  attendanceStatus?: MemberAttendanceStatus;
  onAttendanceStatusChange?: (status: MemberAttendanceStatus) => void;
  readOnlyName?: boolean;
  hideAttendanceStatus?: boolean;
  hideMemberName?: boolean;
}

export const SignaturePadField: React.FC<SignaturePadFieldProps> = ({
  label,
  memberName,
  onMemberNameChange,
  value,
  onChange,
  error,
  attendanceStatus = 'present',
  onAttendanceStatusChange,
  readOnlyName = true,
  hideAttendanceStatus = false,
  hideMemberName = false,
}) => {
  const [mode, setMode] = useState<'draw' | 'upload'>('draw');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const modalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [isFullscreenPadOpen, setIsFullscreenPadOpen] = useState(false);
  const isDrawingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const lastEmittedValueRef = useRef<string>(value);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const memberInputId = useId();
  const errorId = useId();

  // วาดภาพลายเซ็นลงบน Canvas เมื่อค่า value จากภายนอกเปลี่ยน หรือสลับกลับมาโหมดวาด
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!value) {
      lastEmittedValueRef.current = '';
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    // ข้ามการวาดซ้ำหาก value ล่าสุดเพิ่งถูกสร้างจาก canvas ตัวนี้เอง (ป้องกันภาพกระพริบ)
    if (lastEmittedValueRef.current === value && mode === 'draw') {
      return;
    }

    if (mode === 'draw') {
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      };
      img.src = value;
      lastEmittedValueRef.current = value;
    }
  }, [value, mode]);

  // ล็อคทัชสกรีนแบบ Non-Passive บน Canvas เพื่อไม่ให้หน้าเว็บเลื่อนขยับหรือคลุมดำขณะเซ็นชื่อ
  useEffect(() => {
    const attachNonPassiveTouchLock = (canvas: HTMLCanvasElement | null) => {
      if (!canvas) return () => {};
      const blockTouch = (e: TouchEvent) => {
        if (e.cancelable) {
          e.preventDefault();
        }
      };
      const blockSelect = (e: Event) => {
        e.preventDefault();
      };
      canvas.addEventListener('touchstart', blockTouch, { passive: false });
      canvas.addEventListener('touchmove', blockTouch, { passive: false });
      canvas.addEventListener('selectstart', blockSelect);
      return () => {
        canvas.removeEventListener('touchstart', blockTouch);
        canvas.removeEventListener('touchmove', blockTouch);
        canvas.removeEventListener('selectstart', blockSelect);
      };
    };

    const cleanupMain = attachNonPassiveTouchLock(canvasRef.current);
    const cleanupModal = attachNonPassiveTouchLock(modalCanvasRef.current);
    return () => {
      cleanupMain();
      cleanupModal();
    };
  }, [mode, attendanceStatus, isFullscreenPadOpen]);

  // ล็อคการคลุมดำและเด้งหน้าจอทั้งหน้าชั่วคราวเฉพาะช่วงที่กำลังลากเส้นเซ็น
  useEffect(() => {
    if (!isDrawing) return;
    const prevUserSelect = document.body.style.userSelect;
    const prevWebkitSelect = (document.body.style as unknown as Record<string, string>).webkitUserSelect;
    const prevOverscroll = document.documentElement.style.overscrollBehavior;

    document.body.style.userSelect = 'none';
    (document.body.style as unknown as Record<string, string>).webkitUserSelect = 'none';
    document.documentElement.style.overscrollBehavior = 'none';

    return () => {
      document.body.style.userSelect = prevUserSelect;
      (document.body.style as unknown as Record<string, string>).webkitUserSelect = prevWebkitSelect || '';
      document.documentElement.style.overscrollBehavior = prevOverscroll;
    };
  }, [isDrawing]);

  // ซิงก์ลายเซ็นเข้าสู่ Canvas แบบเต็มจอเมื่อเปิด Modal
  useEffect(() => {
    if (!isFullscreenPadOpen) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const modalCanvas = modalCanvasRef.current;
    if (modalCanvas) {
      const ctx = modalCanvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, modalCanvas.width, modalCanvas.height);
        if (value) {
          const img = new Image();
          img.onload = () => {
            ctx.clearRect(0, 0, modalCanvas.width, modalCanvas.height);
            ctx.drawImage(img, 0, 0, modalCanvas.width, modalCanvas.height);
          };
          img.src = value;
        }
      }
    }

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreenPadOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [isFullscreenPadOpen, value]);

  const getPointerCoordinates = (
    canvas: HTMLCanvasElement,
    e: React.PointerEvent<HTMLCanvasElement>
  ) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (
    targetCanvas: HTMLCanvasElement | null,
    e: React.PointerEvent<HTMLCanvasElement>
  ) => {
    if (!targetCanvas) return;
    // รับเฉพาะนิ้ว/ปากกาหลัก และปุ่มเมาส์ซ้าย
    if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    e.stopPropagation();

    // ล้างการคลุมดำข้อความที่อาจค้างอยู่บนหน้าเว็บทันที
    window.getSelection()?.removeAllRanges();

    try {
      targetCanvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore if pointer capture is unavailable
    }
    activePointerIdRef.current = e.pointerId;

    const ctx = targetCanvas.getContext('2d');
    if (!ctx) return;

    const { x, y } = getPointerCoordinates(targetCanvas, e);
    ctx.strokeStyle = '#0f172a';
    ctx.fillStyle = '#0f172a';
    ctx.lineWidth = targetCanvas.width >= 600 ? 4.4 : 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // วาดจุดเริ่มต้นเผื่อกรณีแตะจุดสั้นๆ
    ctx.beginPath();
    ctx.arc(x, y, ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(x, y);
    isDrawingRef.current = true;
    setIsDrawing(true);
  };

  const handlePointerMove = (
    targetCanvas: HTMLCanvasElement | null,
    e: React.PointerEvent<HTMLCanvasElement>
  ) => {
    if (!isDrawingRef.current || !targetCanvas) return;
    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return;
    e.preventDefault();
    e.stopPropagation();

    const ctx = targetCanvas.getContext('2d');
    if (!ctx) return;

    const { x, y } = getPointerCoordinates(targetCanvas, e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerEnd = (
    targetCanvas: HTMLCanvasElement | null,
    e: React.PointerEvent<HTMLCanvasElement>,
    syncImmediately: boolean
  ) => {
    if (!isDrawingRef.current || !targetCanvas) return;
    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return;

    try {
      if (targetCanvas.hasPointerCapture(e.pointerId)) {
        targetCanvas.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    activePointerIdRef.current = null;
    isDrawingRef.current = false;
    setIsDrawing(false);

    if (syncImmediately) {
      const dataUrl = targetCanvas.toDataURL('image/png');
      lastEmittedValueRef.current = dataUrl;
      onChange(dataUrl);
    }
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    lastEmittedValueRef.current = '';
    onChange('');
  };

  const handleClearModalCanvas = () => {
    const modalCanvas = modalCanvasRef.current;
    if (modalCanvas) {
      const ctx = modalCanvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, modalCanvas.width, modalCanvas.height);
      }
    }
  };

  const handleConfirmModalSignature = () => {
    const modalCanvas = modalCanvasRef.current;
    if (!modalCanvas) {
      setIsFullscreenPadOpen(false);
      return;
    }
    // ตรวจสอบว่ามีหมึกวาดบนหน้าจอหรือไม่ หากว่างให้ล้างค่าลายเซ็น
    const ctx = modalCanvas.getContext('2d');
    let hasInk = false;
    if (ctx) {
      const pixels = ctx.getImageData(0, 0, modalCanvas.width, modalCanvas.height).data;
      for (let i = 3; i < pixels.length; i += 4) {
        if (pixels[i] !== 0) {
          hasInk = true;
          break;
        }
      }
    }
    const dataUrl = hasInk ? modalCanvas.toDataURL('image/png') : '';
    lastEmittedValueRef.current = '';
    onChange(dataUrl);
    setIsFullscreenPadOpen(false);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const offscreen = document.createElement('canvas');
        offscreen.width = 320;
        offscreen.height = 120;
        const ctx = offscreen.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, offscreen.width, offscreen.height);
          const ratio = Math.min(offscreen.width / img.width, offscreen.height / img.height);
          const w = img.width * ratio;
          const h = img.height * ratio;
          const x = (offscreen.width - w) / 2;
          const y = (offscreen.height - h) / 2;
          ctx.drawImage(img, x, y, w, h);
          onChange(offscreen.toDataURL('image/png'));
        }
      };
      img.src = String(ev.target?.result || '');
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      className={`rounded-2xl border p-4 transition-colors ${
        error
          ? 'border-red-400 bg-red-50/40 dark:border-red-500/70 dark:bg-red-950/20'
          : attendanceStatus === 'leave'
          ? 'border-amber-300 bg-amber-50/30 dark:border-amber-700/60 dark:bg-amber-950/20'
          : attendanceStatus === 'absent'
          ? 'border-red-300 bg-red-50/30 dark:border-red-700/60 dark:bg-red-950/20'
          : 'border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/60'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800">
            {label}
          </span>
          {attendanceStatus === 'present' && value && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>ลงชื่อแล้ว</span>
            </span>
          )}
          {attendanceStatus === 'leave' && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400 px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/80 border border-amber-300 dark:border-amber-800">
              <CalendarOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>ลา</span>
            </span>
          )}
          {attendanceStatus === 'absent' && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 dark:text-red-400 px-2 py-0.5 rounded-md bg-red-100 dark:bg-red-950/80 border border-red-300 dark:border-red-800">
              <UserX className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>ขาด</span>
            </span>
          )}
        </div>

        {/* ปุ่มเลือกสถานะ มาปฏิบัติงาน / ลา / ขาด */}
        {!hideAttendanceStatus && (
        <div
          className="flex items-center gap-1 bg-white dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs shadow-xs"
          role="group"
          aria-label="เลือกสถานะการมาปฏิบัติงาน"
        >
          <button
            type="button"
            title="มาปฏิบัติงานตามปกติ (ต้องเซ็นชื่อ)"
            aria-pressed={attendanceStatus === 'present'}
            onClick={() => onAttendanceStatusChange?.('present')}
            className={`min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 ${
              attendanceStatus === 'present'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>มา</span>
          </button>
          <button
            type="button"
            title="ลาปฏิบัติงาน (ไม่ต้องเซ็นชื่อ)"
            aria-pressed={attendanceStatus === 'leave'}
            onClick={() => onAttendanceStatusChange?.('leave')}
            className={`min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40 ${
              attendanceStatus === 'leave'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <CalendarOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>ลา</span>
          </button>
          <button
            type="button"
            title="ขาด / ไม่มาปฏิบัติงาน (ไม่ต้องเซ็นชื่อ)"
            aria-pressed={attendanceStatus === 'absent'}
            onClick={() => onAttendanceStatusChange?.('absent')}
            className={`min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40 ${
              attendanceStatus === 'absent'
                ? 'bg-red-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <UserX className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>ขาด</span>
          </button>
        </div>
        )}
      </div>

      {/* สลับโหมดวาดหรืออัปโหลด (แสดงเฉพาะเมื่อสถานะเป็น "มา") */}
      {attendanceStatus === 'present' && (
        <div className="flex justify-end mb-3">
          <div
            className="flex items-center gap-1 bg-white dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs shadow-xs"
            role="group"
            aria-label="เลือกรูปแบบการลงลายมือชื่อ"
          >
            <button
              type="button"
              aria-pressed={mode === 'draw'}
              onClick={() => setMode('draw')}
              className={`min-h-[32px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-semibold transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
                mode === 'draw'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              <PenTool className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>วาดลายเซ็น</span>
            </button>
            <button
              type="button"
              aria-pressed={mode === 'upload'}
              onClick={() => setMode('upload')}
              className={`min-h-[32px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-semibold transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
                mode === 'upload'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>อัปโหลดรูปภาพ</span>
            </button>
          </div>
        </div>
      )}

      {/* ชื่อ-นามสกุล สมาชิกในกลุ่ม (ซ่อนได้เมื่อใช้เป็นกล่องเซ็นชื่อลูกค้าในใบรับงาน) */}
      {!hideMemberName && (
      <div className="mb-3">
        <label
          htmlFor={memberInputId}
          className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
        >
          {readOnlyName && (
            <Lock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
          )}
          <span>ชื่อ - นามสกุล ผู้ปฏิบัติงาน {readOnlyName ? '(ล็อคตามตารางเวร)' : ''}</span>{' '}
          <span className="text-red-500 font-bold" aria-hidden="true">
            *
          </span>
        </label>
        <input
          id={memberInputId}
          type="text"
          required
          readOnly={readOnlyName}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? errorId : undefined}
          value={memberName}
          onChange={(e) => onMemberNameChange?.(e.target.value)}
          placeholder={`ระบุชื่อ - นามสกุล (${label})`}
          title={readOnlyName ? 'ล็อครายชื่อตามตารางเวรช่าง ไม่สามารถแก้ไขได้' : undefined}
          className={`w-full min-h-[44px] rounded-xl border px-3.5 py-2 text-base sm:text-sm font-medium transition-colors ${
            readOnlyName
              ? 'border-slate-200 dark:border-slate-700/80 bg-slate-100/90 dark:bg-slate-800/80 text-slate-800 dark:text-slate-100 cursor-not-allowed select-all'
              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20'
          }`}
        />
      </div>
      )}

      {/* พื้นที่ลงลายมือชื่อดิจิทัล หรือแสดงการแจ้งเตือนกรณีขาด/ลา */}
      {attendanceStatus === 'leave' ? (
        <div className="rounded-xl border-2 border-dashed border-amber-300 dark:border-amber-700/60 bg-amber-50/60 dark:bg-amber-950/30 p-6 text-center">
          <div className="inline-flex p-2.5 rounded-full bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 mb-2">
            <CalendarOff className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="text-sm font-bold text-amber-900 dark:text-amber-200">
            ระบุสถานะ: ลาปฏิบัติงาน
          </div>
          <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">
            ไม่ต้องลงลายมือชื่อ ระบบจะบันทึกสถานะ "ลา" ในใบลงเวลาให้อัตโนมัติ
          </p>
        </div>
      ) : attendanceStatus === 'absent' ? (
        <div className="rounded-xl border-2 border-dashed border-red-300 dark:border-red-700/60 bg-red-50/60 dark:bg-red-950/30 p-6 text-center">
          <div className="inline-flex p-2.5 rounded-full bg-red-100 dark:bg-red-900/60 text-red-700 dark:text-red-300 mb-2">
            <UserX className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="text-sm font-bold text-red-900 dark:text-red-200">
            ระบุสถานะ: ไม่มา / ขาดปฏิบัติงาน
          </div>
          <p className="text-xs text-red-700 dark:text-red-300 mt-1">
            ไม่ต้องลงลายมือชื่อ ระบบจะบันทึกสถานะ "ขาด" ในใบลงเวลาให้อัตโนมัติ
          </p>
        </div>
      ) : mode === 'draw' ? (
        <div className="relative select-none">
          <div
            className="relative rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white overflow-hidden select-none overscroll-none"
            style={{
              touchAction: 'none',
              userSelect: 'none',
              WebkitUserSelect: 'none',
              WebkitTouchCallout: 'none',
            }}
          >
            {!value && !isDrawing && (
              <div
                className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-slate-400 px-4 text-center select-none"
                aria-hidden="true"
              >
                ใช้นิ้ว ปากกาสไตลัส หรือเมาส์วาดลายเซ็นในกรอบนี้
              </div>
            )}
            <canvas
              ref={canvasRef}
              width={640}
              height={240}
              onPointerDown={(e) => handlePointerDown(canvasRef.current, e)}
              onPointerMove={(e) => handlePointerMove(canvasRef.current, e)}
              onPointerUp={(e) => handlePointerEnd(canvasRef.current, e, true)}
              onPointerCancel={(e) => handlePointerEnd(canvasRef.current, e, true)}
              onContextMenu={(e) => e.preventDefault()}
              aria-label={`พื้นที่วาดลายมือชื่อสำหรับ ${memberName || label}`}
              style={{
                touchAction: 'none',
                userSelect: 'none',
                WebkitUserSelect: 'none',
                WebkitTouchCallout: 'none',
              }}
              className="relative z-10 block w-full h-[125px] cursor-crosshair touch-none select-none"
            />
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 select-none">
            <span>พื้นหลังขาวมาตรฐานสำหรับการพิมพ์เอกสาร A4</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsFullscreenPadOpen(true)}
                className="min-h-[34px] px-2.5 py-1 rounded-lg inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
              >
                <Maximize2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>ขยายจอเซ็น</span>
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="min-h-[34px] px-2.5 py-1 rounded-lg inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/40 font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
              >
                <Eraser className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>ล้างลายเซ็น</span>
              </button>
            </div>
          </div>

          {/* หน้าต่างขยายเซ็นเต็มจอ (ล็อคหน้าจอ 100% เซ็นง่ายบนมือถือและแท็บเล็ต) */}
          {isFullscreenPadOpen &&
            createPortal(
              <div
                className="fixed inset-0 z-[200] w-screen h-[100dvh] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-hidden overscroll-none touch-none select-none"
                role="dialog"
                aria-modal="true"
                aria-label="หน้าต่างเซ็นชื่อแบบขยายเต็มจอ"
              >
                <div
                  className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden flex flex-col select-none"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                        ลงลายมือชื่อ{memberName ? ` — ${memberName}` : ''}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        หน้าจอล็อคการเลื่อนไว้ให้แล้ว เซ็นได้อย่างอิสระในกรอบสีขาวด้านล่าง
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsFullscreenPadOpen(false)}
                      aria-label="ปิดหน้าต่างเซ็นชื่อ"
                      className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition shrink-0"
                    >
                      <X className="w-5 h-5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="p-4 sm:p-5 bg-slate-50 dark:bg-slate-950/60">
                    <div
                      className="relative rounded-2xl border-2 border-dashed border-blue-400 dark:border-blue-600 bg-white overflow-hidden select-none overscroll-none shadow-inner"
                      style={{
                        touchAction: 'none',
                        userSelect: 'none',
                        WebkitUserSelect: 'none',
                        WebkitTouchCallout: 'none',
                      }}
                    >
                      <canvas
                        ref={modalCanvasRef}
                        width={640}
                        height={240}
                        onPointerDown={(e) => handlePointerDown(modalCanvasRef.current, e)}
                        onPointerMove={(e) => handlePointerMove(modalCanvasRef.current, e)}
                        onPointerUp={(e) => handlePointerEnd(modalCanvasRef.current, e, false)}
                        onPointerCancel={(e) => handlePointerEnd(modalCanvasRef.current, e, false)}
                        onContextMenu={(e) => e.preventDefault()}
                        style={{
                          touchAction: 'none',
                          userSelect: 'none',
                          WebkitUserSelect: 'none',
                          WebkitTouchCallout: 'none',
                        }}
                        className="block w-full h-[210px] sm:h-[260px] cursor-crosshair touch-none select-none"
                      />
                    </div>
                  </div>

                  <div className="px-4 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={handleClearModalCanvas}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-red-50 hover:text-red-600 hover:border-red-200 dark:hover:bg-red-950/40 dark:hover:text-red-400 inline-flex items-center gap-1.5 transition"
                    >
                      <Eraser className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>ล้างเซ็นใหม่</span>
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsFullscreenPadOpen(false)}
                        className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                      >
                        ยกเลิก
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmModalSignature}
                        className="min-h-[40px] px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-sm transition"
                      >
                        <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>ใช้ลายเซ็นนี้</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>,
              document.body
            )}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 flex flex-col items-center justify-center min-h-[115px]">
            {value ? (
              <img
                src={value}
                alt={`ลายมือชื่อของ ${memberName || label}`}
                className="max-h-20 object-contain bg-white rounded px-2 py-1"
              />
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 text-center mb-2">
                เลือกรูปภาพลายมือชื่อ (รองรับไฟล์ PNG, JPG หรือ WebP)
              </p>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              aria-label={`อัปโหลดไฟล์รูปภาพลายมือชื่อสำหรับ ${memberName || label}`}
              onChange={handleImageUpload}
              className="block w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 dark:file:bg-slate-800 dark:file:text-blue-300 cursor-pointer"
            />
          </div>
          {value && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleClear}
                className="min-h-[34px] px-2.5 py-1 rounded-lg inline-flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
              >
                <Eraser className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>ลบรูปภาพลายเซ็น</span>
              </button>
            </div>
          )}
        </div>
      )}

      {error && (
        <p
          id={errorId}
          role="alert"
          className="mt-2 flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400"
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
};
