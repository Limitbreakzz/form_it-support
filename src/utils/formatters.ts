/**
 * ฟังก์ชันจัดการรูปแบบวันที่ เวลา เลขที่ใบรับบริการ และการส่งออกไฟล์ CSV/Excel (รองรับภาษาไทย)
 */

/** ดึงส่วนประกอบวันเวลาปัจจุบันตามเวลาประเทศไทย (Asia/Bangkok) ไม่ขึ้นกับเขตเวลาของเครื่อง */
function getBangkokParts(): Record<string, string> {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  return Object.fromEntries(parts.map((p) => [p.type, p.value]));
}

export function getCurrentDateISO(): string {
  const p = getBangkokParts();
  return `${p.year}-${p.month}-${p.day}`;
}

/** เวลาปัจจุบันแบบ 24 ชม. "HH:mm" (Asia/Bangkok) */
export function getCurrentTime24(): string {
  const p = getBangkokParts();
  return `${p.hour}:${p.minute}`;
}

export function generateUniqueReceiptNumber(existingReceipts: string[] = []): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const datePart = `${y}${m}${d}`;
  const prefix = `ITS-${datePart}-`;

  // หาเลขลำดับของวันนี้ เพื่อรันต่อเป็น 001, 002, 003...
  const todayReceipts = existingReceipts.filter((r) => r && r.startsWith(prefix));
  let maxSeq = 0;
  for (const r of todayReceipts) {
    const suffix = r.substring(prefix.length).trim();
    const num = parseInt(suffix, 10);
    // กรองเฉพาะเลขลำดับปกติ (< 1000) ไม่นับเลขสุ่ม 4 หลักแบบเดิม
    if (!isNaN(num) && num < 1000 && num > maxSeq) {
      maxSeq = num;
    }
  }

  let nextSeq = maxSeq > 0 ? maxSeq + 1 : todayReceipts.length + 1;
  let candidate = `${prefix}${String(nextSeq).padStart(3, '0')}`;

  // ป้องกันกรณีเลขซ้ำกับที่มีอยู่แล้วในระบบ ให้ขยับเลขขึ้นไปเรื่อย ๆ
  while (existingReceipts.includes(candidate)) {
    nextSeq++;
    candidate = `${prefix}${String(nextSeq).padStart(3, '0')}`;
  }

  return candidate;
}

export function generateRecordId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'rec-' + Date.now().toString(36) + '-' + Math.random().toString(36).substring(2, 9);
}

/**
 * จัดรูปแบบเบอร์โทรศัพท์สำหรับแสดงผล:
 * - ตัดเครื่องหมาย ' นำหน้า (ถ้ามีจากการเก็บ plain text ใน Google Sheets)
 * - เติมเลข 0 นำหน้าอัตโนมัติหากมี 9 หลัก (เช่น 615929399 -> 0615929399)
 * - หากเป็นค่าว่างให้คืนค่า '-'
 */
export function formatDisplayPhoneNumber(phoneStr?: string | null): string {
  if (!phoneStr) return '-';
  let clean = String(phoneStr).trim().replace(/^'+/, '');
  if (!clean || clean === '-') return '-';
  if (/^[689]\d{8}$/.test(clean)) {
    clean = `0${clean}`;
  }
  return clean;
}

/**
 * แสดงผลวันที่ในรูปแบบภาษาไทยที่อ่านง่าย เช่น "18 พ.ย. 2569"
 */
export function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return '—';
  const cleaned = dateStr.split('T')[0];
  const parts = cleaned.split('-');
  if (parts.length === 3) {
    const [year, month, day] = parts;
    const dateObj = new Date(Number(year), Number(month) - 1, Number(day));
    if (!isNaN(dateObj.getTime())) {
      return dateObj.toLocaleDateString('th-TH', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    }
  }
  return cleaned;
}

/**
 * แปลงสตริงเวลาใดๆ ให้เป็นรูปแบบ HH:mm มาตรฐาน (24 ชม.)
 * รองรับทุกรูปแบบอย่างสมบูรณ์:
 * - "09:00" หรือ "9:00"
 * - "09:00:00"
 * - "1899-12-30T09:00:00" หรือ "1899-12-30T09:00:00.000Z" (เวลาจาก Google Sheets)
 * - "2026-11-23T09:00:00"
 * - "09:00 AM" หรือ "04:30 PM"
 */
export function formatTimeTo24Hours(timeStr: string): string {
  if (!timeStr) return '';
  const trimmed = timeStr.trim();
  if (!trimmed || trimmed === '-') return '';

  // กรณีเป็น ISO string หรือมี 'T' เช่น "1899-12-30T09:00:00"
  if (trimmed.includes('T')) {
    const timePart = trimmed.split('T')[1];
    if (timePart) {
      const match = timePart.match(/^(\d{1,2}):(\d{2})/);
      if (match) {
        return `${match[1].padStart(2, '0')}:${match[2]}`;
      }
    }
  }

  // กรณีมีช่องว่างแยกวันที่กับเวลา เช่น "1899-12-30 09:00:00"
  if (trimmed.includes(' ') && trimmed.includes('-')) {
    const parts = trimmed.split(' ');
    const possibleTime = parts[1];
    if (possibleTime) {
      const match = possibleTime.match(/^(\d{1,2}):(\d{2})/);
      if (match) {
        return `${match[1].padStart(2, '0')}:${match[2]}`;
      }
    }
  }

  // กรณีเป็นรูปแบบ 12 ชั่วโมงมี AM/PM
  const match12 = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/i);
  if (match12) {
    let hour = parseInt(match12[1], 10);
    const minute = match12[2];
    const meridian = match12[3].toUpperCase();
    if (meridian === 'PM' && hour < 12) hour += 12;
    if (meridian === 'AM' && hour === 12) hour = 0;
    return `${String(hour).padStart(2, '0')}:${minute}`;
  }

  // กรณีเป็น "HH:mm" หรือ "HH:mm:ss"
  const match = trimmed.match(/^(\d{1,2}):(\d{2})/);
  if (match) {
    return `${match[1].padStart(2, '0')}:${match[2]}`;
  }

  return trimmed.slice(0, 5);
}

/**
 * แสดงผลเวลาในรูปแบบ 24 ชั่วโมง (24-Hour Clock HH:mm น.) ตามมาตรฐานไทย (Asia/Bangkok)
 * ป้องกันการแสดงผลแบบ AM/PM และแก้ปัญหาปี 1899 ของ Google Sheets อย่างสิ้นเชิง
 */
export function formatDisplayTime(timeStr: string): string {
  if (!timeStr) return '—';
  const trimmed = timeStr.trim();
  if (!trimmed || trimmed === '-') return '—';

  const formatted = formatTimeTo24Hours(trimmed);
  if (formatted) {
    return `${formatted} น.`;
  }

  return `${trimmed} น.`;
}

export function calculateDurationHours(startTime: string, endTime: string): string {
  if (!startTime || !endTime) return '—';
  const cleanStart = formatTimeTo24Hours(startTime);
  const cleanEnd = formatTimeTo24Hours(endTime);
  if (!cleanStart || !cleanEnd) return '—';
  const [sh, sm] = cleanStart.split(':').map(Number);
  const [eh, em] = cleanEnd.split(':').map(Number);
  if (isNaN(sh) || isNaN(sm) || isNaN(eh) || isNaN(em)) return '—';

  let diffMinutes = eh * 60 + em - (sh * 60 + sm);
  if (diffMinutes < 0) {
    diffMinutes += 24 * 60;
  }
  const hrs = Math.floor(diffMinutes / 60);
  const mins = diffMinutes % 60;
  if (mins === 0) return `${hrs} ชั่วโมง`;
  return `${hrs} ชั่วโมง ${mins} นาที`;
}

export function parseServicesList(raw: string): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.map(String);
  } catch {
    // Fallback to comma-separated string
  }
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function exportToExcelCSV(filename: string, headers: string[], rows: string[][]): void {
  const escapeCell = (val: string) => {
    const str = String(val ?? '');
    const sanitized = str.startsWith('data:image/') ? '[ลงลายมือชื่อดิจิทัลแล้ว]' : str;
    if (sanitized.includes(',') || sanitized.includes('"') || sanitized.includes('\n')) {
      return `"${sanitized.replace(/"/g, '""')}"`;
    }
    return sanitized;
  };

  const csvLines = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ];

  // Add UTF-8 BOM for Microsoft Excel Thai font compatibility
  const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
