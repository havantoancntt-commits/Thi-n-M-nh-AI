import { convertLunarToSolar, convertSolarToLunar } from './calendar';

export interface BirthValidationInput {
  inputType: 'solar' | 'lunar';
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  isLunarLeapMonth?: boolean;
  latitude: number;
  longitude: number;
  timezoneOffsetHours: number;
}

export interface BirthValidationResult {
  valid: boolean;
  errorVi?: string;
  errorEn?: string;
}

/** Strict calendar & coordinate validation — prevents silent rollover of impossible dates. */
export function isValidSolarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function validateBirthInput(input: BirthValidationInput): BirthValidationResult {
  const { year, month, day, hour, minute, latitude, longitude, timezoneOffsetHours } = input;

  if (!Number.isInteger(year) || year < 1900 || year > 2100) {
    return {
      valid: false,
      errorVi: 'Năm sinh phải là số nguyên từ 1900 đến 2100.',
      errorEn: 'Birth year must be an integer between 1900 and 2100.',
    };
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    return {
      valid: false,
      errorVi: 'Tháng sinh phải từ 1 đến 12.',
      errorEn: 'Birth month must be between 1 and 12.',
    };
  }

  if (input.inputType === 'solar') {
    if (!isValidSolarDate(year, month, day)) {
      return {
        valid: false,
        errorVi: `Ngày dương lịch ${day}/${month}/${year} không tồn tại trên lịch.`,
        errorEn: `Solar date ${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')} does not exist.`,
      };
    }
  } else {
    if (!Number.isInteger(day) || day < 1 || day > 30) {
      return {
        valid: false,
        errorVi: 'Ngày âm lịch phải là số nguyên từ 1 đến 30.',
        errorEn: 'Lunar day must be an integer between 1 and 30.',
      };
    }
    const tz = Number.isFinite(timezoneOffsetHours) ? timezoneOffsetHours : 7;
    const isLeap = Boolean(input.isLunarLeapMonth);
    let solar: { day: number; month: number; year: number };
    try {
      solar = convertLunarToSolar(day, month, year, isLeap, tz);
    } catch (err) {
      return {
        valid: false,
        errorVi:
          (err as Error).message ||
          (isLeap
            ? `Năm âm lịch ${year} không có tháng ${month} nhuận.`
            : `Không tìm thấy ngày âm lịch ${day}/${month}/${year}.`),
        errorEn: isLeap
          ? `Lunar year ${year} does not have a leap month ${month}.`
          : `Invalid lunar date ${day}/${month}/${year}.`,
      };
    }
    if (!solar || solar.year === 0) {
      return {
        valid: false,
        errorVi: isLeap
          ? `Năm âm lịch ${year} không có tháng ${month} nhuận.`
          : `Không tìm thấy ngày âm lịch ${day}/${month}/${year}.`,
        errorEn: isLeap
          ? `Lunar year ${year} does not have a leap month ${month}.`
          : `Invalid lunar date ${day}/${month}/${year}.`,
      };
    }
    const back = convertSolarToLunar(solar.day, solar.month, solar.year, tz);
    if (
      back.day !== day ||
      back.month !== month ||
      back.year !== year ||
      Boolean(back.isLeap) !== isLeap
    ) {
      return {
        valid: false,
        errorVi: `Ngày âm lịch ${day}/${month}${isLeap ? ' nhuận' : ''}/${year} không tồn tại (tháng này có thể chỉ đủ 29 ngày).`,
        errorEn: `Lunar date ${day}/${month}${isLeap ? ' (leap)' : ''}/${year} does not exist (month may have only 29 days).`,
      };
    }
  }

  if (!Number.isInteger(hour) || hour < 0 || hour > 23 || !Number.isInteger(minute) || minute < 0 || minute > 59) {
    return {
      valid: false,
      errorVi: 'Giờ sinh phải từ 0–23 và phút từ 0–59.',
      errorEn: 'Hour must be 0–23 and minute must be 0–59.',
    };
  }
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    return {
      valid: false,
      errorVi: 'Vĩ độ phải nằm trong khoảng -90° đến +90°.',
      errorEn: 'Latitude must be between -90° and +90°.',
    };
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return {
      valid: false,
      errorVi: 'Kinh độ phải nằm trong khoảng -180° đến +180°.',
      errorEn: 'Longitude must be between -180° and +180°.',
    };
  }
  if (!Number.isFinite(timezoneOffsetHours) || timezoneOffsetHours < -12 || timezoneOffsetHours > 14) {
    return {
      valid: false,
      errorVi: 'Múi giờ UTC phải nằm trong khoảng -12 đến +14.',
      errorEn: 'UTC offset must be between -12 and +14.',
    };
  }

  return { valid: true };
}
