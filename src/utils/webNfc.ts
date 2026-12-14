import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export interface WebNdefRecord {
  recordType: string;
  mediaType?: string;
  id?: string;
  data?: DataView;
  encoding?: string;
  lang?: string;
}

export interface WebNdefMessage {
  records: ReadonlyArray<WebNdefRecord>;
}

export interface WebNdefReadingEvent extends Event {
  serialNumber: string;
  message: WebNdefMessage;
}

export interface WebNdefReader {
  scan: (options?: { signal?: AbortSignal }) => Promise<void>;
  addEventListener: (
    type: 'reading' | 'readingerror',
    listener: (event: Event) => void,
  ) => void;
  removeEventListener: (
    type: 'reading' | 'readingerror',
    listener: (event: Event) => void,
  ) => void;
}

export interface WebNdefReaderConstructor {
  new (): WebNdefReader;
}

export interface WebNfcCapability {
  supported: boolean;
  secureContext: boolean;
  reason?: string;
}

export interface NfcCardEmbeddedDetails {
  holderId?: string;
  cardId?: string;
  qrToken?: string;
  holderName?: string;
  department?: string;
  programOrRank?: string;
  validUntil?: string;
  academicStatus?: string;
}

export interface NfcStudentReadResult {
  serialNumber: string;
  readAt: string;
  recordSummary: string;
  lookupToken: string;
  rawTextPreview?: string;
  embedded: NfcCardEmbeddedDetails;
}

export type WebNfcScanStatus =
  | 'idle'
  | 'scanning'
  | 'success'
  | 'error'
  | 'unsupported';

const MAX_FIELD_LENGTH = 160;
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/g;

export function sanitizeNfcField(raw: unknown, maxLength = MAX_FIELD_LENGTH): string {
  if (typeof raw !== 'string' && typeof raw !== 'number') return '';
  return String(raw)
    .replace(CONTROL_CHAR_REGEX, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function getNdefReaderConstructor(): WebNdefReaderConstructor | null {
  if (typeof window === 'undefined') return null;
  const candidate = (window as unknown as { NDEFReader?: WebNdefReaderConstructor }).NDEFReader;
  return typeof candidate === 'function' ? candidate : null;
}

export function getWebNfcCapability(): WebNfcCapability {
  if (typeof window === 'undefined') {
    return {
      supported: false,
      secureContext: false,
      reason: 'واجهة Web NFC متاحة فقط داخل بيئة المتصفح التفاعلية.',
    };
  }

  if (!window.isSecureContext) {
    return {
      supported: false,
      secureContext: false,
      reason: 'يتطلب تشغيل Web NFC اتصالاً آمناً عبر HTTPS.',
    };
  }

  if (!getNdefReaderConstructor()) {
    return {
      supported: false,
      secureContext: true,
      reason:
        'المتصفح أو الجهاز الحالي لا يدعم واجهة Web NFC (تتوفر في Chrome على أجهزة Android المزودة بشريحة NFC).',
    };
  }

  return {
    supported: true,
    secureContext: true,
  };
}

function decodeDataView(data: DataView | undefined, encoding = 'utf-8'): string {
  if (!data) return '';
  try {
    const decoder = new TextDecoder(encoding);
    return decoder.decode(data);
  } catch {
    try {
      return new TextDecoder('utf-8').decode(data);
    } catch {
      return '';
    }
  }
}

function extractEmbeddedFromJson(
  parsed: unknown,
  target: NfcCardEmbeddedDetails,
): boolean {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
  const obj = parsed as Record<string, unknown>;
  let matchedAny = false;

  const pick = (keys: string[], maxLen = MAX_FIELD_LENGTH): string | undefined => {
    for (const key of keys) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        const val = sanitizeNfcField(obj[key], maxLen);
        if (val) return val;
      }
    }
    return undefined;
  };

  const holderId = pick(['holderId', 'studentId', 'universityId', 'universityCode', 'id'], 64);
  const cardId = pick(['cardId'], 64);
  const qrToken = pick(['qrToken', 'token', 'qr', 'code'], 80);
  const holderName = pick(['holderName', 'studentName', 'name', 'fullName'], 120);
  const department = pick(['department', 'dept', 'faculty'], 120);
  const programOrRank = pick(['programOrRank', 'program', 'major', 'degree', 'rank'], 120);
  const validUntil = pick(['validUntil', 'expiry', 'expiresAt'], 32);
  const academicStatus = pick(['academicStatus', 'status', 'enrollmentStatus'], 80);

  if (holderId && !target.holderId) {
    target.holderId = holderId;
    matchedAny = true;
  }
  if (cardId && !target.cardId) {
    target.cardId = cardId;
    matchedAny = true;
  }
  if (qrToken && !target.qrToken) {
    target.qrToken = qrToken;
    matchedAny = true;
  }
  if (holderName && !target.holderName) {
    target.holderName = holderName;
    matchedAny = true;
  }
  if (department && !target.department) {
    target.department = department;
    matchedAny = true;
  }
  if (programOrRank && !target.programOrRank) {
    target.programOrRank = programOrRank;
    matchedAny = true;
  }
  if (validUntil && !target.validUntil) {
    target.validUntil = validUntil;
    matchedAny = true;
  }
  if (academicStatus && !target.academicStatus) {
    target.academicStatus = academicStatus;
    matchedAny = true;
  }

  return matchedAny;
}

function extractFromUrlString(rawUrl: string, target: NfcCardEmbeddedDetails): string {
  const cleanUrl = sanitizeNfcField(rawUrl, 240);
  if (!cleanUrl) return '';
  try {
    const parsed = new URL(cleanUrl);
    if (!['http:', 'https:', 'web+nfc:'].includes(parsed.protocol)) {
      return '';
    }
    const tokenParam = sanitizeNfcField(
      parsed.searchParams.get('token') ||
        parsed.searchParams.get('qr') ||
        parsed.searchParams.get('qrToken') ||
        '',
      80,
    );
    const idParam = sanitizeNfcField(
      parsed.searchParams.get('id') ||
        parsed.searchParams.get('holderId') ||
        parsed.searchParams.get('studentId') ||
        '',
      64,
    );
    if (tokenParam && !target.qrToken) target.qrToken = tokenParam;
    if (idParam && !target.holderId) target.holderId = idParam;
    if (tokenParam || idParam) return tokenParam || idParam;

    const segments = parsed.pathname.split('/').filter(Boolean);
    const tail = segments.length > 0 ? sanitizeNfcField(segments[segments.length - 1], 80) : '';
    return tail;
  } catch {
    return '';
  }
}

export function parseNdefReadingEvent(event: WebNdefReadingEvent): NfcStudentReadResult {
  const serialNumber = sanitizeNfcField(event.serialNumber || '', 64) || 'غير متوفر من الشريحة';
  const records = event.message?.records || [];
  const embedded: NfcCardEmbeddedDetails = {};
  const typesFound = new Set<string>();
  const textCandidates: string[] = [];

  for (const record of records) {
    const recordType = sanitizeNfcField(record.recordType, 40).toLowerCase();
    if (recordType) typesFound.add(recordType);

    if (recordType === 'text') {
      const decoded = sanitizeNfcField(
        decodeDataView(record.data, record.encoding || 'utf-8'),
        512,
      );
      if (!decoded) continue;
      textCandidates.push(decoded);

      if (decoded.startsWith('{') && decoded.endsWith('}')) {
        try {
          const parsed = JSON.parse(decoded);
          if (extractEmbeddedFromJson(parsed, embedded)) continue;
        } catch {
          // Treat as plain text token/delimited record below
        }
      }

      if (decoded.includes('|')) {
        const parts = decoded.split('|').map((p) => sanitizeNfcField(p, 120));
        if (parts[0] && !embedded.holderId) embedded.holderId = parts[0];
        if (parts[1] && !embedded.holderName) embedded.holderName = parts[1];
        if (parts[2] && !embedded.department) embedded.department = parts[2];
        if (parts[3] && !embedded.qrToken) embedded.qrToken = parts[3];
      } else if (!embedded.qrToken && !embedded.holderId) {
        if (decoded.includes('-V') || decoded.startsWith('QR-')) {
          embedded.qrToken = decoded.slice(0, 80);
        } else {
          embedded.holderId = decoded.slice(0, 64);
        }
      }
    } else if (recordType === 'url' || recordType === 'absolute-url') {
      const urlText = decodeDataView(record.data, 'utf-8');
      const extracted = extractFromUrlString(urlText, embedded);
      if (extracted) textCandidates.push(extracted);
    } else if (
      recordType === 'mime' &&
      sanitizeNfcField(record.mediaType || '', 80).toLowerCase().includes('json')
    ) {
      const jsonText = sanitizeNfcField(decodeDataView(record.data, 'utf-8'), 1024);
      if (jsonText) {
        textCandidates.push(jsonText);
        try {
          const parsed = JSON.parse(jsonText);
          extractEmbeddedFromJson(parsed, embedded);
        } catch {
          // Ignore malformed JSON payload on physical tag
        }
      }
    }
  }

  const lookupToken =
    embedded.qrToken ||
    embedded.holderId ||
    embedded.cardId ||
    textCandidates[0]?.slice(0, 80) ||
    (event.serialNumber ? sanitizeNfcField(event.serialNumber, 64) : '');

  const recordSummary =
    typesFound.size > 0
      ? `NDEF (${Array.from(typesFound).join(' + ')})`
      : 'شريحة NFC بدون سجلات NDEF (UID فقط)';

  return {
    serialNumber,
    readAt: new Date().toLocaleTimeString('ar-LY', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
    recordSummary,
    lookupToken,
    rawTextPreview: textCandidates[0] ? sanitizeNfcField(textCandidates[0], 140) : undefined,
    embedded,
  };
}

function formatWebNfcError(err: unknown): string {
  if (err instanceof DOMException) {
    switch (err.name) {
      case 'NotAllowedError':
        return 'تم رفض إذن الوصول إلى قارئ NFC أو تم حظره بواسطة المتصفح.';
      case 'NotSupportedError':
        return 'شريحة NFC غير مفعّلة على الجهاز أو غير مدعومة في هذا المتصفح.';
      case 'SecurityError':
        return 'سياسة الأمان تمنع تشغيل Web NFC داخل هذا الإطار أو بدون اتصال HTTPS مباشر.';
      case 'AbortError':
        return 'تم إيقاف عملية قراءة البطاقة.';
      default:
        return `تعذّر بدء قراءة البطاقة (${err.name}).`;
    }
  }
  return 'حدث خطأ غير متوقع أثناء الاتصال بقارئ NFC.';
}

export interface UseWebNfcReaderReturn {
  capability: WebNfcCapability;
  status: WebNfcScanStatus;
  errorMessage: string | null;
  lastRead: NfcStudentReadResult | null;
  startScan: (onRead?: (result: NfcStudentReadResult) => void) => Promise<void>;
  stopScan: () => void;
  clearResult: () => void;
}

export function useWebNfcReader(): UseWebNfcReaderReturn {
  const capability = useMemo(() => getWebNfcCapability(), []);
  const [status, setStatus] = useState<WebNfcScanStatus>(
    capability.supported ? 'idle' : 'unsupported',
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(
    capability.supported ? null : capability.reason || null,
  );
  const [lastRead, setLastRead] = useState<NfcStudentReadResult | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const stopScan = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setStatus((prev) =>
      prev === 'scanning' ? (capability.supported ? 'idle' : 'unsupported') : prev,
    );
  }, [capability.supported]);

  const clearResult = useCallback(() => {
    setLastRead(null);
    setErrorMessage(capability.supported ? null : capability.reason || null);
    setStatus(capability.supported ? 'idle' : 'unsupported');
  }, [capability.reason, capability.supported]);

  const startScan = useCallback(
    async (onRead?: (result: NfcStudentReadResult) => void) => {
      const currentCap = getWebNfcCapability();
      const NdefCtor = getNdefReaderConstructor();
      if (!currentCap.supported || !NdefCtor) {
        setStatus('unsupported');
        setErrorMessage(
          currentCap.reason ||
            'واجهة Web NFC غير مدعومة في هذا المتصفح (يتطلب Chrome على أندرويد عبر HTTPS).',
        );
        return;
      }

      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;

      setStatus('scanning');
      setErrorMessage(null);

      try {
        const ndef = new NdefCtor();

        const handleReading = (evt: Event) => {
          const parsed = parseNdefReadingEvent(evt as WebNdefReadingEvent);
          setLastRead(parsed);
          setStatus('success');
          setErrorMessage(null);
          controller.abort();
          if (abortRef.current === controller) {
            abortRef.current = null;
          }
          onRead?.(parsed);
        };

        const handleReadingError = () => {
          setStatus('error');
          setErrorMessage(
            'تعذّرت قراءة شريحة البطاقة. ثبّت البطاقة خلف مستشعر NFC بالهاتف وحاول مجدداً.',
          );
        };

        ndef.addEventListener('reading', handleReading);
        ndef.addEventListener('readingerror', handleReadingError);

        controller.signal.addEventListener(
          'abort',
          () => {
            ndef.removeEventListener('reading', handleReading);
            ndef.removeEventListener('readingerror', handleReadingError);
          },
          { once: true },
        );

        await ndef.scan({ signal: controller.signal });
      } catch (err) {
        if (controller.signal.aborted) {
          return;
        }
        setStatus('error');
        setErrorMessage(formatWebNfcError(err));
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [],
  );

  useEffect(() => {
    return () => {
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
    };
  }, []);

  return {
    capability,
    status,
    errorMessage,
    lastRead,
    startScan,
    stopScan,
    clearResult,
  };
}
