import axios from 'axios';
import Cookies from 'js-cookie';

// Base URL helper - ensures trailing slash is removed and /c2c_app prefix is added
const getBaseApiUrl = () => {
  const envUrl = import.meta.env.VITE_API_URL || 'http://192.168.29.39:5001';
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
    timeout: 10000,
  };

  if (isParams) {
    config.params = dataOrParams;
  } else if (dataOrParams) {
    config.data = dataOrParams;
  }

  const primaryUrl = `${baseUrl}${primaryPath}`;
  console.log(`[Staff API] ${method} ${primaryUrl}`, dataOrParams || '');

  try {
    const response = await axios({ ...config, url: primaryUrl });
    console.log(`[Staff API Success] ${primaryUrl}`, response.data);
    return response.data;
  } catch (err) {
    console.warn(`[Staff API Failed] ${primaryUrl} (${err.response?.status}):`, err.response?.data || err.message);

    // If 404 and fallback exists, try without prefix or alternate path
    if (err.response && err.response.status === 404 && fallbackPath) {
      const fallbackUrl = `${baseUrl.replace(/\/c2c_app$/, '')}${fallbackPath}`;
      console.log(`[Staff API] Retrying fallback: ${method} ${fallbackUrl}`);
      try {
        const fallbackRes = await axios({ ...config, url: fallbackUrl });
        console.log(`[Staff API Success] ${fallbackUrl}`, fallbackRes.data);
        return fallbackRes.data;
      } catch (fallbackErr) {
        console.error(`[Staff API Fallback Failed] ${fallbackUrl}:`, fallbackErr.response?.data || fallbackErr.message);
        throw fallbackErr;
      }
    }
    throw err;
  }
};

/**
 * 1. GET STAFF LIST FOR A DOCTOR
 * GET /c2c_app/get_staff_list/<string:doctor_id>
 * Query params: ?status=active|inactive|all&shift_id=...&search=...
 */
export const fetchStaffList = async (doctorId, filters = {}) => {
  const docId = doctorId || getDoctorId();
  if (!docId) {
    throw new Error('Doctor ID not found. Please ensure you are logged in.');
  }

  const params = {};
  if (filters.status && filters.status !== 'all') {
    params.status = filters.status;
  }
  if (filters.shift_id) {
    params.shift_id = filters.shift_id;
  }
  if (filters.search && filters.search.trim()) {
    params.search = filters.search.trim();
  }

  const primaryPath = `/get_staff_list/${encodeURIComponent(docId)}`;
  const fallbackPath = `/get_staff_list/${encodeURIComponent(docId)}`;

  const res = await requestWithFallback('GET', primaryPath, fallbackPath, params, true);
  return res;
};

/**
 * 2. GET SINGLE STAFF MEMBER DETAILS
 * GET /c2c_app/get_staff/<string:staff_id>?doctor_id=<string:doctor_id>
 */
export const fetchStaffById = async (staffId, doctorId = null) => {
  if (!staffId) {
    throw new Error('Valid staff_id is required');
  }

  const docId = doctorId || getDoctorId();
  const params = docId ? { doctor_id: docId } : {};

  const primaryPath = `/get_staff/${encodeURIComponent(staffId)}`;
  const fallbackPath = `/get_staff/${encodeURIComponent(staffId)}`;

  const res = await requestWithFallback('GET', primaryPath, fallbackPath, params, true);
  return res;
};

/**
 * 3. CREATE NEW STAFF MEMBER
 * POST /c2c_app/create_staff
 */
export const createStaff = async (staffData) => {
  const docId = staffData.doctor_id || staffData.doctorId || getDoctorId();
  if (!docId) {
    throw new Error('Doctor ID is required');
  }

  const payload = {
    doctor_id: String(docId).trim(),
    name: String(staffData.name || staffData.staff_name || '').trim(),
    phone: String(staffData.phone || staffData.mobile_number || '').trim(),
    email: staffData.email ? String(staffData.email).trim() : '',
    staffId: staffData.staffId || staffData.EmpID ? String(staffData.staffId || staffData.EmpID).trim() : undefined,
    password: staffData.password ? String(staffData.password).trim() : '',
    phonenumberID: staffData.phonenumberID ? String(staffData.phonenumberID).trim() : (Cookies.get('phoneid') || ''),
    accessToken: staffData.accessToken ? String(staffData.accessToken).trim() : (Cookies.get('token') || ''),
    permissions: Array.isArray(staffData.permissions) ? staffData.permissions : [],
    address: staffData.address ? String(staffData.address).trim() : '',
    specialization: staffData.specialization || staffData.speciality ? String(staffData.specialization || staffData.speciality).trim() : '',
    designation: staffData.designation ? String(staffData.designation).trim() : '',
    experience: staffData.experience ? String(staffData.experience).trim() : '',
    shift_id: staffData.shift_id ? String(staffData.shift_id).trim() : null,
    shift_name: staffData.shift_name ? String(staffData.shift_name).trim() : '',
    status: staffData.status || 'active',
    salary_type: staffData.salary_type || 'monthly',
    base_salary: parseFloat(staffData.base_salary) >= 0 ? parseFloat(staffData.base_salary) : 0.0,
    paid_leaves_per_month: parseInt(staffData.paid_leaves_per_month, 10) >= 0 ? parseInt(staffData.paid_leaves_per_month, 10) : 1,
    include_sundays: false,
    allowances: parseFloat(staffData.allowances) >= 0 ? parseFloat(staffData.allowances) : 0.0,
    deductions: parseFloat(staffData.deductions) >= 0 ? parseFloat(staffData.deductions) : 0.0,
    emergency_contact: staffData.emergency_contact ? String(staffData.emergency_contact).trim() : '',
    joining_date: staffData.joining_date ? String(staffData.joining_date).trim() : null,
    notes: staffData.notes ? String(staffData.notes).trim() : '',
  };

  const primaryPath = '/create_staff';
  const fallbackPath = '/create_staff';

  const res = await requestWithFallback('POST', primaryPath, fallbackPath, payload);
  return res;
};

/**
 * 4. UPDATE EXISTING STAFF MEMBER
 * PUT /c2c_app/update_staff/<string:staff_id>
 */
export const updateStaff = async (staffId, staffData) => {
  if (!staffId) {
    throw new Error('Valid staff_id is required for update');
  }

  const docId = staffData.doctor_id || staffData.doctorId || getDoctorId();

  const payload = {
    ...staffData,
    doctor_id: docId ? String(docId).trim() : undefined,
  };

  // Clean undefined keys
  Object.keys(payload).forEach((key) => {
    if (payload[key] === undefined) {
      delete payload[key];
    }
  });

  const primaryPath = `/update_staff/${encodeURIComponent(staffId)}`;
  const fallbackPath = `/update_staff/${encodeURIComponent(staffId)}`;

  // Try PUT first, fallback to POST if method not allowed
  try {
    return await requestWithFallback('PUT', primaryPath, fallbackPath, payload);
  } catch (err) {
    if (err.response && (err.response.status === 405 || err.response.status === 404)) {
      console.log('[Staff API] PUT failed with 405/404, retrying with POST');
      return await requestWithFallback('POST', primaryPath, fallbackPath, payload);
    }
    throw err;
  }
};

/**
 * 5. TOGGLE STAFF STATUS (active <-> inactive)
 */
export const toggleStaffStatus = async (staffId, newStatus) => {
  const docId = getDoctorId();
  return await updateStaff(staffId, {
    doctor_id: docId,
    status: newStatus,
  });
};

