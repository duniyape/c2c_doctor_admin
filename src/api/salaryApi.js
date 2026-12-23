import axios from 'axios';
import Cookies from 'js-cookie';

// Base URL helper - ensures trailing slash is removed and /c2c_app prefix is added
const getBaseApiUrl = () => {
  const envUrl = import.meta.env.VITE_API_URL || 'http://localhost:5001';
  const cleanUrl = envUrl.trim().replace(/\/+$/, '');
  return cleanUrl.endsWith('/c2c_app') ? cleanUrl : `${cleanUrl}/c2c_app`;
};

const getHeaders = () => ({
  'Content-Type': 'application/json',
  'ngrok-skip-browser-warning': 'true',
  'x-api-key': '1234',
});

/**
 * Returns currently active doctor ID from cookies or localStorage
 */
export const getDoctorId = () => {
  const user = Cookies.get('user');
  if (user && user !== 'undefined' && user !== 'null') {
    return user;
  }
  const doctorId = Cookies.get('doctorId') || Cookies.get('EmpID');
  if (doctorId && doctorId !== 'undefined' && doctorId !== 'null') {
    return doctorId;
  }
  return '';
};

/**
 * Helper to make a request, trying /c2c_app primary path first and fallback path on 404
 */
const requestWithFallback = async (method, primaryPath, fallbackPath, dataOrParams = null, isParams = false) => {
  const baseUrl = getBaseApiUrl();
  const config = {
    method,
    headers: getHeaders(),
    timeout: 15000,
  };

  if (isParams) {
    config.params = dataOrParams;
  } else if (dataOrParams) {
    config.data = dataOrParams;
  }

  const primaryUrl = `${baseUrl}${primaryPath}`;
  console.log(`[Salary API] ${method} ${primaryUrl}`, dataOrParams || '');

  try {
    const response = await axios({ ...config, url: primaryUrl });
    console.log(`[Salary API Success] ${primaryUrl}`, response.data);
    return response.data;
  } catch (err) {
    console.warn(`[Salary API Failed] ${primaryUrl} (${err.response?.status}):`, err.response?.data || err.message);

    // If 404 and fallback exists, try without prefix
    if (err.response && err.response.status === 404 && fallbackPath) {
      const fallbackUrl = `${baseUrl.replace(/\/c2c_app$/, '')}${fallbackPath}`;
      console.log(`[Salary API] Retrying fallback: ${method} ${fallbackUrl}`);
      try {
        const fallbackRes = await axios({ ...config, url: fallbackUrl });
        console.log(`[Salary API Success] ${fallbackUrl}`, fallbackRes.data);
        return fallbackRes.data;
      } catch (fallbackErr) {
        console.error(`[Salary API Fallback Failed] ${fallbackUrl}:`, fallbackErr.response?.data || fallbackErr.message);
        throw fallbackErr;
      }
    }
    throw err;
  }
};

/**
 * 1. GET FULL PAYROLL SUMMARY FOR A DOCTOR / CLINIC (ALL STAFF)
 * GET /salary/calculate/<string:doctor_id>?month=YYYY-MM&status=...&search=...
 */
export const fetchPayrollSummary = async (doctorId, options = {}) => {
  const docId = doctorId || getDoctorId();
  if (!docId) {
    throw new Error('Doctor ID not found. Please ensure you are logged in.');
  }

  const params = {};
  if (options.month) params.month = options.month;
  if (options.status && options.status !== 'all') params.status = options.status;
  if (options.search && options.search.trim()) params.search = options.search.trim();

  const primaryPath = `/salary/calculate/${encodeURIComponent(docId)}`;
  const fallbackPath = `/salary/calculate/${encodeURIComponent(docId)}`;

  return await requestWithFallback('GET', primaryPath, fallbackPath, params, true);
};

/**
 * 2. GET SINGLE STAFF SALARY BREAKDOWN (DAY-BY-DAY ATTENDANCE & PAYROLL)
 * GET /salary/calculate/<string:doctor_id>/<string:staff_id>?month=YYYY-MM
 * Or POST with overrides for simulation / adjustment
 */
export const fetchStaffSalaryBreakdown = async (doctorId, staffId, options = {}) => {
  const docId = doctorId || getDoctorId();
  if (!docId) throw new Error('Doctor ID is required');
  if (!staffId) throw new Error('Staff ID is required');

  const { month, overrides = {} } = options;
  const hasOverrides = overrides && Object.keys(overrides).length > 0;

  const primaryPath = `/salary/calculate/${encodeURIComponent(docId)}/${encodeURIComponent(staffId)}`;
  const fallbackPath = `/salary/calculate/${encodeURIComponent(docId)}/${encodeURIComponent(staffId)}`;

  if (hasOverrides) {
    const payload = {
      month: month || undefined,
      ...overrides,
    };
    return await requestWithFallback('POST', primaryPath, fallbackPath, payload, false);
  } else {
    const params = month ? { month } : {};
    return await requestWithFallback('GET', primaryPath, fallbackPath, params, true);
  }
};

/**
 * 3. SIMULATE SALARY WITH OVERRIDES
 * POST /salary/calculate/<string:doctor_id>/<string:staff_id>
 */
export const simulateStaffSalary = async (doctorId, staffId, month, overrides = {}) => {
  return await fetchStaffSalaryBreakdown(doctorId, staffId, { month, overrides });
};
