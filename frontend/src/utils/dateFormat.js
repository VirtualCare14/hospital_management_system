/**
 * Format a date string to a readable format like "16 June 2026" or "05 January 2027"
 * @param {string|Date} dateInput - The date string or Date object to format
 * @returns {string} Formatted date string (e.g., "16 June 2026")
 */
export const formatDate = (dateInput) => {
  if (!dateInput) return '-';
  
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return dateInput; // Return as-is if invalid
  
  const day = date.getDate().toString().padStart(2, '0');
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const month = monthNames[date.getMonth()];
  const year = date.getFullYear();
  
  return `${day} ${month} ${year}`;
};

/**
 * Format a date string to a short readable format like "16 Jun 2026"
 * @param {string|Date} dateInput - The date string or Date object to format
 * @returns {string} Formatted date string (e.g., "16 Jun 2026")
 */
export const formatDateShort = (dateInput) => {
  if (!dateInput) return '-';
  
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return dateInput; // Return as-is if invalid
  
  const day = date.getDate().toString().padStart(2, '0');
  const monthNames = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
  ];
  const month = monthNames[date.getMonth()];
  const year = date.getFullYear();
  
  return `${day} ${month} ${year}`;
};

/**
 * Format a datetime to Indian Standard Time (IST - Asia/Kolkata)
 * e.g., "31 Aug 2026, 08:45 PM"
 */
export const formatDateTimeIST = (dateInput, options = {}) => {
  if (!dateInput) return '-';
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return String(dateInput);
  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    ...options
  });
};

/**
 * Format a date to Indian Standard Time (IST - Asia/Kolkata)
 * e.g., "31 Aug 2026"
 */
export const formatDateIST = (dateInput, options = {}) => {
  if (!dateInput) return '-';
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return String(dateInput);
  return date.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...options
  });
};

/**
 * Format a time to Indian Standard Time (IST - Asia/Kolkata)
 * e.g., "08:45 PM"
 */
/**
 * Format a date string to DD-MM-YYYY format (e.g., "28-10-2026")
 * Uses split parsing for YYYY-MM-DD to avoid timezone shifts.
 * @param {string|Date} dateInput
 * @returns {string} Formatted date string (e.g., "28-10-2026")
 */
export const formatDateDDMMYYYY = (dateInput) => {
  if (!dateInput) return '';
  if (typeof dateInput === 'string') {
    const trimmed = dateInput.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const [y, m, d] = trimmed.split('-');
      return `${d}-${m}-${y}`;
    }
    if (/^\d{2}-\d{2}-\d{4}$/.test(trimmed)) {
      return trimmed;
    }
  }
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return String(dateInput);
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = date.getFullYear();
  return `${d}-${m}-${y}`;
};

export const formatTimeIST = (dateInput, options = {}) => {
  if (!dateInput) return '-';
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return String(dateInput);
  return date.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    ...options
  });
};