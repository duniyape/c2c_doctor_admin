import axios from 'axios';
import Cookies from 'js-cookie';

// Base URL handling - ensures trailing slash is removed and /c2c_app prefix is added
const getBaseApiUrl = () => {
  const envUrl = import.meta.env.VITE_API_URL || 'http://192.168.29.8:5001';
  const cleanUrl = envUrl.trim().replace(/\/+$/, '');
  return cleanUrl.endsWith('/c2c_app') ? cleanUrl : `${cleanUrl}/c2c_app`;
};

const getHeaders = () => ({
  'Content-Type': 'application/json',
  'ngrok-skip-browser-warning': 'true',
  'x-api-key': '1234',
});

/**
 * Returns currently active doctor ID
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
 * Helper to make a request, trying primary path first and fallback path on 404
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
  console.log(`[Attendance API] ${method} ${primaryUrl}`, dataOrParams || '');

  // 1. Try primary path
  try {
    const response = await axios({ ...config, url: primaryUrl });
    console.log(`[Attendance API Success] ${primaryUrl}`, response.data);
    return response.data;
  } catch (err) {
    console.warn(`[Attendance API Failed] ${primaryUrl} (${err.response?.status}):`, err.response?.data || err.message);

    // If 404 and fallback exists, try fallback
    if (err.response && err.response.status === 404 && fallbackPath) {
      const fallbackUrl = `${baseUrl}${fallbackPath}`;
      console.log(`[Attendance API] Retrying with fallback: ${method} ${fallbackUrl}`);
      try {
        const fallbackRes = await axios({ ...config, url: fallbackUrl });
        console.log(`[Attendance API Success] ${fallbackUrl}`, fallbackRes.data);
        return fallbackRes.data;
      } catch (fallbackErr) {
        console.error(`[Attendance API Fallback Failed] ${fallbackUrl}:`, fallbackErr.response?.data || fallbackErr.message);
        throw fallbackErr;
      }
    }
    throw err;
  }
};

/**
 * 1. STAFF CHECK-IN (supports live and admin backdated / overnight check-in + optional check-out)
 * POST /attendance/check-in
 * Body: { doctor_id, staff_id, check_in?, check_out?, shift_id?, remarks? }
 */
export const checkInStaff = async ({
  doctor_id,
  staff_id,
  check_in = null,
  check_out = null,
  shift_id = null,
  remarks = '',
}) => {
  const docId = doctor_id || getDoctorId();
  if (!docId) throw new Error('doctor_id is required');
  if (!staff_id) throw new Error('staff_id is required');

  const payload = {
    doctor_id: String(docId).trim(),
    staff_id: String(staff_id).trim(),
    remarks: String(remarks || '').trim(),
  };

  if (check_in && String(check_in).trim()) {
    payload.check_in = String(check_in).trim();
  }
  if (check_out && String(check_out).trim()) {
    payload.check_out = String(check_out).trim();
  }
  if (shift_id && String(shift_id).trim()) {
    payload.shift_id = String(shift_id).trim();
  }

  return await requestWithFallback('POST', '/attendance/check-in', '/check-in', payload);
};

/**
 * 2. STAFF CHECK-OUT (supports live or admin-selected check_out ISO datetime)
 * PUT /attendance/check-out/<attendance_id>
 * Body: { check_out?, remarks? }
 */
export const checkOutStaff = async (attendanceId, { check_out = null, remarks = '' } = {}) => {
  if (!attendanceId) throw new Error('Invalid attendance_id');

  const payload = {};
  if (check_out && String(check_out).trim()) {
    payload.check_out = String(check_out).trim();
  }
  if (remarks && String(remarks).trim()) {
    payload.remarks = String(remarks).trim();
  }

  return await requestWithFallback(
    'PUT',
    `/attendance/check-out/${encodeURIComponent(attendanceId)}`,
    `/check-out/${encodeURIComponent(attendanceId)}`,
    payload
  );
};

/**
 * 2B. ADMIN UPDATE ATTENDANCE RECORD
 * PUT /attendance/update/<attendance_id>
 * Body: { check_in?, check_out?, shift_id?, remarks? }
 */
export const updateAttendanceRecord = async (
  attendanceId,
  { check_in = null, check_out = null, shift_id = null, remarks = null } = {}
) => {
  if (!attendanceId) throw new Error('Invalid attendance_id');

  const payload = {};
  if (check_in && String(check_in).trim()) {
    payload.check_in = String(check_in).trim();
  }
  if (check_out && String(check_out).trim()) {
    payload.check_out = String(check_out).trim();
  }
  if (shift_id && String(shift_id).trim()) {
    payload.shift_id = String(shift_id).trim();
  }
  if (remarks !== null && remarks !== undefined && String(remarks).trim() !== '') {
    payload.remarks = String(remarks).trim();
  }

  return await requestWithFallback(
    'PUT',
    `/attendance/update/${encodeURIComponent(attendanceId)}`,
    `/update/${encodeURIComponent(attendanceId)}`,
    payload
  );
};

/**
 * 3. GET ALL STAFF WITH TODAY'S ATTENDANCE STATUS
 * GET /attendance/staff-list/<doctor_id>
 */
export const fetchStaffAttendanceList = async (doctorId) => {
  const docId = doctorId || getDoctorId();
  if (!docId) throw new Error('doctor_id is required');

  return await requestWithFallback(
    'GET',
    `/attendance/staff-list/${encodeURIComponent(docId)}`,
    `/staff-list/${encodeURIComponent(docId)}`
  );
};

/**
 * 4. GET DAILY ATTENDANCE
 * GET /attendance/daily/<doctor_id>?date=YYYY-MM-DD
 */
export const fetchDailyAttendance = async (doctorId, dateStr = null) => {
  const docId = doctorId || getDoctorId();
  if (!docId) throw new Error('doctor_id is required');

  const params = {};
  if (dateStr) params.date = dateStr;

  return await requestWithFallback(
    'GET',
    `/attendance/daily/${encodeURIComponent(docId)}`,
    `/daily?doctor_id=${encodeURIComponent(docId)}`,
    params,
    true
  );
};

/**
 * 5. GET STAFF ATTENDANCE HISTORY
 * GET /attendance/history/<staff_id>?doctor_id=...
 * Query: doctor_id, start_date, end_date
 */
export const fetchStaffAttendanceHistory = async (staffId, doctorId, startDate = null, endDate = null) => {
  const docId = doctorId || getDoctorId();
  if (!docId) throw new Error('Valid doctor_id is required');
  if (!staffId) throw new Error('Valid staff_id is required');

  const params = { doctor_id: docId };
  if (startDate) params.start_date = startDate;
  if (endDate) params.end_date = endDate;

  return await requestWithFallback(
    'GET',
    `/attendance/history/${encodeURIComponent(staffId)}`,
    `/staff/${encodeURIComponent(staffId)}`,
    params,
    true
  );
};

/**
 * 6. GET SINGLE ATTENDANCE RECORD
 * GET /attendance/record/<attendance_id>
 */
export const fetchAttendanceRecordById = async (attendanceId) => {
  if (!attendanceId) throw new Error('Invalid attendance_id');

  return await requestWithFallback(
    'GET',
    `/attendance/record/${encodeURIComponent(attendanceId)}`,
    `/record/${encodeURIComponent(attendanceId)}`
  );
};

/**
 * 7. MONTHLY ATTENDANCE SUMMARY
 * GET /attendance/summary/<staff_id>?doctor_id=...&month=YYYY-MM
 */
export const fetchMonthlyAttendanceSummary = async (staffId, doctorId, monthStr = null) => {
  const docId = doctorId || getDoctorId();
  if (!docId) throw new Error('Valid doctor_id is required');
  if (!staffId) throw new Error('Valid staff_id is required');

  const params = { doctor_id: docId };
  if (monthStr) params.month = monthStr;

  return await requestWithFallback(
    'GET',
    `/attendance/summary/${encodeURIComponent(staffId)}`,
    `/summary/${encodeURIComponent(staffId)}`,
    params,
    true
  );
};

/**
 * 8. APPLY FOR LEAVE
 * POST /attendance/leave
 * Body: { doctor_id, staff_id, start_date, end_date, reason }
 */
export const applyForLeave = async ({ doctor_id, staff_id, start_date, end_date, reason }) => {
  const docId = doctor_id || getDoctorId();
  if (!docId) throw new Error('doctor_id is required');

  const payload = {
    doctor_id: String(docId).trim(),
    staff_id: String(staff_id).trim(),
    start_date: String(start_date).trim(),
    end_date: String(end_date).trim(),
    reason: String(reason || '').trim(),
  };

  return await requestWithFallback('POST', '/attendance/leave', '/leave', payload);
};

/**
 * 9. GET STAFF LEAVE REQUESTS
 * GET /attendance/leave/<staff_id>?doctor_id=...
 */
export const fetchStaffLeaves = async (staffId, doctorId) => {
  const docId = doctorId || getDoctorId();
  if (!docId) throw new Error('Valid doctor_id is required');
  if (!staffId) throw new Error('Valid staff_id is required');

  const params = { doctor_id: docId };
  return await requestWithFallback(
    'GET',
    `/attendance/leave/${encodeURIComponent(staffId)}`,
    `/leave/${encodeURIComponent(staffId)}`,
    params,
    true
  );
};

/**
 * 10. APPROVE OR REJECT LEAVE
 * PUT /attendance/leave/<leave_id>/review
 * Body: { status: "approved" | "rejected", reviewed_by, remarks }
 */
export const reviewLeaveRequest = async (leaveId, { status, reviewed_by, remarks = '' }) => {
  if (!leaveId) throw new Error('Invalid leave_id');

  const payload = {
    status: String(status).toLowerCase().trim(),
    reviewed_by: String(reviewed_by || getDoctorId()).trim(),
    remarks: String(remarks || '').trim(),
  };

  return await requestWithFallback(
    'PUT',
    `/attendance/leave/${encodeURIComponent(leaveId)}/review`,
    `/leave/${encodeURIComponent(leaveId)}/review`,
    payload
  );
};

/**
 * 11. GET ALL LEAVE & DUTY REQUESTS FOR A DOCTOR (WITH PAGINATION)
 * GET /attendance/leave-list/<doctor_id>?page=1&limit=50&status=...&request_type=...
 */
export const fetchAllDoctorLeaveRequests = async (
  doctorId,
  { page = 1, limit = 50, status = null, request_type = null } = {}
) => {
  const docId = doctorId || getDoctorId();
  if (!docId) throw new Error('doctor_id is required');

  const params = {
    page: Number(page) || 1,
    limit: Number(limit) || 50,
  };
  if (status && status !== 'all') params.status = status;
  if (request_type && request_type !== 'all') params.request_type = request_type;

  return await requestWithFallback(
    'GET',
    `/attendance/leave-list/${encodeURIComponent(docId)}`,
    `/leave-list/${encodeURIComponent(docId)}`,
    params,
    true
  );
};

/**
 * Fetch staff members from database fallback
 */
export const fetchStaffMembers = async (doctorId) => {
  const docId = doctorId || getDoctorId();
  if (!docId) throw new Error('Doctor ID not found.');

  // Try attendance staff-list endpoint first as it gives the exact active staff for attendance
  try {
    const listRes = await fetchStaffAttendanceList(docId);
    if (listRes && Array.isArray(listRes.data) && listRes.data.length > 0) {
      return listRes.data.map((item) => ({
        _id: item.staff_id,
        employee_id: item.staff_id,
        EmpID: item.staff_id,
        name: item.staff_name,
        role: 'staff',
        attendance_status: item.attendance_status,
        check_in: item.check_in,
        check_out: item.check_out,
        attendance_id: item.attendance_id,
        working_hours: item.working_hours,
      }));
    }
  } catch (err) {
    console.warn('Could not fetch staff via /attendance/staff-list, falling back:', err.message);
  }

  // Try new /get_staff_list/<docId> endpoint
  try {
    const listRes = await requestWithFallback('GET', `/get_staff_list/${encodeURIComponent(docId)}`, `/get_staff_list/${encodeURIComponent(docId)}`);
    if (listRes && Array.isArray(listRes.data)) {
      return listRes.data;
    }
  } catch (err) {
    console.warn('Could not fetch staff via /get_staff_list, checking legacy routes:', err.message);
  }

  // Fallback to existing /staff/<docId>/
  const rawBase = (import.meta.env.VITE_API_URL || 'http://192.168.29.8:5001').replace(/\/+$/, '');
  try {
    const res = await axios.post(`${rawBase}/staff/${docId}/`, {}, {
      headers: getHeaders(),
      timeout: 10000,
    });
    if (Array.isArray(res.data)) return res.data;
    if (res.data?.staff && Array.isArray(res.data.staff)) return res.data.staff;
  } catch (err) {
    try {
      const c2cBase = rawBase.endsWith('/c2c_app') ? rawBase : `${rawBase}/c2c_app`;
      const res = await axios.post(`${c2cBase}/staff/${docId}/`, {}, {
        headers: getHeaders(),
        timeout: 10000,
      });
      if (Array.isArray(res.data)) return res.data;
      if (res.data?.staff && Array.isArray(res.data.staff)) return res.data.staff;
    } catch (e2) {
      console.error('Error fetching staff list:', e2);
    }
  }
  return [];
};
